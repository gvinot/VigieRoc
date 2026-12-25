/**
 * Charge le jeu de données fictives (packages/fixtures) dans la base : les mêmes lignes que
 * l'API simulée, avec les mêmes identifiants. Jamais en production (phase C).
 */
import type { DemoDataset, LoanRow, ReservationRow } from '@app/fixtures';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '../client';
import * as s from '../schema';
import { loadAccess, lookup } from './access';

/** PostgreSQL accepte 65 535 paramètres par requête : on insère par paquets. */
const BATCH_SIZE = 500;

async function insertAll<T extends PgTable>(
  db: Database,
  table: T,
  rows: readonly T['$inferInsert'][],
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    await db.insert(table).values(rows.slice(i, i + BATCH_SIZE));
  }
}

const instant = (value: string | undefined) => (value === undefined ? undefined : new Date(value));

/** Refuse d'écrire dans une base qui a déjà des données. */
export async function seedDemo(database: Database, data: DemoDataset): Promise<void> {
  const existing = await database.select({ id: s.users.id }).from(s.users).limit(1);
  if (existing.length > 0) {
    throw new Error(
      'La base contient déjà des données : rien n’est chargé. Pour repartir du jeu fictif du jour, `pnpm run db:reset`.',
    );
  }
  await database.transaction(async (tx) => {
    await seedSettings(tx, data);
    await seedPeople(tx, data);
    await seedEquipment(tx, data);
    await seedLoans(tx, data);
    await seedSafety(tx, data);
    await insertAll(
      tx,
      s.events,
      data.events.map(({ accessMode, occurredAt, recordedAt, payload, ...event }) => ({
        ...event,
        occurredAt: new Date(occurredAt),
        recordedAt: new Date(recordedAt),
        // Phase C : le mode d'accès est noté dans le payload.
        payload: accessMode === undefined ? payload : { ...payload, accessMode },
      })),
    );
  });
}

async function seedSettings(db: Database, data: DemoDataset): Promise<void> {
  await db.insert(s.clubSettings).values(data.settings);
  await insertAll(
    db,
    s.categories,
    data.categories.map((c) => ({ id: c.id, name: c.name, sortOrder: c.order })),
  );
  await insertAll(
    db,
    s.inspectionTemplates,
    data.inspectionTemplates.map(({ id, name, version, periodMonths, sourceLabel }) => ({
      id,
      name,
      version,
      periodMonths,
      sourceLabel,
    })),
  );
  await insertAll(db, s.equipmentTypes, data.types);
  await insertAll(
    db,
    s.inspectionTemplateItems,
    data.inspectionTemplates.flatMap((t) =>
      t.items.map((item) => ({
        templateId: t.id,
        sortOrder: item.order,
        label: item.label,
        componentTypeId: item.componentTypeId,
      })),
    ),
  );
  await insertAll(db, s.manufacturers, data.manufacturers);
  await insertAll(
    db,
    s.sites,
    data.sites.map((site, sortOrder) => ({ ...site, sortOrder })),
  );
  await insertAll(db, s.locations, data.locations);
  await insertAll(
    db,
    s.models,
    data.models.map(({ loanModeOverride, lengthM, ...model }) => ({
      ...model,
      loanMode: loanModeOverride,
      characteristics: lengthM === undefined ? {} : { length_m: lengthM },
    })),
  );
  const typeOfModel = new Map(data.models.map((m) => [m.id, m.typeId]));
  await insertAll(
    db,
    s.modelComponents,
    data.modelComponents.map((c) => ({
      setModelId: c.setModelId,
      componentTypeId: lookup(typeOfModel, c.componentModelId),
      defaultComponentModelId: c.componentModelId,
      quantity: c.quantity,
    })),
  );
  await insertAll(
    db,
    s.lifespanRules,
    data.lifespanRules.map(({ scope: { level, ...keys }, durations, ...rule }) => ({
      ...rule,
      ...keys,
      scope: level,
      ...(durations === 'unlimited' ? { isUnlimited: true } : durations),
    })),
  );
  await insertAll(
    db,
    s.qualificationTypes,
    data.qualificationTypes.map((q) => ({ id: q.id, name: q.name, sortOrder: q.order })),
  );
}

