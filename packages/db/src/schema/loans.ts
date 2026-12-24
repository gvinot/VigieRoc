/**
 * Phase C, domaine E : emprunts (7 tables), et les tables de la section « Comptes adhérents et
 * réservation perso » : licences, diplômes, sites, répartition et journal d'une réservation.
 */
import {
  LOAN_KINDS,
  PERSONAL_RESERVATION_STATUSES,
  PHYSICAL_CONDITIONS,
  RESERVATION_EVENT_TYPES,
  type LoanKind,
  type PhysicalCondition,
  type ReservationEventType,
} from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './access';
import { RESTRICT, id, instant, oneOf } from './columns';
import { equipment } from './equipment';
import { equipmentTypes, locations, sites } from './settings';

export const BORROWER_KINDS = ['member', 'instructor'] as const;

/** Données personnelles réduites au nécessaire (phase D, RGPD) : ni téléphone, ni naissance. */
export const borrowers = pgTable(
  'borrowers',
  {
    id: id(),
    /** Nom, prénom et email sont effacés par l'anonymisation (Q28), et seulement par elle. */
    firstName: text('first_name'),
    lastName: text('last_name'),
    kind: text('kind', { enum: BORROWER_KINDS }).notNull(),
    email: text('email'),
    licenceNumber: text('licence_number'),
    /** Phase D : le jour où l'écran a dit à quoi sert l'email. */
    emailInformedOn: date('email_informed_on'),
    /** Le compte de l'adhérent (section 11). */
    userId: uuid('user_id')
      .unique()
      .references(() => users.id, RESTRICT),
    /** Vide : majorité non confirmée (Q65). */
    adultConfirmedAt: instant('adult_confirmed_at'),
    archivedAt: instant('archived_at'),
    anonymizedAt: instant('anonymized_at'),
  },
  (t) => [
    uniqueIndex('borrowers_licence_number_key')
      .on(t.licenceNumber)
      .where(sql`${t.licenceNumber} is not null`),
    check('borrowers_kind_check', oneOf(t.kind, BORROWER_KINDS)),
    check(
      'borrowers_name_check',
      sql`${t.anonymizedAt} is not null or num_nonnulls(${t.firstName}, ${t.lastName}) = 2`,
    ),
  ],
);

/** RM-18 : la cotisation emprunt, une par emprunteur et par exercice. */
export const participations = pgTable(
  'participations',
  {
    id: id(),
    borrowerId: uuid('borrower_id')
      .notNull()
      .references(() => borrowers.id, RESTRICT),
    /** Année de début de l'exercice : 2026 pour l'exercice 2026-2027. */
    fiscalYear: integer('fiscal_year').notNull(),
    paidOn: date('paid_on').notNull(),
    amountCents: integer('amount_cents').notNull(),
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => users.id, RESTRICT),
  },
  (t) => [
    unique('participations_borrower_year_key').on(t.borrowerId, t.fiscalYear),
    check('participations_amount_check', sql`${t.amountCents} >= 0`),
  ],
);

export const licences = pgTable(
  'licences',
  {
    id: id(),
    borrowerId: uuid('borrower_id')
      .notNull()
      .references(() => borrowers.id, RESTRICT),
    fiscalYear: integer('fiscal_year').notNull(),
    paidOn: date('paid_on').notNull(),
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => users.id, RESTRICT),
  },
  (t) => [unique('licences_borrower_year_key').on(t.borrowerId, t.fiscalYear)],
);

export const qualificationTypes = pgTable('qualification_types', {
  id: id(),
  name: text('name').notNull().unique(),
  sortOrder: integer('sort_order').notNull(),
  archivedAt: instant('archived_at'),
});

/** Diplômes déclarés par l'adhérent, facultatifs. */
export const borrowerQualifications = pgTable(
  'borrower_qualifications',
  {
    borrowerId: uuid('borrower_id')
      .notNull()
      .references(() => borrowers.id, RESTRICT),
    qualificationTypeId: uuid('qualification_type_id')
      .notNull()
      .references(() => qualificationTypes.id, RESTRICT),
    declaredOn: date('declared_on').notNull(),
  },
  (t) => [primaryKey({ columns: [t.borrowerId, t.qualificationTypeId] })],
);

export const OUTING_STATUSES = ['planned', 'approved', 'done'] as const;
export const OUTING_APPROVAL_MODES = ['president', 'noted'] as const;

