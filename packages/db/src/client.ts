import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema';

/** La base, ou une transaction ouverte sur elle : un service accepte les deux (D-09). */
export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export interface DatabaseHandle {
  readonly db: Database;
  readonly pool: pg.Pool;
  readonly close: () => Promise<void>;
}

/** Au plus cinq connexions : une petite base par club (D-04, D-31). */
const MAX_CONNECTIONS = 5;
/** Une base injoignable se signale vite, au lieu de faire attendre la requête. */
const CONNECTION_TIMEOUT_MS = 3000;

/** Ouvre un groupe de connexions ; aucune n'est établie avant la première requête. */
export function createDatabase(url: string): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString: url,
    max: MAX_CONNECTIONS,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });
  // Une connexion au repos coupée par la base ne doit pas arrêter le serveur : le groupe la remplace.
  pool.on('error', (error) => {
    console.error(`Connexion à la base perdue : ${error.message}`);
  });
  return { db: drizzle(pool, { schema }), pool, close: () => pool.end() };
}
