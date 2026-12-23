/** Phase C, domaine D : contrôles, anomalies, rebuts. Le journal est dans journal.ts. */
import {
  ANOMALY_NATURES,
  ANOMALY_SEVERITIES,
  DECISION_OUTCOMES,
  DEGRADED_PHYSICAL_CONDITIONS,
  DISPOSAL_STATUSES,
  INSPECTION_ITEM_RESULTS,
  INSPECTION_KINDS,
  INSPECTION_RESULTS,
  PHYSICAL_CONDITIONS,
  SAFETY_STATUSES,
  type AnomalyNature,
  type AnomalyOutcome,
  type AnomalySeverity,
  type DisposalStatus,
  type InspectionItemResult,
  type InspectionKind,
  type InspectionResult,
  type PhysicalCondition,
  type SafetyStatus,
} from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './access';
import { inspectionTemplateItems, inspectionTemplates } from './catalog';
import { RESTRICT, id, oneOf } from './columns';
import { equipment } from './equipment';
import { loanLines } from './loans';

export const ANOMALY_STATUSES = ['open', 'decided'] as const;

export const anomalies = pgTable(
  'anomalies',
  {
    id: id(),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    reportedBy: uuid('reported_by')
      .notNull()
      .references(() => users.id, RESTRICT),
    reportedOn: date('reported_on').notNull(),
    description: text('description').notNull(),
    /** Q39 ; vide pour une anomalie d'avant les gravités. */
    severity: text('severity').$type<AnomalySeverity>(),
    /** 07/12 ; vide pour une anomalie d'avant les natures (H147). */
    nature: text('nature').$type<AnomalyNature>(),
    declaredCondition: text('declared_condition').$type<PhysicalCondition>(),
    declaredBy: uuid('declared_by').references(() => users.id, RESTRICT),
    isImmobilizing: boolean('is_immobilizing').notNull(),
    /** La ligne d'emprunt d'origine, pour un problème signalé au retour (P6). */
    loanLineId: uuid('loan_line_id').references(() => loanLines.id, RESTRICT),
    status: text('status', { enum: ANOMALY_STATUSES }).notNull(),
    decision: text('decision').$type<AnomalyOutcome>(),
    decidedBy: uuid('decided_by').references(() => users.id, RESTRICT),
    decidedOn: date('decided_on'),
    decisionNote: text('decision_note'),
    decidedCondition: text('decided_condition').$type<PhysicalCondition>(),
  },
  (t) => [
    check('anomalies_severity_check', oneOf(t.severity, ANOMALY_SEVERITIES)),
    check('anomalies_nature_check', oneOf(t.nature, ANOMALY_NATURES)),
    check('anomalies_status_check', oneOf(t.status, ANOMALY_STATUSES)),
    check('anomalies_decision_check', oneOf(t.decision, Object.values(DECISION_OUTCOMES))),
    check('anomalies_declared_condition_check', oneOf(t.declaredCondition, PHYSICAL_CONDITIONS)),
    check('anomalies_decided_condition_check', oneOf(t.decidedCondition, PHYSICAL_CONDITIONS)),
    // Décision renseignée si et seulement si l'anomalie est traitée.
    check(
      'anomalies_decided_check',
      sql`num_nonnulls(${t.decision}, ${t.decidedBy}, ${t.decidedOn}) = case ${t.status} when 'decided' then 3 else 0 end`,
    ),
    // 07/12 : un dégât constaté déclare un état usé, endommagé ou hors d'usage.
    check(
      'anomalies_damage_condition_check',
      sql`${t.nature} is distinct from 'damage' or (${t.declaredCondition} is not null and ${oneOf(t.declaredCondition, DEGRADED_PHYSICAL_CONDITIONS)})`,
    ),
    index('anomalies_open_equipment_idx')
      .on(t.equipmentId)
      .where(sql`${t.status} = 'open'`),
  ],
);

