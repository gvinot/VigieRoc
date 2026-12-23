/** Phase C : le journal des équipements, et les documents. */
import { EVENT_TYPES, type EventType } from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { ppeQualifications, users } from './access';
import { inspectionTemplateItems, models } from './catalog';
import { RESTRICT, id, instant, oneOf } from './columns';
import { equipment } from './equipment';
import { purchases } from './finance';
import { loans } from './loans';
import { anomalies, disposals, inspections } from './safety';

/**
 * RM-07 : la fiche de vie, en ajout seul. Le déclencheur `events_append_only`, écrit en SQL dans
 * la migration, refuse toute modification et toute suppression.
 */
export const events = pgTable(
  'events',
  {
    id: id(),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    eventType: text('event_type').$type<EventType>().notNull(),
    /** Moment réel, qui peut précéder la saisie. */
    occurredAt: instant('occurred_at').notNull(),
    recordedAt: instant('recorded_at').notNull().defaultNow(),
    /** Vide pour le système (recalcul). */
    actorUserId: uuid('actor_user_id').references(() => users.id, RESTRICT),
    reason: text('reason'),
    /** Détails propres au type ; `accessMode` dit comment la fiche a été ouverte (OPS-02). */
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    /** Q91 : opération lancée depuis le sac. */
    fromBasket: boolean('from_basket').notNull().default(false),
    loanId: uuid('loan_id').references(() => loans.id, RESTRICT),
    inspectionId: uuid('inspection_id').references(() => inspections.id, RESTRICT),
    anomalyId: uuid('anomaly_id').references(() => anomalies.id, RESTRICT),
    disposalId: uuid('disposal_id').references(() => disposals.id, RESTRICT),
    correctsEventId: uuid('corrects_event_id').references((): AnyPgColumn => events.id, RESTRICT),
  },
  (t) => [
    check('events_type_check', oneOf(t.eventType, EVENT_TYPES)),
    // RM-04 : toute levée de restriction est motivée.
    check(
      'events_lift_reason_check',
      sql`${t.eventType} not in ('returned_to_service', 'disposal_cancelled') or ${t.reason} is not null`,
    ),
    index('events_equipment_date_idx').on(t.equipmentId, t.occurredAt.desc().nullsFirst()),
    index('events_type_date_idx').on(t.eventType, t.occurredAt),
  ],
);

export const DOCUMENT_KINDS = ['photo', 'manual', 'invoice', 'certificate'] as const;

/** D-23 : une clé étrangère par objet possible, et exactement une renseignée (H237). */
export const documents = pgTable(
  'documents',
  {
    id: id(),
    kind: text('kind', { enum: DOCUMENT_KINDS }).notNull(),
    storageKey: text('storage_key').notNull().unique(),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, RESTRICT),
    equipmentId: uuid('equipment_id').references(() => equipment.id, RESTRICT),
    modelId: uuid('model_id').references(() => models.id, RESTRICT),
    inspectionId: uuid('inspection_id').references(() => inspections.id, RESTRICT),
    anomalyId: uuid('anomaly_id').references(() => anomalies.id, RESTRICT),
    loanId: uuid('loan_id').references(() => loans.id, RESTRICT),
    purchaseId: uuid('purchase_id').references(() => purchases.id, RESTRICT),
    ppeQualificationId: uuid('ppe_qualification_id').references(
      () => ppeQualifications.id,
      RESTRICT,
    ),
    /** 05/12 : le point de la liste qu'une photo de contrôle illustre. */
    inspectionItemId: uuid('inspection_item_id').references(
      () => inspectionTemplateItems.id,
      RESTRICT,
    ),
  },
  (t) => [
    check('documents_kind_check', oneOf(t.kind, DOCUMENT_KINDS)),
    check('documents_size_check', sql`${t.sizeBytes} > 0`),
    check(
      'documents_single_owner_check',
      sql`num_nonnulls(${t.equipmentId}, ${t.modelId}, ${t.inspectionId}, ${t.anomalyId}, ${t.loanId}, ${t.purchaseId}, ${t.ppeQualificationId}) = 1`,
    ),
    check(
      'documents_item_needs_inspection_check',
      sql`${t.inspectionItemId} is null or ${t.inspectionId} is not null`,
    ),
  ],
);
