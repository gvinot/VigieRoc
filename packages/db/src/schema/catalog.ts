/** Phase C, domaine B : catalogue et règles (5 tables). */
import {
  LIFESPAN_SOURCES,
  LOAN_MODES,
  SCOPE_LEVELS,
  type LifespanSource,
  type LoanMode,
} from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { RESTRICT, archivedAt, id, oneOf } from './columns';
import { categories, equipmentSubtypes, equipmentTypes, manufacturers } from './settings';

export const models = pgTable(
  'models',
  {
    id: id(),
    manufacturerId: uuid('manufacturer_id')
      .notNull()
      .references(() => manufacturers.id, RESTRICT),
    typeId: uuid('type_id')
      .notNull()
      .references(() => equipmentTypes.id, RESTRICT),
    subtypeId: uuid('subtype_id'),
    reference: text('reference').notNull(),
    name: text('name').notNull(),
    materials: text('materials'),
    /** Données variables, validées par leurs définitions ; la longueur de série y est `length_m`. */
    characteristics: jsonb('characteristics')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    /** RM-28 : vide, comme le type. */
    loanMode: text('loan_mode').$type<LoanMode>(),
    replacementPriceCents: integer('replacement_price_cents'),
    manufacturerUrl: text('manufacturer_url'),
    /** H120 : vide, la marge du club. */
    outingMarginDays: integer('outing_margin_days'),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('models_manufacturer_reference_key').on(t.manufacturerId, t.reference),
    // RM-11 : cible de la clé composite de `equipment`.
    unique('models_id_manufacturer_key').on(t.id, t.manufacturerId),
    foreignKey({
      name: 'models_subtype_of_type_fk',
      columns: [t.subtypeId, t.typeId],
      foreignColumns: [equipmentSubtypes.id, equipmentSubtypes.typeId],
    }).onDelete('restrict'),
    check('models_loan_mode_check', oneOf(t.loanMode, LOAN_MODES)),
    check('models_replacement_price_check', sql`${t.replacementPriceCents} >= 0`),
    check('models_outing_margin_check', sql`${t.outingMarginDays} between 0 and 365`),
  ],
);

/** Composition type d'un ensemble : la dégaine et ses trois composants. */
export const modelComponents = pgTable(
  'model_components',
  {
    id: id(),
    setModelId: uuid('set_model_id')
      .notNull()
      .references(() => models.id, RESTRICT),
    componentTypeId: uuid('component_type_id')
      .notNull()
      .references(() => equipmentTypes.id, RESTRICT),
    defaultComponentModelId: uuid('default_component_model_id').references(
      () => models.id,
      RESTRICT,
    ),
    quantity: integer('quantity').notNull(),
  },
  (t) => [check('model_components_quantity_check', sql`${t.quantity} > 0`)],
);

/**
 * RM-08, RM-09, Q42, Q43. Une version déjà utilisée n'est jamais modifiée. Deux versions de même
 * source et de même portée ne se chevauchent pas : contrainte d'exclusion
 * `lifespan_rules_no_overlap`, que Drizzle ne sait pas exprimer et que la migration écrit en SQL.
 */
export const lifespanRules = pgTable(
  'lifespan_rules',
  {
    id: id(),
    source: text('source').$type<LifespanSource>().notNull(),
    /** D'où vient la règle, en clair : la notice, la norme. */
    sourceLabel: text('source_label').notNull(),
    scope: text('scope', { enum: SCOPE_LEVELS }).notNull(),
    modelId: uuid('model_id').references(() => models.id, RESTRICT),
    manufacturerId: uuid('manufacturer_id').references(() => manufacturers.id, RESTRICT),
    typeId: uuid('type_id').references(() => equipmentTypes.id, RESTRICT),
    categoryId: uuid('category_id').references(() => categories.id, RESTRICT),
    /** Q42 : durée de vie illimitée selon la notice ; alors aucune durée. */
    isUnlimited: boolean('is_unlimited').notNull().default(false),
    fromManufactureMonths: integer('from_manufacture_months'),
    storageMonths: integer('storage_months'),
    fromFirstUseMonths: integer('from_first_use_months'),
    validFrom: date('valid_from').notNull(),
    /** Dernier jour de validité, inclus ; vide pour la version en cours. */
    validUntil: date('valid_until'),
  },
  (t) => [
    check('lifespan_rules_source_check', oneOf(t.source, LIFESPAN_SOURCES)),
    check(
      'lifespan_rules_scope_check',
      sql`case ${t.scope}
        when 'model' then ${t.modelId} is not null and num_nonnulls(${t.manufacturerId}, ${t.typeId}, ${t.categoryId}) = 0
        when 'manufacturer_type' then ${t.manufacturerId} is not null and ${t.typeId} is not null and num_nonnulls(${t.modelId}, ${t.categoryId}) = 0
        when 'type' then ${t.typeId} is not null and num_nonnulls(${t.modelId}, ${t.manufacturerId}, ${t.categoryId}) = 0
        when 'category' then ${t.categoryId} is not null and num_nonnulls(${t.modelId}, ${t.manufacturerId}, ${t.typeId}) = 0
        else false end`,
    ),
    check(
      'lifespan_rules_durations_check',
      sql`${t.isUnlimited} = (num_nonnulls(${t.fromManufactureMonths}, ${t.storageMonths}, ${t.fromFirstUseMonths}) = 0) and ${t.fromManufactureMonths} > 0 and ${t.storageMonths} > 0 and ${t.fromFirstUseMonths} > 0`,
    ),
    check('lifespan_rules_validity_check', sql`${t.validUntil} >= ${t.validFrom}`),
  ],
);

/** RM-30, Q22 : jamais modifié une fois utilisé ; une nouvelle version le remplace. */
export const inspectionTemplates = pgTable(
  'inspection_templates',
  {
    id: id(),
    name: text('name').notNull(),
    version: integer('version').notNull().default(1),
    periodMonths: integer('period_months').notNull(),
    sourceLabel: text('source_label').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    replacesTemplateId: uuid('replaces_template_id').references(
      (): AnyPgColumn => inspectionTemplates.id,
      RESTRICT,
    ),
  },
  (t) => [
    unique('inspection_templates_name_version_key').on(t.name, t.version),
    check('inspection_templates_period_check', sql`${t.periodMonths} > 0`),
    check('inspection_templates_version_check', sql`${t.version} > 0`),
  ],
);

export const inspectionTemplateItems = pgTable(
  'inspection_template_items',
  {
    id: id(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => inspectionTemplates.id, RESTRICT),
    sortOrder: integer('sort_order').notNull(),
    label: text('label').notNull(),
    help: text('help'),
    /** Vide : l'équipement lui-même ; sinon chaque composant rattaché de ce type (P7, étape 5). */
    componentTypeId: uuid('component_type_id').references(
      (): AnyPgColumn => equipmentTypes.id,
      RESTRICT,
    ),
  },
  (t) => [unique('inspection_template_items_order_key').on(t.templateId, t.sortOrder)],
);