/** Une sortie officielle, avec sa validation (RM-19, H145). */
export const outings = pgTable(
  'outings',
  {
    id: id(),
    title: text('title').notNull(),
    startOn: date('start_on').notNull(),
    endOn: date('end_on').notNull(),
    place: text('place').notNull(),
    leaderBorrowerId: uuid('leader_borrower_id')
      .notNull()
      .references(() => borrowers.id, RESTRICT),
    status: text('status', { enum: OUTING_STATUSES }).notNull(),
    approvalMode: text('approval_mode', { enum: OUTING_APPROVAL_MODES }),
    /** Le nom du président ; son compte dans `approved_by` s'il a validé lui-même. */
    approvedByName: text('approved_by_name'),
    approvedBy: uuid('approved_by').references(() => users.id, RESTRICT),
    approvedOn: date('approved_on'),
    approvalNotedBy: uuid('approval_noted_by').references(() => users.id, RESTRICT),
    approvalNotedAt: instant('approval_noted_at'),
    createdBy: uuid('created_by').references(() => users.id, RESTRICT),
    createdAt: instant('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('outings_dates_check', sql`${t.endOn} >= ${t.startOn}`),
    check('outings_status_check', oneOf(t.status, OUTING_STATUSES)),
    check('outings_approval_mode_check', oneOf(t.approvalMode, OUTING_APPROVAL_MODES)),
    check(
      'outings_approved_dated_check',
      sql`${t.status} <> 'approved' or ${t.approvedOn} is not null`,
    ),
  ],
);

/** Une sortie officielle : active, remise, annulée ; une sortie perso : les statuts du domaine. */
export const RESERVATION_STATUSES = ['active', ...PERSONAL_RESERVATION_STATUSES] as const;

export const reservations = pgTable(
  'reservations',
  {
    id: id(),
    kind: text('kind').$type<LoanKind>().notNull(),
    outingId: uuid('outing_id').references(() => outings.id, RESTRICT),
    borrowerId: uuid('borrower_id').references(() => borrowers.id, RESTRICT),
    /** Sortie perso : le lieu de remise, choisi à l'acceptation ; vide avant. */
    siteId: uuid('site_id').references(() => sites.id, RESTRICT),
    startOn: date('start_on').notNull(),
    endOn: date('end_on').notNull(),
    status: text('status', { enum: RESERVATION_STATUSES }).notNull(),
    /** Le lieu de la sortie perso, facultatif (Q88). */
    outingPlace: text('outing_place'),
    /** Q88 : une sortie perso créée par un prêt sans réservation. */
    createdByLoan: boolean('created_by_loan').notNull().default(false),
    /** Q67 : dernier jour pour répondre à la demande (H164). */
    expiresOn: date('expires_on'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, RESTRICT),
    createdAt: instant('created_at').notNull().defaultNow(),
    decidedBy: uuid('decided_by').references(() => users.id, RESTRICT),
    decidedAt: instant('decided_at'),
    refusalReason: text('refusal_reason'),
    cancelledBy: uuid('cancelled_by').references(() => users.id, RESTRICT),
    cancelledAt: instant('cancelled_at'),
    /** Obligatoire quand le responsable annule : vérifié par l'API, qui connaît son rôle. */
    cancellationReason: text('cancellation_reason'),
  },
  (t) => [
    check('reservations_kind_check', oneOf(t.kind, LOAN_KINDS)),
    check('reservations_status_check', oneOf(t.status, RESERVATION_STATUSES)),
    check(
      'reservations_subject_check',
      sql`case ${t.kind} when 'personal' then ${t.borrowerId} is not null and ${t.outingId} is null else ${t.outingId} is not null end`,
    ),
    check('reservations_dates_check', sql`${t.endOn} >= ${t.startOn}`),
    check(
      'reservations_site_check',
      sql`${t.siteId} is not null or (${t.kind} = 'personal' and ${t.status} not in ('approved', 'fulfilled'))`,
    ),
    check(
      'reservations_refusal_check',
      sql`${t.status} <> 'refused' or ${t.refusalReason} is not null`,
    ),
    index('reservations_active_site_period_idx')
      .on(t.siteId, t.startOn, t.endOn)
      .where(sql`${t.status} in ('active', 'requested', 'approved')`),
    index('reservations_borrower_idx').on(t.borrowerId),
    index('reservations_outing_idx').on(t.outingId),
  ],
);

export const reservationLines = pgTable(
  'reservation_lines',
  {
    id: id(),
    reservationId: uuid('reservation_id')
      .notNull()
      .references(() => reservations.id, RESTRICT),
    typeId: uuid('type_id')
      .notNull()
      .references(() => equipmentTypes.id, RESTRICT),
    /** La quantité demandée. */
    quantity: integer('quantity').notNull(),
    /** Q81 [HYPOTHÈSE H239] : la quantité acceptée si elle est réduite, 0 compris ; vide sinon. */
    acceptedQuantity: integer('accepted_quantity'),
    /** H51 : les unités qui manquaient le jour de la réservation. */
    missingQuantity: integer('missing_quantity'),
  },
  (t) => [
    unique('reservation_lines_type_key').on(t.reservationId, t.typeId),
    check('reservation_lines_quantity_check', sql`${t.quantity} > 0`),
    check(
      'reservation_lines_accepted_check',
      sql`${t.acceptedQuantity} between 0 and ${t.quantity}`,
    ),
    check('reservation_lines_missing_check', sql`${t.missingQuantity} between 0 and ${t.quantity}`),
  ],
);

/** 12/12 : les sites cochés par l'adhérent dans sa demande. */
export const reservationSites = pgTable(
  'reservation_sites',
  {
    reservationId: uuid('reservation_id')
      .notNull()
      .references(() => reservations.id, RESTRICT),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, RESTRICT),
  },
  (t) => [primaryKey({ columns: [t.reservationId, t.siteId] })],
);

