/**
 * Construit le jeu fictif opération par opération : chaque opération change l'état courant et
 * écrit son événement, comme le fera le service de l'API (D-09). Les dates limites et les
 * échéances sont calculées par packages/domain, jamais écrites à la main.
 */
import {
  combineEndOfLife,
  compareDates,
  computeEndOfLife,
  formatInternalCode,
  appliedChecklist,
  nextInspectionDue,
  selectLifespanRules,
  type AccessMode,
  type DatePrecision,
  type EndOfLife,
  type EventType,
  type FirstUseStatus,
  type IsoDate,
  type LoanKind,
  type PhysicalCondition,
} from '@app/domain';
import type {
  AnomalyRow,
  AnomalySeverity,
  DateTime,
  DisposalRow,
  EquipmentRow,
  EquipmentTypeRow,
  EventRow,
  InspectionRow,
  InspectionTemplateRow,
  LifespanRuleRow,
  LoanRow,
  ModelComponentRow,
  ModelRow,
} from './model';
import { seededRandom, uuidv7 } from './random';

export interface CreateSpec {
  readonly type: EquipmentTypeRow;
  readonly model: ModelRow;
  readonly siteId: string;
  readonly locationId?: string;
  readonly createdOn: IsoDate;
  readonly createdBy: string;
  /** import : RM-26 déduit le statut du dernier contrôle connu ; purchase : achat neuf. */
  readonly source: 'import' | 'purchase';
  readonly lastKnownInspectionOn?: IsoDate;
  readonly manufacturedOn?: IsoDate;
  readonly manufacturedOnPrecision?: DatePrecision;
  readonly purchasedOn?: IsoDate;
  readonly firstUseStatus: FirstUseStatus;
  readonly firstUsedOn?: IsoDate;
  readonly serialNumber?: string;
  readonly serialMissingReason?: EquipmentRow['serialMissingReason'];
  readonly lotNumber?: string;
  readonly lengthM?: number;
  readonly physicalCondition: PhysicalCondition;
  readonly purchasePriceCents?: number;
  readonly isLoanable?: boolean;
  readonly notes?: string;
  /** Ensemble auquel le composant est rattaché dès sa création. */
  readonly parent?: EquipmentRow;
}

export interface EventExtra {
  readonly reason?: string;
  readonly payload?: Readonly<Record<string, unknown>>;
  readonly recordedOn?: IsoDate;
  readonly accessMode?: AccessMode;
  readonly loanId?: string;
  readonly inspectionId?: string;
  readonly anomalyId?: string;
  readonly disposalId?: string;
  readonly correctsEventId?: string;
}

export interface Catalog {
  readonly types: readonly EquipmentTypeRow[];
  readonly models: readonly ModelRow[];
  readonly modelComponents: readonly ModelComponentRow[];
  readonly lifespanRules: readonly LifespanRuleRow[];
  readonly inspectionTemplates: readonly InspectionTemplateRow[];
  readonly categoryOfType: (typeId: string) => string;
}

