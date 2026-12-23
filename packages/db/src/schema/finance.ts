/** Phase C, domaine G : finance (3 tables). */
import { sql } from 'drizzle-orm';
import { check, date, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { models } from './catalog';
import { RESTRICT, id } from './columns';
import { categories, suppliers } from './settings';

export const purchases = pgTable(
  'purchases',
  {
    id: id(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, RESTRICT),
    purchasedOn: date('purchased_on').notNull(),
    invoiceReference: text('invoice_reference'),
    totalCents: integer('total_cents'),
    notes: text('notes'),
  },
  (t) => [check('purchases_total_check', sql`${t.totalCents} >= 0`)],
);

export const purchaseLines = pgTable(
  'purchase_lines',
  {
    id: id(),
    purchaseId: uuid('purchase_id')
      .notNull()
      .references(() => purchases.id, RESTRICT),
    modelId: uuid('model_id')
      .notNull()
      .references(() => models.id, RESTRICT),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents'),
  },
  (t) => [
    check('purchase_lines_quantity_check', sql`${t.quantity} > 0`),
    check('purchase_lines_price_check', sql`${t.unitPriceCents} >= 0`),
  ],
);

export const budgets = pgTable(
  'budgets',
  {
    id: id(),
    /** Année de début de l'exercice : 2026 pour l'exercice 2026-2027. */
    fiscalYear: integer('fiscal_year').notNull(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, RESTRICT),
    plannedCents: integer('planned_cents').notNull(),
  },
  (t) => [
    unique('budgets_year_category_key').on(t.fiscalYear, t.categoryId),
    check('budgets_planned_check', sql`${t.plannedCents} >= 0`),
  ],
);