/** 12/12 : la répartition décidée à l'acceptation ; c'est elle qui compte dans le stock. */
export const reservationAllocations = pgTable(
  'reservation_allocations',
  {
    reservationId: uuid('reservation_id')
      .notNull()
      .references(() => reservations.id, RESTRICT),
    typeId: uuid('type_id')
      .notNull()
      .references(() => equipmentTypes.id, RESTRICT),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, RESTRICT),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.reservationId, t.typeId, t.siteId] }),
    check('reservation_allocations_quantity_check', sql`${t.quantity} > 0`),
  ],
);

/** H165, Q70 : le journal d'une réservation, en ajout seul comme `events`. */
export const reservationEvents = pgTable(
  'reservation_events',
  {
    id: id(),
    reservationId: uuid('reservation_id')
      .notNull()
      .references(() => reservations.id, RESTRICT),
    eventType: text('event_type').$type<ReservationEventType>().notNull(),
    occurredAt: instant('occurred_at').notNull(),
    recordedAt: instant('recorded_at').notNull().defaultNow(),
    /** Vide pour le système (expiration). */
    actorUserId: uuid('actor_user_id').references(() => users.id, RESTRICT),
    reason: text('reason'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    check('reservation_events_type_check', oneOf(t.eventType, RESERVATION_EVENT_TYPES)),
    index('reservation_events_reservation_idx').on(
      t.reservationId,
      t.occurredAt.desc().nullsFirst(),
    ),
  ],
);

export const LOAN_STATUSES = ['open', 'closed'] as const;

export const loans = pgTable(
  'loans',
  {
    id: id(),
    kind: text('kind').$type<LoanKind>().notNull(),
    outingId: uuid('outing_id').references(() => outings.id, RESTRICT),
    borrowerId: uuid('borrower_id')
      .notNull()
      .references(() => borrowers.id, RESTRICT),
    pickedUpByName: text('picked_up_by_name'),
    handedOverBy: uuid('handed_over_by')
      .notNull()
      .references(() => users.id, RESTRICT),
    loanedOn: date('loaned_on').notNull(),
    /** RM-20 : obligatoire au prêt perso depuis le 05/12, vérifié par l'API (H240). */
    dueOn: date('due_on'),
    status: text('status', { enum: LOAN_STATUSES }).notNull(),
    reservationId: uuid('reservation_id').references(() => reservations.id, RESTRICT),
    /** 05/12 : lieu de retour facultatif, un site puis un emplacement de ce site. */
    returnSiteId: uuid('return_site_id').references(() => sites.id, RESTRICT),
    returnLocationId: uuid('return_location_id'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    check('loans_kind_check', oneOf(t.kind, LOAN_KINDS)),
    check('loans_status_check', oneOf(t.status, LOAN_STATUSES)),
    // RM-19.
    check('loans_outing_check', sql`(${t.kind} = 'official_outing') = (${t.outingId} is not null)`),
    // Q88 : tout emprunt perso porte sa sortie perso.
    check(
      'loans_personal_outing_check',
      sql`${t.kind} <> 'personal' or ${t.reservationId} is not null`,
    ),
    check('loans_due_check', sql`${t.dueOn} >= ${t.loanedOn}`),
    foreignKey({
      name: 'loans_return_location_of_site_fk',
      columns: [t.returnLocationId, t.returnSiteId],
      foreignColumns: [locations.id, locations.siteId],
    }).onDelete('restrict'),
    check(
      'loans_return_location_needs_site_check',
      sql`${t.returnLocationId} is null or ${t.returnSiteId} is not null`,
    ),
    index('loans_borrower_status_idx').on(t.borrowerId, t.status),
    index('loans_outing_idx').on(t.outingId),
  ],
);

export const loanLines = pgTable(
  'loan_lines',
  {
    id: id(),
    loanId: uuid('loan_id')
      .notNull()
      .references(() => loans.id, RESTRICT),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    returnedOn: date('returned_on'),
    receivedBy: uuid('received_by').references(() => users.id, RESTRICT),
    returnCondition: text('return_condition').$type<PhysicalCondition>(),
  },
  (t) => [
    // RM-03 : un équipement n'est emprunté qu'une fois à la fois.
    uniqueIndex('loan_lines_open_equipment_key')
      .on(t.equipmentId)
      .where(sql`${t.returnedOn} is null`),
    index('loan_lines_loan_idx').on(t.loanId),
    check('loan_lines_condition_check', oneOf(t.returnCondition, PHYSICAL_CONDITIONS)),
    check('loan_lines_return_check', sql`(${t.returnedOn} is null) = (${t.receivedBy} is null)`),
  ],
);