async function seedPeople(db: Database, data: DemoDataset): Promise<void> {
  const roleIds = await loadAccess(db);
  await insertAll(
    db,
    s.users,
    data.users.map(({ id, email, displayName }) => ({ id, email, displayName })),
  );
  await insertAll(
    db,
    s.userRoles,
    data.users.flatMap((u) => u.roles.map((r) => ({ userId: u.id, roleId: lookup(roleIds, r) }))),
  );
  await insertAll(
    db,
    s.ppeQualifications,
    data.users.flatMap((u) => u.qualifications.map((q) => ({ userId: u.id, ...q }))),
  );
  await insertAll(
    db,
    s.borrowers,
    data.borrowers.map(({ adultConfirmedOn, qualificationIds, ...borrower }) => {
      if (qualificationIds !== undefined && qualificationIds.length > 0) {
        // `borrower_qualifications` demande le jour de la déclaration, que le jeu n'a pas.
        throw new Error('Diplômes déclarés : à traduire quand le jeu fictif en aura');
      }
      return {
        ...borrower,
        adultConfirmedAt: instant(adultConfirmedOn && `${adultConfirmedOn}T12:00:00.000Z`),
      };
    }),
  );
  await insertAll(db, s.participations, data.participations);
  await insertAll(db, s.licences, data.licences);
}

async function seedEquipment(db: Database, data: DemoDataset): Promise<void> {
  const rows = data.equipment.map(({ endOfLife, loanModeOverride, createdAt, ...eq }) => ({
    ...eq,
    // Sans date, il n'y a pas de précision à donner.
    manufacturedOnPrecision: eq.manufacturedOn ? eq.manufacturedOnPrecision : undefined,
    loanMode: loanModeOverride,
    endOfLifeState: endOfLife.kind,
    endOfLifeOn: endOfLife.kind === 'known' ? endOfLife.date : undefined,
    endOfLifeRuleId: endOfLife.ruleId,
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
  }));
  // Les ensembles avant leurs composants : le déclencheur de D-08 lit le parent.
  await insertAll(
    db,
    s.equipment,
    rows.filter((r) => r.parentEquipmentId === undefined),
  );
  await insertAll(
    db,
    s.equipment,
    rows.filter((r) => r.parentEquipmentId !== undefined),
  );
  await insertAll(
    db,
    s.physicalIdentifiers,
    data.physicalIdentifiers.map((p) => ({
      ...p,
      createdAt: new Date(p.createdAt),
      printedAt: instant(p.printedAt),
      confirmedAt: instant(p.confirmedAt),
      removedAt: instant(p.removedAt),
    })),
  );
}

async function seedLoans(db: Database, data: DemoDataset): Promise<void> {
  await insertAll(
    db,
    s.outings,
    data.outings.map(({ approvalKind, notedBy, notedAt, createdAt, ...outing }) => ({
      ...outing,
      approvalMode: approvalKind,
      approvalNotedBy: notedBy,
      approvalNotedAt: instant(notedAt),
      createdAt: instant(createdAt),
    })),
  );

  const past = pastPersonalOutings(data);
  const reservations = [...data.reservations, ...past.values()];
  await insertAll(
    db,
    s.reservations,
    reservations.map((r) => ({
      id: r.id,
      kind: r.kind ?? 'official_outing',
      outingId: r.outingId,
      borrowerId: r.borrowerId,
      siteId: r.siteId,
      startOn: r.startOn,
      endOn: r.endOn,
      status: r.status,
      outingPlace: r.outingPlace,
      createdByLoan: r.createdByLoan,
      expiresOn: r.expiresOn,
      createdBy: r.createdBy,
      createdAt: instant(r.createdAt),
      decidedBy: r.decidedBy,
      decidedAt: instant(r.decidedAt),
      refusalReason: r.refusalReason,
      cancelledBy: r.cancelledBy,
      cancelledAt: instant(r.cancelledAt),
      cancellationReason: r.cancellationReason,
    })),
  );
  await insertAll(db, s.reservationLines, reservations.flatMap(reservationLinesOf));
  await insertAll(
    db,
    s.reservationSites,
    reservations.flatMap((r) =>
      (r.requestedSiteIds ?? []).map((siteId) => ({ reservationId: r.id, siteId })),
    ),
  );
  await insertAll(
    db,
    s.reservationAllocations,
    reservations.flatMap((r) => (r.allocation ?? []).map((a) => ({ reservationId: r.id, ...a }))),
  );

  await insertAll(
    db,
    s.loans,
    data.loans.map((loan) => ({
      id: loan.id,
      kind: loan.kind,
      outingId: loan.outingId,
      borrowerId: loan.borrowerId,
      pickedUpByName: loan.pickedUpByName,
      handedOverBy: loan.handedOverBy,
      loanedOn: loan.loanedOn,
      dueOn: loan.dueOn,
      status: loan.status,
      reservationId: loan.reservationId ?? past.get(loan.id)?.id,
      returnSiteId: loan.returnPlace?.siteId,
      returnLocationId: loan.returnPlace?.locationId,
    })),
  );
  await insertAll(
    db,
    s.loanLines,
    data.loans.flatMap((loan) => loan.lines.map((line) => ({ loanId: loan.id, ...line }))),
  );
}