export const inspections = pgTable(
  'inspections',
  {
    id: id(),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    /** La version de la liste appliquée. */
    templateId: uuid('template_id')
      .notNull()
      .references(() => inspectionTemplates.id, RESTRICT),
    kind: text('kind').$type<InspectionKind>().notNull(),
    inspectorId: uuid('inspector_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    inspectedOn: date('inspected_on').notNull(),
    result: text('result').$type<InspectionResult>().notNull(),
    physicalCondition: text('physical_condition').$type<PhysicalCondition>().notNull(),
    notes: text('notes'),
    nextDueOn: date('next_due_on'),
    /** H43 : le contrôle d'une remise en service, lié à son anomalie (RM-05). */
    anomalyId: uuid('anomaly_id').references(() => anomalies.id, RESTRICT),
  },
  (t) => [
    check('inspections_kind_check', oneOf(t.kind, INSPECTION_KINDS)),
    check('inspections_result_check', oneOf(t.result, INSPECTION_RESULTS)),
    check('inspections_condition_check', oneOf(t.physicalCondition, PHYSICAL_CONDITIONS)),
    index('inspections_equipment_date_idx').on(t.equipmentId, t.inspectedOn.desc().nullsFirst()),
  ],
);

export const inspectionResults = pgTable(
  'inspection_results',
  {
    id: id(),
    inspectionId: uuid('inspection_id')
      .notNull()
      .references(() => inspections.id, RESTRICT),
    templateItemId: uuid('template_item_id')
      .notNull()
      .references(() => inspectionTemplateItems.id, RESTRICT),
    /** H27 : le composant sur lequel porte le point, pour un ensemble. */
    componentEquipmentId: uuid('component_equipment_id').references(() => equipment.id, RESTRICT),
    result: text('result').$type<InspectionItemResult>().notNull(),
    comment: text('comment'),
    /** 05/12 : coché d'un coup par « Tout conforme ». */
    isBulkCompliant: boolean('is_bulk_compliant').notNull().default(false),
  },
  (t) => [
    unique('inspection_results_item_key')
      .on(t.inspectionId, t.templateItemId, t.componentEquipmentId)
      .nullsNotDistinct(),
    check('inspection_results_result_check', oneOf(t.result, INSPECTION_ITEM_RESULTS)),
  ],
);

/** RM-06 : proposé, puis validé ou refusé par un administrateur ; un rebut validé s'annule. */
export const disposals = pgTable(
  'disposals',
  {
    id: id(),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    /** L'anomalie dont la décision a proposé ce rebut (P8). */
    anomalyId: uuid('anomaly_id').references(() => anomalies.id, RESTRICT),
    proposedBy: uuid('proposed_by')
      .notNull()
      .references(() => users.id, RESTRICT),
    proposedOn: date('proposed_on').notNull(),
    reason: text('reason').notNull(),
    status: text('status').$type<DisposalStatus>().notNull(),
    approvedBy: uuid('approved_by').references(() => users.id, RESTRICT),
    approvedOn: date('approved_on'),
    /** H47 : le statut d'avant le rebut, rendu par une annulation. */
    previousSafetyStatus: text('previous_safety_status').$type<SafetyStatus>(),
    refusedBy: uuid('refused_by').references(() => users.id, RESTRICT),
    refusedOn: date('refused_on'),
    refusalReason: text('refusal_reason'),
    cancelledBy: uuid('cancelled_by').references(() => users.id, RESTRICT),
    cancelledOn: date('cancelled_on'),
    cancellationReason: text('cancellation_reason'),
  },
  (t) => [
    check('disposals_status_check', oneOf(t.status, DISPOSAL_STATUSES)),
    check('disposals_previous_status_check', oneOf(t.previousSafetyStatus, SAFETY_STATUSES)),
    // Chaque issue porte son auteur et sa date ; un refus et une annulation, leur motif.
    check(
      'disposals_outcome_check',
      sql`case ${t.status}
        when 'approved' then num_nonnulls(${t.approvedBy}, ${t.approvedOn}) = 2
        when 'refused' then num_nonnulls(${t.refusedBy}, ${t.refusedOn}, ${t.refusalReason}) = 3
        when 'cancelled' then num_nonnulls(${t.cancelledBy}, ${t.cancelledOn}, ${t.cancellationReason}) = 3
        else true end`,
    ),
    uniqueIndex('disposals_current_equipment_key')
      .on(t.equipmentId)
      .where(sql`${t.status} in ('proposed', 'approved')`),
  ],
);
