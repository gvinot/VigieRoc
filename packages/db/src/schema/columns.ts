/**
 * Briques communes aux tables (phase C, « Statut et principes de modélisation »).
 */
import { sql, type SQL } from 'drizzle-orm';
import { customType, timestamp, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';

/** D-20 : clé primaire `uuid` générée par `uuidv7()`, intégrée à PostgreSQL 18. */
export const id = () =>
  uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`);

/** Un instant : `timestamptz` (phase C, types). */
export const instant = (name: string) => timestamp(name, { withTimezone: true });

/** Les référentiels s'archivent, ils ne se suppriment pas (RM-14). */
export const archivedAt = () => instant('archived_at');

/** Texte insensible à la casse (extension `citext`) : l'email d'un compte. */
export const citext = customType<{ data: string }>({ dataType: () => 'citext' });

/** RM-14 : aucune suppression en cascade ; toute clé étrangère est en `ON DELETE RESTRICT`. */
export const RESTRICT = { onDelete: 'restrict' } as const;

/**
 * D-21 : une liste de valeurs fixée par le code est un `text` avec un CHECK. Les valeurs viennent
 * de `packages/domain`, qui les définit une seule fois. Une colonne vide passe le CHECK.
 */
export function oneOf(column: AnyPgColumn, values: readonly string[]): SQL {
  const list = values.map((v) => `'${v.replaceAll("'", "''")}'`).join(', ');
  return sql`${column} in (${sql.raw(list)})`;
}
