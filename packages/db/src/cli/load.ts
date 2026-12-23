import { isoDate } from '@app/domain';
import { buildDemoDataset } from '@app/fixtures';
import { sql } from 'drizzle-orm';
import type { Database } from '../client';
import { seedDemo } from '../seed/demo';

/** Construit le jeu fictif au jour de la base, celui de la vue, et le charge. */
export async function loadDemo(db: Database): Promise<string> {
  const { rows } = await db.execute<{ today: string }>(sql`select app_today()::text as today`);
  const today = isoDate(rows[0]?.today ?? '');
  const data = buildDemoDataset(today);
  await seedDemo(db, data);
  return `Jeu fictif du ${today} chargé : ${String(data.equipment.length)} équipements, ${String(data.events.length)} événements.`;
}
