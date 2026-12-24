import type { Database } from '@app/db';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DATABASE } from '../database/database.module';

export interface Health {
  readonly server: 'ok';
  readonly database: 'ok' | 'unavailable';
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Le serveur répond, puisqu'il exécute ceci ; la base, si elle répond à une requête vide. */
  async check(): Promise<Health> {
    try {
      await this.db.execute(sql`select 1`);
      return { server: 'ok', database: 'ok' };
    } catch (error) {
      // La cause va au journal technique, pas dans la réponse, qui est publique. L'erreur de Drizzle,
      // elle, n'y va pas : elle cite les paramètres de la requête, donc peut-être un nom (phase D).
      this.logger.error('La base ne répond pas', error instanceof Error ? error.cause : undefined);
      return { server: 'ok', database: 'unavailable' };
    }
  }
}