/** Les champs facultatifs absents restent absents (exactOptionalPropertyTypes). */
type Loose<T> = { [K in keyof T]: T[K] | undefined };
function strip<T extends object>(o: Loose<T>): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export class DatasetBuilder {
  readonly random: () => number;
  readonly equipment: EquipmentRow[] = [];
  readonly events: EventRow[] = [];
  readonly inspections: InspectionRow[] = [];
  readonly anomalies: AnomalyRow[] = [];
  readonly disposals: DisposalRow[] = [];
  readonly loans: LoanRow[] = [];

  private nextNumber = 1;
  private readonly secondsUsed = new Map<string, number>();

  constructor(
    readonly today: IsoDate,
    readonly catalog: Catalog,
    seed: number,
  ) {
    this.random = seededRandom(seed);
  }

  /** Identifiant uuid v7 horodaté au jour donné. */
  id(on: IsoDate = this.today): string {
    return uuidv7(Date.parse(`${on}T00:00:00.000Z`), this.random);
  }

  int(min: number, max: number): number {
    return min + Math.floor(this.random() * (max - min + 1));
  }

  pick<T>(items: readonly T[]): T {
    const item = items[Math.floor(this.random() * items.length)];
    if (item === undefined) throw new Error('Liste vide');
    return item;
  }

  /** Un instant du jour donné, dans l'ordre où les opérations sont écrites. */
  private stamp(on: IsoDate): DateTime {
    // Une opération toutes les 20 secondes à partir de 8 h : 2 880 opérations par jour au plus.
    const used = this.secondsUsed.get(on) ?? 0;
    if (used >= 2880) throw new Error(`Trop d'opérations le ${on}`);
    this.secondsUsed.set(on, used + 1);
    const total = 8 * 3600 + used * 20;
    const two = (n: number) => String(n).padStart(2, '0');
    return `${on}T${two(Math.floor(total / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}.000Z`;
  }

  type(eq: EquipmentRow): EquipmentTypeRow {
    const model = this.model(eq);
    const type = this.catalog.types.find((t) => t.id === model.typeId);
    if (!type) throw new Error(`Type inconnu pour ${eq.internalCode}`);
    return type;
  }

  model(eq: EquipmentRow): ModelRow {
    const model = this.catalog.models.find((m) => m.id === eq.modelId);
    if (!model) throw new Error(`Modèle inconnu pour ${eq.internalCode}`);
    return model;
  }

  private template(type: EquipmentTypeRow): InspectionTemplateRow | undefined {
    return this.catalog.inspectionTemplates.find((t) => t.id === type.inspectionTemplateId);
  }

  componentsOf(set: EquipmentRow): EquipmentRow[] {
    return this.equipment.filter((e) => e.parentEquipmentId === set.id);
  }

  event(
    eq: EquipmentRow,
    eventType: EventType,
    on: IsoDate,
    actor?: string,
    extra: EventExtra = {},
  ) {
    if (compareDates(on, this.today) > 0) {
      throw new Error(`Événement futur pour ${eq.internalCode} : ${eventType} le ${on}`);
    }
    const occurredAt = this.stamp(on);
    const recordedAt = extra.recordedOn ? this.stamp(extra.recordedOn) : occurredAt;
    const row = strip<EventRow>({
      id: uuidv7(Date.parse(recordedAt), this.random),
      equipmentId: eq.id,
      eventType,
      occurredAt,
      recordedAt,
      actorUserId: actor,
      reason: extra.reason,
      accessMode: extra.accessMode,
      payload: extra.payload ?? {},
      loanId: extra.loanId,
      inspectionId: extra.inspectionId,
      anomalyId: extra.anomalyId,
      disposalId: extra.disposalId,
      correctsEventId: extra.correctsEventId,
    });
    this.events.push(row);
    return row;
  }

  /** Création d'un équipement : D-24 pour le code, RM-26 pour le statut de départ. */
  create(spec: CreateSpec): EquipmentRow {
    const { type, model } = spec;
    const template = this.template(type);
    let safetyStatus: EquipmentRow['safetyStatus'] = 'authorized';
    let nextInspectionDueOn: IsoDate | undefined;
    if (template) {
      if (spec.source === 'import' && spec.lastKnownInspectionOn) {
        // RM-26 : à l'import, le statut se déduit de la date du dernier contrôle connu.
        nextInspectionDueOn = nextInspectionDue(spec.lastKnownInspectionOn, template.periodMonths);
        safetyStatus =
          compareDates(nextInspectionDueOn, spec.createdOn) >= 0 ? 'authorized' : 'to_inspect';
      } else {
        // RM-26 : un équipement créé démarre « à contrôler ».
        safetyStatus = 'to_inspect';
      }
    }
    // H6 : un type sans modèle de contrôle n'a pas de contrôle de mise en service.

    const row = strip<EquipmentRow>({
      id: this.id(spec.createdOn),
      internalCode: formatInternalCode(type.code, this.nextNumber++),
      modelId: model.id,
      manufacturerId: model.manufacturerId,
      parentEquipmentId: spec.parent?.id,
      serialNumber: spec.serialNumber,
      serialMissingReason: spec.serialNumber
        ? undefined
        : (spec.serialMissingReason ?? 'not_provided'),
      lotNumber: spec.lotNumber,
      manufacturedOn: spec.manufacturedOn,
      manufacturedOnPrecision: spec.manufacturedOnPrecision ?? 'day',
      purchasedOn: spec.purchasedOn,
      firstUseStatus: spec.firstUseStatus,
      firstUsedOn: spec.firstUsedOn,
      lengthM: spec.lengthM,
      siteId: spec.parent?.siteId ?? spec.siteId,
      locationId: spec.parent?.locationId ?? spec.locationId,
      physicalCondition: spec.physicalCondition,
      safetyStatus,
      availability: spec.parent?.availability ?? 'available',
      isLoanable: spec.isLoanable ?? true,
      endOfLife: { kind: 'undetermined', missing: [] },
      nextInspectionDueOn,
      purchasePriceCents: spec.purchasePriceCents,
      notes: spec.notes,
      createdAt: `${spec.createdOn}T08:00:00.000Z`,
      version: 1,
    });
    this.equipment.push(row);

    this.event(row, 'created', spec.createdOn, spec.createdBy, {
      payload: strip({
        source: spec.source,
        lastKnownInspectionOn: spec.lastKnownInspectionOn,
        setCode: spec.parent?.internalCode,
      }),
    });
    if (spec.firstUseStatus === 'in_service' && spec.firstUsedOn) {
      this.event(row, 'put_into_service', spec.firstUsedOn, spec.createdBy, {
        recordedOn: spec.createdOn,
      });
    }
    return row;
  }

  /** Contrôle (P7) : conforme, l'équipement est autorisé et la prochaine échéance calculée (RM-30). */
  inspect(
    eq: EquipmentRow,
    on: IsoDate,
    inspectorId: string,
    options: {
      kind?: InspectionRow['kind'];
      condition?: PhysicalCondition;
      notes?: string;
      watch?: { item: string; comment: string };
      /** Le point non conforme, et le composant qu'il vise pour une dégaine (P7, étape 5). */
      nonCompliant?: {
        description: string;
        severity?: AnomalySeverity;
        item?: string;
        component?: EquipmentRow;
      };
    } = {},
  ): InspectionRow {
    const type = this.type(eq);
    const template = this.template(type);
    if (!template) throw new Error(`${eq.internalCode} n'a pas de modèle de contrôle`);
    const compliant = options.nonCompliant === undefined;
    const nextDueOn = compliant ? nextInspectionDue(on, template.periodMonths) : undefined;
    // P7, étape 5 : la liste s'applique aussi aux composants rattachés, chacun avec ses points.
    const components = this.componentsOf(eq).map((c) => ({ id: c.id, typeId: this.type(c).id }));
    const results = appliedChecklist(template.items, components).map((p) => {
      const item = { item: p.label, ...(p.componentId ? { componentId: p.componentId } : {}) };
      const nc = options.nonCompliant;
      if (nc?.item === p.label && nc.component?.id === p.componentId) {
        return { ...item, result: 'non_compliant' as const, comment: nc.description };
      }
      if (options.watch?.item === p.label && p.componentId === undefined) {
        return { ...item, result: 'watch' as const, comment: options.watch.comment };
      }
      return { ...item, result: 'compliant' as const };
    });
    const inspection = strip<InspectionRow>({
      id: this.id(on),
      equipmentId: eq.id,
      templateId: template.id,
      kind: options.kind ?? 'periodic',
      inspectorId,
      inspectedOn: on,
      result: compliant ? 'compliant' : 'non_compliant',
      physicalCondition: options.condition ?? eq.physicalCondition,
      notes: options.notes ?? options.nonCompliant?.description,
      nextDueOn,
      results,
    });
    this.inspections.push(inspection);
    eq.physicalCondition = inspection.physicalCondition;

    this.event(eq, 'inspected', on, inspectorId, {
      inspectionId: inspection.id,
      payload: strip({ result: inspection.result, kind: inspection.kind, nextDueOn }),
    });

    if (compliant) {
      const wasImmobilized = eq.safetyStatus === 'immobilized';
      eq.safetyStatus = 'authorized';
      if (nextDueOn) eq.nextInspectionDueOn = nextDueOn;
      if (wasImmobilized) {
        // RM-04 et RM-05 : la levée est nominative, motivée, après un contrôle conforme.
        this.event(eq, 'returned_to_service', on, inspectorId, {
          reason: 'Contrôle conforme',
          inspectionId: inspection.id,
          payload: { from: 'immobilized' },
        });
      }
    } else if (options.nonCompliant) {
      // P7 : non conforme, l'équipement passe immobilisé et une anomalie est créée.
      this.reportAnomaly(eq, on, inspectorId, options.nonCompliant.description, {
        severity: options.nonCompliant.severity,
        immobilize: true,
        inspectionId: inspection.id,
      });
    }
    return inspection;
  }

  /** Signalement (OPS-08), avec immobilisation immédiate ou non. */
  reportAnomaly(
    eq: EquipmentRow,
    on: IsoDate,
    reporterId: string,
    description: string,
    options: {
      severity?: AnomalySeverity | undefined;
      immobilize?: boolean;
      immobilizedBy?: string;
      /** Le contrôle non conforme qui ouvre l'anomalie (P7), comme l'écrit l'API. */
      inspectionId?: string;
    } = {},
  ): AnomalyRow {
    const anomaly = strip<AnomalyRow>({
      id: this.id(on),
      equipmentId: eq.id,
      reportedBy: reporterId,
      reportedOn: on,
      description,
      severity: options.severity,
      immobilizing: options.immobilize ?? false,
      status: 'open',
    });
    this.anomalies.push(anomaly);
    this.event(eq, 'anomaly_reported', on, reporterId, {
      anomalyId: anomaly.id,
      ...(options.inspectionId ? { inspectionId: options.inspectionId } : {}),
      payload: strip({ description, severity: options.severity }),
    });
    if (options.immobilize) {
      this.immobilize(eq, on, options.immobilizedBy ?? reporterId, description, anomaly.id);
    }
    return anomaly;
  }

  immobilize(eq: EquipmentRow, on: IsoDate, by: string, reason: string, anomalyId?: string): void {
    eq.safetyStatus = 'immobilized';
    this.event(
      eq,
      'immobilized',
      on,
      by,
      anomalyId === undefined ? { reason } : { reason, anomalyId },
    );
  }

  decide(
    anomaly: AnomalyRow,
    on: IsoDate,
    by: string,
    decision: NonNullable<AnomalyRow['decision']>,
    note?: string,
  ): void {
    anomaly.status = 'decided';
    anomaly.decision = decision;
    anomaly.decidedBy = by;
    anomaly.decidedOn = on;
    if (note !== undefined) anomaly.note = note;
  }

  proposeDisposal(
    eq: EquipmentRow,
    on: IsoDate,
    by: string,
    reason: string,
    anomaly?: AnomalyRow,
  ): DisposalRow {
    const disposal: DisposalRow = {
      id: this.id(on),
      equipmentId: eq.id,
      ...(anomaly ? { anomalyId: anomaly.id } : {}),
      proposedBy: by,
      proposedOn: on,
      reason,
      status: 'proposed',
    };
    this.disposals.push(disposal);
    this.event(eq, 'disposal_proposed', on, by, {
      reason,
      disposalId: disposal.id,
      ...(anomaly ? { anomalyId: anomaly.id } : {}),
    });
    return disposal;
  }

  /** RM-06 : le rebut est terminal ; seul un administrateur le valide. */
  approveDisposal(disposal: DisposalRow, on: IsoDate, adminId: string): void {
    const eq = this.byId(disposal.equipmentId);
    disposal.status = 'approved';
    disposal.approvedBy = adminId;
    disposal.approvedOn = on;
    disposal.previousSafetyStatus = eq.safetyStatus;
    eq.safetyStatus = 'disposed';
    this.event(eq, 'disposal_approved', on, adminId, { disposalId: disposal.id });
  }

  byId(id: string): EquipmentRow {
    const eq = this.equipment.find((e) => e.id === id);
    if (!eq) throw new Error(`Équipement inconnu : ${id}`);
    return eq;
  }

  private setAvailability(eq: EquipmentRow, availability: EquipmentRow['availability']): void {
    eq.availability = availability;
    // RM-29 : un composant suit la disponibilité de son ensemble.
    for (const c of this.componentsOf(eq)) c.availability = availability;
  }

  /** Emprunt (P4, P5) : chaque équipement passe « emprunté » ; la première utilisation le met en service. */
  loan(spec: {
    kind: LoanKind;
    borrowerId: string;
    outingId?: string;
    reservationId?: string;
    items: readonly EquipmentRow[];
    on: IsoDate;
    dueOn?: IsoDate;
    by: string;
    pickedUpByName?: string;
    accessMode?: AccessMode;
  }): LoanRow {
    const loan = strip<LoanRow>({
      id: this.id(spec.on),
      kind: spec.kind,
      outingId: spec.outingId,
      borrowerId: spec.borrowerId,
      pickedUpByName: spec.pickedUpByName,
      handedOverBy: spec.by,
      loanedOn: spec.on,
      dueOn: spec.dueOn,
      status: 'open',
      lines: spec.items.map((e) => ({ equipmentId: e.id })),
    });
    this.loans.push(loan);
    for (const eq of spec.items) {
      this.setAvailability(eq, 'on_loan');
      this.event(eq, 'loaned', spec.on, spec.by, {
        loanId: loan.id,
        accessMode: spec.accessMode ?? 'scan',
        payload: strip({ kind: spec.kind, dueOn: spec.dueOn, outingId: spec.outingId }),
      });
      if (eq.firstUseStatus === 'never_used') {
        eq.firstUseStatus = 'in_service';
        eq.firstUsedOn = spec.on;
        this.event(eq, 'put_into_service', spec.on, spec.by, { loanId: loan.id });
      }
    }
    return loan;
  }

  /** Retour (P6, RM-21) : par scan, les manquants restent empruntés. */
  returnItems(loan: LoanRow, items: readonly EquipmentRow[], on: IsoDate, by: string): void {
    for (const eq of items) {
      const line = loan.lines.find((l) => l.equipmentId === eq.id && l.returnedOn === undefined);
      if (!line) throw new Error(`${eq.internalCode} ne fait pas partie de cet emprunt`);
      line.returnedOn = on;
      line.receivedBy = by;
      this.setAvailability(eq, 'available');
      this.event(eq, 'returned', on, by, { loanId: loan.id, accessMode: 'scan' });
    }
    if (loan.lines.every((l) => l.returnedOn !== undefined)) loan.status = 'closed';
  }

  declareMissing(eq: EquipmentRow, on: IsoDate, by: string, reason: string): void {
    this.setAvailability(eq, 'missing');
    this.event(eq, 'declared_missing', on, by, { reason });
  }

  sendToMaintenance(eq: EquipmentRow, on: IsoDate, by: string, reason: string): void {
    this.setAvailability(eq, 'in_maintenance');
    this.event(eq, 'sent_to_maintenance', on, by, { reason });
  }

  /** RM-23 : une coupe réduit la longueur sans changer l'identité de la corde. */
  cutLength(eq: EquipmentRow, on: IsoDate, by: string, toM: number, reason: string): void {
    const fromM = eq.lengthM;
    eq.lengthM = toM;
    this.event(eq, 'length_changed', on, by, { reason, payload: { fromM, toM } });
  }

  /**
   * RM-15 : l'ensemble garde son identité ; le remplacement est daté ; la date limite de
   * l'ensemble est recalculée et le recalcul est écrit au journal (phase C).
   */
  replaceComponent(
    set: EquipmentRow,
    removed: EquipmentRow,
    added: EquipmentRow,
    on: IsoDate,
    by: string,
  ): void {
    const before = this.endOfLifeOf(set, on);
    delete removed.parentEquipmentId;
    added.parentEquipmentId = set.id;
    added.siteId = set.siteId;
    if (set.locationId !== undefined) added.locationId = set.locationId;
    added.availability = set.availability;
    this.event(set, 'component_replaced', on, by, {
      payload: { removedCode: removed.internalCode, addedCode: added.internalCode },
    });
    this.event(removed, 'component_detached', on, by, { payload: { setCode: set.internalCode } });
    this.event(added, 'component_attached', on, by, { payload: { setCode: set.internalCode } });
    const after = this.endOfLifeOf(set, on);
    this.event(set, 'end_of_life_recalculated', on, undefined, {
      payload: { from: before, to: after },
    });
  }

  /** Mouvement (OPS-10) : le lieu avant et après, site puis emplacement. */
  move(
    eq: EquipmentRow,
    on: IsoDate,
    by: string,
    to: { readonly siteId: string; readonly locationId?: string },
    accessMode?: AccessMode,
  ): EventRow {
    const from = strip<{ siteId: string; locationId: string }>({
      siteId: eq.siteId,
      locationId: eq.locationId,
    });
    eq.siteId = to.siteId;
    if (to.locationId === undefined) delete eq.locationId;
    else eq.locationId = to.locationId;
    return this.event(eq, 'moved', on, by, {
      payload: { from, to: { ...to } },
      ...(accessMode ? { accessMode } : {}),
    });
  }

  /**
   * RM-07 : une correction annule un événement, qui reste au journal, et défait son effet. Seul le
   * mouvement se corrige dans le jeu : il revient à son lieu d'avant.
   */
  correct(event: EventRow, on: IsoDate, by: string, reason: string): EventRow {
    const eq = this.byId(event.equipmentId);
    if (event.eventType !== 'moved') {
      throw new Error(`Correction non prévue dans le jeu : ${event.eventType}`);
    }
    const from = event.payload['from'] as { siteId: string; locationId?: string };
    eq.siteId = from.siteId;
    if (from.locationId === undefined) delete eq.locationId;
    else eq.locationId = from.locationId;
    return this.event(eq, 'corrected', on, by, { reason, correctsEventId: event.id });
  }

  /** La date limite d'un équipement à une date donnée, selon les règles valides ce jour-là. */
  endOfLifeOf(eq: EquipmentRow, on: IsoDate): EndOfLife {
    const type = this.type(eq);
    const model = this.model(eq);
    const rules = selectLifespanRules(
      this.catalog.lifespanRules,
      {
        modelId: model.id,
        manufacturerId: model.manufacturerId,
        typeId: type.id,
        categoryId: this.catalog.categoryOfType(type.id),
      },
      on,
    );
    const isSet = this.catalog.modelComponents.some((mc) => mc.setModelId === model.id);
    if (isSet) {
      const own = rules.length > 0 ? computeEndOfLife(eq, rules, { isPpe: type.isPpe }) : undefined;
      return combineEndOfLife(
        own,
        this.componentsOf(eq).map((c) => ({
          code: c.internalCode,
          endOfLife: this.endOfLifeOf(c, on),
        })),
      );
    }
    return computeEndOfLife(eq, rules, { isPpe: type.isPpe });
  }

  /** Calcule les caches de date limite (D-22) et trie le journal. */
  finalize(): void {
    for (const eq of this.equipment) eq.endOfLife = this.endOfLifeOf(eq, this.today);
    this.sortJournal();
  }

  /** Le journal dans l'ordre de saisie, comme les identifiants uuid v7 (phase C). */
  sortJournal(): void {
    this.events.sort((a, b) =>
      a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : 0,
    );
  }
}
