/**
 * Des bases PostgreSQL jetables pour les tests (Testcontainers, phase D). Demande Docker.
 *
 * Un seul conteneur pour toute la suite, démarré par `setup` (option `globalSetup` de Vitest) :
 * les migrations y sont appliquées une fois, puis chaque fichier de test en copie une base vide.
 */
import { randomUUID } from 'node:crypto';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { inject } from 'vitest';
import type { TestProject } from 'vitest/node';
import { createDatabase, type DatabaseHandle } from './client';
import { applyMigrations } from './migrations';

/** La même image que docker-compose.yml. */
const IMAGE = 'postgres:18-alpine';
/** La base migrée que chaque fichier copie ; personne n'y reste connecté. */
const TEMPLATE = 'template_app';

declare module 'vitest' {
  export interface ProvidedContext {
    postgresUrl: string;
  }
}

function withDatabase(url: string, name: string): string {
  const result = new URL(url);
  result.pathname = `/${name}`;
  return result.href;
}

/** Exécute une commande dans une connexion ouverte puis fermée. */
async function once(url: string, run: (handle: DatabaseHandle) => Promise<unknown>): Promise<void> {
  const handle = createDatabase(url);
  try {
    await run(handle);
  } finally {
    await handle.close();
  }
}

export async function setup(project: TestProject): Promise<() => Promise<void>> {
  const container = await new PostgreSqlContainer(IMAGE)
    // Une base jetable, en mémoire vive : aucune durabilité, de petits caches.
    .withTmpFs({ '/var/lib/postgresql': 'rw' })
    .withEnvironment({ POSTGRES_INITDB_ARGS: '--no-sync' })
    .withCommand(['postgres', '-c', 'fsync=off', '-c', 'shared_buffers=32MB', '-c', 'jit=off'])
    .start();
  const stop = async () => {
    await container.stop();
  };
  try {
    const url = container.getConnectionUri();
    await once(url, ({ db }) => db.execute(sql.raw(`create database ${TEMPLATE}`)));
    await once(withDatabase(url, TEMPLATE), applyMigrations);
    project.provide('postgresUrl', url);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

export interface TestDatabase extends DatabaseHandle {
  readonly url: string;
}

/** Une base neuve, migrée et vide, propre au fichier de test. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const server = inject('postgresUrl');
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await once(server, ({ db }) =>
    db.execute(sql.raw(`create database ${name} template ${TEMPLATE}`)),
  );
  const url = withDatabase(server, name);
  return { ...createDatabase(url), url };
}
