import { sql } from 'drizzle-orm';
import { applyMigrations } from '../migrations';
import { loadDemo } from './load';
import { runCommand } from './run';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Efface la base de développement, puis la recrée avec le jeu fictif du jour. */
await runCommand(async (handle, url) => {
  const { db } = handle;
  if (!LOCAL_HOSTS.includes(url.hostname)) {
    throw new Error(
      `Refusé : « ${url.hostname} » n’est pas ce poste, la base ne sera pas effacée.`,
    );
  }
  // Un autre PostgreSQL peut tourner sur ce poste : on n'efface qu'une base créée par nos migrations.
  const { rows } = await db.execute<{ tables: boolean; ours: boolean }>(sql`select
    exists (select 1 from pg_tables where schemaname = 'public') as tables,
    to_regclass('public.equipment_effective_status') is not null
      and to_regclass('drizzle.__drizzle_migrations') is not null as ours`);
  if (rows[0]?.tables !== false && rows[0]?.ours !== true) {
    throw new Error('Refusé : cette base a des tables qui ne viennent pas de ce dépôt.');
  }
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema public cascade`);
  await db.execute(sql`create schema public`);
  await applyMigrations(handle);
  return loadDemo(db);
});