/** Q81 : la quantité demandée, et la quantité acceptée quand elle a été réduite. */
function reservationLinesOf(r: ReservationRow): (typeof s.reservationLines.$inferInsert)[] {
  const requested = r.requestedLines ?? r.lines;
  return requested.map(({ typeId, quantity }) => {
    const line = r.lines.find((l) => l.typeId === typeId);
    return {
      reservationId: r.id,
      typeId,
      quantity,
      acceptedQuantity: r.requestedLines ? (line?.quantity ?? 0) : undefined,
      missingQuantity: line?.missing,
    };
  });
}

/**
 * [HYPOTHÈSE H241] La base exige une sortie perso pour tout emprunt perso (Q88). Le jeu fictif n'en
 * donne qu'aux emprunts en cours ; les emprunts perso déjà rendus reçoivent ici la leur, selon la
 * même règle (H191) : retirée, aux dates du prêt, au site du premier équipement.
 */
function pastPersonalOutings(data: DemoDataset): Map<string, ReservationRow> {
  const equipment = new Map(data.equipment.map((e) => [e.id, e]));
  const typeOfModel = new Map(data.models.map((m) => [m.id, m.typeId]));
  const outingOf = (loan: LoanRow): ReservationRow => {
    const items = loan.lines.map((l) => lookup(equipment, l.equipmentId));
    const first = items[0];
    if (!first) throw new Error(`Emprunt vide : ${loan.id}`);
    const counts = new Map<string, number>();
    for (const item of items) {
      const typeId = lookup(typeOfModel, item.modelId);
      counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
    }
    return {
      // Un emprunt et sa sortie sont deux tables : le même identifiant ne crée aucune ambiguïté,
      // et deux chargements du même jour donnent la même base.
      id: loan.id,
      kind: 'personal',
      borrowerId: loan.borrowerId,
      siteId: first.siteId,
      requestedSiteIds: [first.siteId],
      startOn: loan.loanedOn,
      endOn: loan.dueOn ?? loan.loanedOn,
      status: 'fulfilled',
      createdBy: loan.handedOverBy,
      createdAt: `${loan.loanedOn}T09:00:00.000Z`,
      createdByLoan: true,
      lines: [...counts].map(([typeId, quantity]) => ({ typeId, quantity })),
    };
  };
  return new Map(
    data.loans
      .filter((loan) => loan.kind === 'personal' && loan.reservationId === undefined)
      .map((loan) => [loan.id, outingOf(loan)]),
  );
}

async function seedSafety(db: Database, data: DemoDataset): Promise<void> {
  const lines = await db
    .select({
      id: s.loanLines.id,
      loanId: s.loanLines.loanId,
      equipmentId: s.loanLines.equipmentId,
    })
    .from(s.loanLines);
  const lineIds = new Map(lines.map((l) => [`${l.loanId} ${l.equipmentId}`, l.id]));
  await insertAll(
    db,
    s.anomalies,
    data.anomalies.map(({ immobilizing, loanId, note, ...anomaly }) => ({
      ...anomaly,
      isImmobilizing: immobilizing,
      loanLineId:
        loanId === undefined ? undefined : lookup(lineIds, `${loanId} ${anomaly.equipmentId}`),
      decisionNote: note,
    })),
  );
  await insertAll(db, s.disposals, data.disposals);

  await insertAll(
    db,
    s.inspections,
    data.inspections.map((i) => ({
      id: i.id,
      equipmentId: i.equipmentId,
      templateId: i.templateId,
      kind: i.kind,
      inspectorId: i.inspectorId,
      inspectedOn: i.inspectedOn,
      result: i.result,
      physicalCondition: i.physicalCondition,
      notes: i.notes,
      nextDueOn: i.nextDueOn,
      anomalyId: i.anomalyId,
    })),
  );
  const items = await db
    .select({
      id: s.inspectionTemplateItems.id,
      templateId: s.inspectionTemplateItems.templateId,
      label: s.inspectionTemplateItems.label,
    })
    .from(s.inspectionTemplateItems);
  // Le jeu fictif cite un point par son libellé : il doit être unique dans sa liste.
  const itemIds = new Map(items.map((i) => [`${i.templateId} ${i.label}`, i.id]));
  if (itemIds.size !== items.length) throw new Error('Deux points de contrôle de même libellé');
  await insertAll(
    db,
    s.inspectionResults,
    data.inspections.flatMap((inspection) =>
      inspection.results.map((r, index) => ({
        inspectionId: inspection.id,
        templateItemId: lookup(itemIds, `${inspection.templateId} ${r.item}`),
        componentEquipmentId: r.componentId,
        result: r.result,
        comment: r.comment,
        isBulkCompliant: inspection.bulkCompliant?.includes(index) ?? false,
      })),
    ),
  );
}
