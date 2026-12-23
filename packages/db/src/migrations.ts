import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { DatabaseHandle } from './client';

const MIGRATIONS_FOLDER = join(import.meta.dirname, '../migrations');

/** Applique les migrations manquantes, uniquement vers l'avant (phase C). */
export async function applyMigrations({ pool }: DatabaseHandle): Promise<void> {
  await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_FOLDER });
}
