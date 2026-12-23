/** Phase C, domaine C : équipements et identifiants physiques. `documents` est dans journal.ts. */
import {
  AVAILABILITIES,
  DATE_PRECISIONS,
  FIRST_USE_STATUSES,
  LOAN_MODES,
  PHYSICAL_CONDITIONS,
  SAFETY_STATUSES,
  type Availability,
  type DatePrecision,
  type FirstUseStatus,
  type LoanMode,
  type PhysicalCondition,
  type SafetyStatus,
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
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './access';
import { lifespanRules, models } from './catalog';
import { RESTRICT, id, instant, oneOf } from './columns';
import { purchaseLines } from './finance';
import { colorCodes, locations, sites } from './settings';

export const SERIAL_MISSING_REASONS = ['not_provided', 'illegible', 'to_enter'] as const;

/** Q42 : la date limite est connue, indéterminée (à compléter), ou l'équipement n'en a pas. */
export const END_OF_LIFE_STATES = ['known', 'undetermined', 'none'] as const;

/** L'objet physique et son état courant (dictionnaire de la phase C). */
export const equipment = pgTable(
  'equipment',
  {
    id: id(),
    /** D-24, RM-12 : immuable, par exemple BAU-00042. */
    internalCode: text('internal_code').notNull().unique(),
    /** 16/12 : nom libre donné par le club, non unique. */
    internalName: text('internal_name'),
    modelId: uuid('model_id').notNull(),
    manufacturerId: uuid('manufacturer_id').notNull(),
    parentEquipmentId: uuid('parent_equipment_id').references(
      (): AnyPgColumn => equipment.id,
      RESTRICT,
    ),
    serialNumber: text('serial_number'),
    serialMissingReason: text('serial_missing_reason', { enum: SERIAL_MISSING_REASONS }),
    lotNumber: text('lot_number'),
    manufacturedOn: date('manufactured_on'),
    manufacturedOnPrecision: text('manufactured_on_precision').$type<DatePrecision>(),
    purchasedOn: date('purchased_on'),
    firstUseStatus: text('first_use_status').$type<FirstUseStatus>().notNull(),
    /** Vide et « en service » : date inconnue. */
    firstUsedOn: date('first_used_on'),
    firstUsedOnPrecision: text('first_used_on_precision').$type<DatePrecision>(),
    lengthM: numeric('length_m', { precision: 5, scale: 1, mode: 'number' }),
    /** Vide : l'équipement sert sur l'ensemble des sites. */
    siteId: uuid('site_id').references(() => sites.id, RESTRICT),
    locationId: uuid('location_id'),
    colorCodeId: uuid('color_code_id').references(() => colorCodes.id, RESTRICT),
    physicalCondition: text('physical_condition').$type<PhysicalCondition>().notNull(),
    /** Le statut enregistré ; « non autorisé » est calculé par la vue, jamais écrit. */
    safetyStatus: text('safety_status').$type<SafetyStatus>().notNull(),
    availability: text('availability').$type<Availability>().notNull(),
    isLoanable: boolean('is_loanable').notNull(),
    /** 07/12 : vide, comme le modèle. */
    loanMode: text('loan_mode').$type<LoanMode>(),
    /** D-22 : cache écrit par le module de règles. */
    endOfLifeState: text('end_of_life_state', { enum: END_OF_LIFE_STATES }).notNull(),
    endOfLifeOn: date('end_of_life_on'),
    endOfLifeRuleId: uuid('end_of_life_rule_id').references(() => lifespanRules.id, RESTRICT),
    nextInspectionDueOn: date('next_inspection_due_on'),
    customValues: jsonb('custom_values').$type<Record<string, unknown>>().notNull().default({}),
    purchaseLineId: uuid('purchase_line_id').references(() => purchaseLines.id, RESTRICT),
    purchasePriceCents: integer('purchase_price_cents'),
    notes: text('notes'),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
    /** Verrouillage optimiste. */
    version: integer('version').notNull().default(1),
  },
  (t) => [
    // RM-11 : le fabricant est celui du modèle.
    foreignKey({
      name: 'equipment_model_manufacturer_fk',
      columns: [t.modelId, t.manufacturerId],
      foreignColumns: [models.id, models.manufacturerId],
    }).onDelete('restrict'),
    // L'emplacement est de ce site.
    foreignKey({
      name: 'equipment_location_of_site_fk',
      columns: [t.locationId, t.siteId],
      foreignColumns: [locations.id, locations.siteId],
    }).onDelete('restrict'),
    check(
      'equipment_location_needs_site_check',
      sql`${t.locationId} is null or ${t.siteId} is not null`,
    ),
    uniqueIndex('equipment_serial_key')
      .on(t.manufacturerId, t.serialNumber)
      .where(sql`${t.serialNumber} is not null`),
    check(
      'equipment_serial_reason_check',
      sql`(${t.serialNumber} is null) = (${t.serialMissingReason} is not null)`,
    ),
    check(
      'equipment_serial_reason_values_check',
      oneOf(t.serialMissingReason, SERIAL_MISSING_REASONS),
    ),
    check('equipment_internal_name_check', sql`char_length(${t.internalName}) between 1 and 80`),
    check('equipment_not_own_parent_check', sql`${t.parentEquipmentId} <> ${t.id}`),
    check(
      'equipment_manufactured_precision_check',
      oneOf(t.manufacturedOnPrecision, DATE_PRECISIONS),
    ),
    check('equipment_first_used_precision_check', oneOf(t.firstUsedOnPrecision, DATE_PRECISIONS)),
    check('equipment_first_use_status_check', oneOf(t.firstUseStatus, FIRST_USE_STATUSES)),
    check(
      'equipment_never_used_check',
      sql`${t.firstUseStatus} <> 'never_used' or ${t.firstUsedOn} is null`,
    ),
    check('equipment_length_check', sql`${t.lengthM} > 0`),
    check('equipment_physical_condition_check', oneOf(t.physicalCondition, PHYSICAL_CONDITIONS)),
    check('equipment_safety_status_check', oneOf(t.safetyStatus, SAFETY_STATUSES)),
    check('equipment_availability_check', oneOf(t.availability, AVAILABILITIES)),
    check('equipment_loan_mode_check', oneOf(t.loanMode, LOAN_MODES)),
    check('equipment_end_of_life_state_check', oneOf(t.endOfLifeState, END_OF_LIFE_STATES)),
    check(
      'equipment_end_of_life_date_check',
      sql`(${t.endOfLifeState} = 'known') = (${t.endOfLifeOn} is not null)`,
    ),
    // Phase C : « vide si inconnu, jamais 0 ».
    check('equipment_purchase_price_check', sql`${t.purchasePriceCents} > 0`),
    index('equipment_model_idx').on(t.modelId),
    index('equipment_site_availability_idx').on(t.siteId, t.availability),
    index('equipment_safety_status_idx').on(t.safetyStatus),
    index('equipment_end_of_life_idx').on(t.endOfLifeOn),
    index('equipment_next_inspection_idx').on(t.nextInspectionDueOn),
    index('equipment_parent_idx').on(t.parentEquipmentId),
    index('equipment_internal_code_trgm_idx').using('gin', t.internalCode.op('gin_trgm_ops')),
    index('equipment_serial_number_trgm_idx').using('gin', t.serialNumber.op('gin_trgm_ops')),
    index('equipment_internal_name_trgm_idx').using('gin', t.internalName.op('gin_trgm_ops')),
  ],
);

export const PHYSICAL_IDENTIFIER_KINDS = ['qr', 'nfc', 'rfid'] as const;
export const IDENTIFIER_REMOVAL_REASONS = ['reprinted', 'label_missing'] as const;

/** RM-12, D-24 : le QR contient le code seul. Trois états d'étiquette en découlent (H102). */
export const physicalIdentifiers = pgTable(
  'physical_identifiers',
  {
    id: id(),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    kind: text('kind', { enum: PHYSICAL_IDENTIFIER_KINDS }).notNull(),
    value: text('value').notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
    printedAt: instant('printed_at'),
    printedBy: uuid('printed_by').references((): AnyPgColumn => users.id, RESTRICT),
    /** Le premier scan du QR par la caméra. */
    confirmedAt: instant('confirmed_at'),
    confirmedBy: uuid('confirmed_by').references((): AnyPgColumn => users.id, RESTRICT),
    removedAt: instant('removed_at'),
    removalReason: text('removal_reason', { enum: IDENTIFIER_REMOVAL_REASONS }),
  },
  (t) => [
    uniqueIndex('physical_identifiers_active_value_key')
      .on(t.value)
      .where(sql`${t.removedAt} is null`),
    uniqueIndex('physical_identifiers_active_equipment_kind_key')
      .on(t.equipmentId, t.kind)
      .where(sql`${t.removedAt} is null`),
    check('physical_identifiers_kind_check', oneOf(t.kind, PHYSICAL_IDENTIFIER_KINDS)),
    check(
      'physical_identifiers_removal_reason_check',
      oneOf(t.removalReason, IDENTIFIER_REMOVAL_REASONS),
    ),
    check(
      'physical_identifiers_removal_check',
      sql`(${t.removedAt} is null) = (${t.removalReason} is null)`,
    ),
  ],
);
