/** Phase C, domaine A : paramétrage et référentiels (10 tables). */
import { PLACE_COLORS, LOAN_MODES, type LoanMode, type PlaceColor } from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { inspectionTemplates } from './catalog';
import { RESTRICT, archivedAt, id, oneOf } from './columns';

/** Paramètres du club (PAR-09) : une seule ligne. */
export const clubSettings = pgTable(
  'club_settings',
  {
    id: id(),
    clubName: text('club_name').notNull(),
    fiscalYearStartMonth: smallint('fiscal_year_start_month').notNull().default(10),
    /** Vide tant que le club ne l'a pas fixé : aucune valeur par défaut dans les sources. */
    participationAmountCents: integer('participation_amount_cents'),
    obsolescenceN1Months: smallint('obsolescence_n1_months').notNull().default(12),
    obsolescenceN2Months: smallint('obsolescence_n2_months').notNull().default(24),
    /** RM-20 ; vide tant que le club ne l'a pas fixé (Q44). */
    longLoanDays: integer('long_loan_days'),
    /** Phase B, section 8 : « contrôles à faire dans les 30 jours ». */
    inspectionSoonDays: integer('inspection_soon_days').notNull().default(30),
    /** Phase B, section 8 : « rappel 2 jours avant la date de retour ». */
    reminderDaysBeforeDue: integer('reminder_days_before_due').notNull().default(2),
    /** RM-33. */
    nearEndOfLifeDays: integer('near_end_of_life_days').notNull().default(15),
    /** Q38 : un scan exigé avant un contrôle ou un prêt. */
    scanRequired: boolean('scan_required').notNull().default(false),
    /** Q28. */
    borrowerRetentionYears: smallint('borrower_retention_years').notNull().default(3),
    /** H113 : marge avant une sortie, en jours. */
    outingMarginDays: integer('outing_margin_days').notNull().default(0),
    /** Q67 : délai pour répondre à une demande de réservation perso. */
    reservationRequestExpiryDays: integer('reservation_request_expiry_days').notNull().default(7),
  },
  (t) => [
    uniqueIndex('club_settings_single_row').on(sql`(true)`),
    check('club_settings_month_check', sql`${t.fiscalYearStartMonth} between 1 and 12`),
    check(
      'club_settings_positive_check',
      sql`${t.participationAmountCents} >= 0 and ${t.obsolescenceN1Months} > 0 and ${t.obsolescenceN2Months} > 0 and ${t.longLoanDays} > 0 and ${t.inspectionSoonDays} >= 0 and ${t.reminderDaysBeforeDue} >= 0 and ${t.nearEndOfLifeDays} >= 0 and ${t.borrowerRetentionYears} > 0 and ${t.outingMarginDays} >= 0 and ${t.reservationRequestExpiryDays} >= 0`,
    ),
  ],
);

export const categories = pgTable('categories', {
  id: id(),
  name: text('name').notNull().unique(),
  sortOrder: integer('sort_order').notNull(),
  archivedAt: archivedAt(),
});

export const EQUIPMENT_UNITS = ['piece', 'pair', 'set'] as const;

export const equipmentTypes = pgTable(
  'equipment_types',
  {
    id: id(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, RESTRICT),
    /** D-24 : trois lettres majuscules, dans l'identifiant de chaque équipement. */
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    isPpe: boolean('is_ppe').notNull(),
    unit: text('unit', { enum: EQUIPMENT_UNITS }).notNull(),
    /** RM-17, facultative depuis le 07/12 ; sans aucune valeur, non empruntable (H136). */
    loanMode: text('loan_mode').$type<LoanMode>(),
    tracksLength: boolean('tracks_length').notNull().default(false),
    inspectionTemplateId: uuid('inspection_template_id').references(
      () => inspectionTemplates.id,
      RESTRICT,
    ),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('equipment_types_category_name_key').on(t.categoryId, t.name),
    check('equipment_types_code_check', sql`${t.code} ~ '^[A-Z]{3}$'`),
    check('equipment_types_unit_check', oneOf(t.unit, EQUIPMENT_UNITS)),
    check('equipment_types_loan_mode_check', oneOf(t.loanMode, LOAN_MODES)),
  ],
);

export const equipmentSubtypes = pgTable(
  'equipment_subtypes',
  {
    id: id(),
    typeId: uuid('type_id')
      .notNull()
      .references(() => equipmentTypes.id, RESTRICT),
    name: text('name').notNull(),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('equipment_subtypes_type_name_key').on(t.typeId, t.name),
    // Cible de la clé composite de `models` : un sous-type de son propre type.
    unique('equipment_subtypes_id_type_key').on(t.id, t.typeId),
  ],
);

export const manufacturers = pgTable(
  'manufacturers',
  {
    id: id(),
    name: text('name').notNull().unique(),
    /** ISO 3166, deux lettres. */
    country: text('country'),
    website: text('website'),
    archivedAt: archivedAt(),
  },
  (t) => [check('manufacturers_country_check', sql`${t.country} ~ '^[A-Z]{2}$'`)],
);

export const suppliers = pgTable('suppliers', {
  id: id(),
  name: text('name').notNull().unique(),
  email: text('email'),
  phone: text('phone'),
  website: text('website'),
  notes: text('notes'),
  archivedAt: archivedAt(),
});

export const sites = pgTable(
  'sites',
  {
    id: id(),
    name: text('name').notNull().unique(),
    address: text('address'),
    /** Créneaux d'accès, en texte libre. */
    accessSlots: text('access_slots'),
    /** H39 : la couleur repère le lieu ; palette fermée du design system. */
    color: text('color').$type<PlaceColor>(),
    /** 06/12 : seul un site qui prête rend ses équipements prêtables. Faux par défaut (RM-04). */
    lendsEquipment: boolean('lends_equipment').notNull().default(false),
    /** [HYPOTHÈSE H236] L'ordre du registre du club, que H179 et H180 lisent. */
    sortOrder: integer('sort_order').notNull(),
    archivedAt: archivedAt(),
  },
  (t) => [check('sites_color_check', oneOf(t.color, PLACE_COLORS))],
);

export const locations = pgTable(
  'locations',
  {
    id: id(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, RESTRICT),
    parentLocationId: uuid('parent_location_id'),
    /** [HYPOTHÈSE H236] Facultatif : le registre du club n'a pas de code d'emplacement. */
    code: text('code'),
    name: text('name').notNull(),
    color: text('color').$type<PlaceColor>(),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('locations_site_code_key').on(t.siteId, t.code),
    // Cible des clés composites : un emplacement de ce site.
    unique('locations_id_site_key').on(t.id, t.siteId),
    foreignKey({
      name: 'locations_parent_same_site_fk',
      columns: [t.parentLocationId, t.siteId],
      foreignColumns: [t.id, t.siteId],
    }).onDelete('restrict'),
    check('locations_parent_check', sql`${t.parentLocationId} <> ${t.id}`),
    check('locations_color_check', oneOf(t.color, PLACE_COLORS)),
  ],
);

export const colorCodes = pgTable('color_codes', {
  id: id(),
  name: text('name').notNull().unique(),
  color: text('color').notNull(),
  meaning: text('meaning'),
  archivedAt: archivedAt(),
});

export const CUSTOM_FIELD_TARGETS = ['model', 'equipment'] as const;

/** D-10 : les valeurs vivent dans `models.characteristics` et `equipment.custom_values`. */
export const customFieldDefinitions = pgTable(
  'custom_field_definitions',
  {
    id: id(),
    /** Vide : tous les types. */
    typeId: uuid('type_id').references(() => equipmentTypes.id, RESTRICT),
    target: text('target', { enum: CUSTOM_FIELD_TARGETS }).notNull(),
    key: text('key').notNull(),
    label: text('label').notNull(),
    /** [QUESTION Q109] Les types de donnée ne sont pas listés dans les sources : pas de CHECK. */
    dataType: text('data_type').notNull(),
    unit: text('unit'),
    options: jsonb('options'),
    isRequired: boolean('is_required').notNull().default(false),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('custom_field_definitions_key').on(t.typeId, t.target, t.key).nullsNotDistinct(),
    check('custom_field_definitions_target_check', oneOf(t.target, CUSTOM_FIELD_TARGETS)),
  ],
);
