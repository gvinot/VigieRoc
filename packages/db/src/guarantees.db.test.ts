/**
 * Les garanties portées par la base (phase C, « Garanties portées par la base ») : un bug de
 * l'application ne peut pas les contourner. Chaque cas part du jeu fictif et doit être refusé.
 */
import { isoDate } from '@app/domain';
import { buildDemoDataset } from '@app/fixtures';
import { DrizzleQueryError, sql, type SQL } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDemo } from './seed/demo';
import { createTestDatabase, type TestDatabase } from './testing';

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
  await seedDemo(database.db, buildDemoDataset(isoDate('2026-12-23')));
});
afterAll(async () => {
  await database.close();
});

/** Le nom de la contrainte qui refuse, ou le message d'un déclencheur ; tout est annulé. */
async function refusalOf(statement: SQL): Promise<string> {
  const accepted = new Error('accepté');
  try {
    await database.db.transaction(async (tx) => {
      await tx.execute(statement);
      throw accepted;
    });
  } catch (error) {
    if (error === accepted) return 'accepté';
    if (error instanceof DrizzleQueryError && error.cause instanceof pg.DatabaseError) {
      return error.cause.constraint ?? error.cause.message;
    }
    throw error;
  }
  return 'accepté';
}

const code = (value: string) => sql`(select id from equipment where internal_code = ${value})`;

describe('garanties portées par la base', () => {
  it.each<[string, SQL, string]>([
    [
      'RM-03 : un équipement déjà emprunté ne s’emprunte pas une deuxième fois',
      sql`insert into loan_lines (loan_id, equipment_id) select loan_id, equipment_id from loan_lines where returned_on is null limit 1`,
      'loan_lines_open_equipment_key',
    ],
    [
      'RM-11 : un n° de série est unique par fabricant',
      sql`update equipment set serial_number = (select serial_number from equipment where internal_code = 'BAU-00001') where internal_code = 'BAU-00002'`,
      'equipment_serial_key',
    ],
    [
      'RM-11 : le fabricant est celui du modèle',
      sql`update equipment set manufacturer_id = (select id from manufacturers where name = 'Fabricant D') where internal_code = 'BAU-00001'`,
      'equipment_model_manufacturer_fk',
    ],
    [
      'RM-11 : un n° de série absent est motivé',
      sql`update equipment set serial_number = null where internal_code = 'BAU-00001'`,
      'equipment_serial_reason_check',
    ],
    [
      'D-08 : un composant ne reçoit pas de composant',
      sql`update equipment set parent_equipment_id = (select id from equipment where parent_equipment_id is not null limit 1) where internal_code = 'BAU-00001'`,
      'equipment_single_level',
    ],
    [
      'D-08 : un ensemble ne devient pas un composant',
      sql`update equipment set parent_equipment_id = ${code('BAU-00001')} where id = (select parent_equipment_id from equipment where parent_equipment_id is not null limit 1)`,
      'equipment_single_level',
    ],
    [
      'RM-07 : le journal ne se modifie pas',
      sql`update events set reason = 'autre'`,
      'Le journal « events » est en ajout seul (RM-07) : UPDATE refusé',
    ],
    [
      'RM-07 : le journal ne s’efface pas',
      sql`delete from events`,
      'Le journal « events » est en ajout seul (RM-07) : DELETE refusé',
    ],
    [
      'H247 : le journal des comptes ne se modifie pas',
      sql`update user_events set event_type = 'user_created'`,
      'Le journal « user_events » est en ajout seul (RM-07) : UPDATE refusé',
    ],
    [
      'H247 : le journal des comptes ne s’efface pas',
      sql`delete from user_events`,
      'Le journal « user_events » est en ajout seul (RM-07) : DELETE refusé',
    ],
    [
      'H247 : le journal des comptes ne se vide pas',
      sql`truncate user_events`,
      'Le journal « user_events » est en ajout seul (RM-07) : TRUNCATE refusé',
    ],
    [
      'RM-07 : le journal ne se vide pas',
      sql`truncate events`,
      'Le journal « events » est en ajout seul (RM-07) : TRUNCATE refusé',
    ],
    [
      'RM-04 : une remise en service sans motif',
      sql`insert into events (equipment_id, event_type, occurred_at) values (${code('BAU-00001')}, 'returned_to_service', now())`,
      'events_lift_reason_check',
    ],
    [
      'RM-12 : un seul QR actif par équipement',
      sql`insert into physical_identifiers (equipment_id, kind, value) select equipment_id, kind, 'AUTRE' from physical_identifiers limit 1`,
      'physical_identifiers_active_equipment_kind_key',
    ],
    [
      'RM-12 : un QR actif n’est pas partagé',
      sql`insert into physical_identifiers (equipment_id, kind, value) select (select id from equipment e where not exists (select 1 from physical_identifiers p where p.equipment_id = e.id) limit 1), 'nfc', value from physical_identifiers limit 1`,
      'physical_identifiers_active_value_key',
    ],
    [
      'D-23 : un document n’a qu’un objet',
      sql`insert into documents (kind, storage_key, name, mime_type, size_bytes, equipment_id, model_id) select 'photo', 'cle', 'photo.jpg', 'image/jpeg', 1, id, model_id from equipment limit 1`,
      'documents_single_owner_check',
    ],
    [
      'RM-18 : une participation par emprunteur et par exercice',
      sql`insert into participations (borrower_id, fiscal_year, paid_on, amount_cents, recorded_by) select borrower_id, fiscal_year, paid_on, amount_cents, recorded_by from participations limit 1`,
      'participations_borrower_year_key',
    ],
    [
      'RM-19 : un emprunt de sortie officielle a sa sortie',
      sql`update loans set outing_id = null where kind = 'official_outing'`,
      'loans_outing_check',
    ],
    [
      'Q88 : un emprunt perso a sa sortie perso',
      sql`update loans set reservation_id = null where kind = 'personal'`,
      'loans_personal_outing_check',
    ],
    [
      'RM-09 : deux versions d’une règle ne se chevauchent pas',
      sql`insert into lifespan_rules (source, source_label, scope, manufacturer_id, type_id, from_manufacture_months, valid_from) select source, 'autre', scope, manufacturer_id, type_id, 60, '2026-01-01' from lifespan_rules where scope = 'manufacturer_type' limit 1`,
      'lifespan_rules_no_overlap',
    ],
    [
      'RM-06 : un seul rebut en cours par équipement',
      sql`insert into disposals (equipment_id, proposed_by, proposed_on, reason, status) select equipment_id, proposed_by, proposed_on, reason, 'proposed' from disposals where status = 'approved' limit 1`,
      'disposals_current_equipment_key',
    ],
    [
      'phase C : une anomalie traitée a sa décision',
      sql`update anomalies set status = 'decided' where status = 'open'`,
      'anomalies_decided_check',
    ],
    [
      'phase C : « non autorisé » ne s’enregistre jamais',
      sql`update equipment set safety_status = 'not_authorized'`,
      'equipment_safety_status_check',
    ],
    [
      'phase C : une seule ligne de paramètres du club',
      sql`insert into club_settings (club_name) values ('Autre')`,
      'club_settings_single_row',
    ],
    [
      'phase C : l’emplacement est de ce site',
      sql`update equipment set location_id = (select id from locations where name = 'Malle ouverture') where internal_code = 'BAU-00001'`,
      'equipment_location_of_site_fk',
    ],
  ])('%s', async (_title, statement, refusal) => {
    expect(await refusalOf(statement)).toBe(refusal);
  });

  it('RM-14 : une donnée citée par une autre ne se supprime pas', async () => {
    expect(await refusalOf(sql`delete from models`)).toMatch(/_fk$/);
    expect(await refusalOf(sql`delete from borrowers`)).toMatch(/_fk$/);
  });

  it('accepte une nouvelle version de règle qui commence après la précédente', async () => {
    expect(
      await refusalOf(sql`with closed as (
        update lifespan_rules set valid_until = '2025-12-31' where scope = 'manufacturer_type' returning *
      ) select 1 from closed`),
    ).toBe('accepté');
  });

  it('refuse de charger le jeu fictif dans une base qui a déjà des données', async () => {
    await expect(seedDemo(database.db, buildDemoDataset(isoDate('2026-12-23')))).rejects.toThrow(
      'La base contient déjà des données',
    );
  });

  it('contient toutes les lignes du jeu fictif, et les sorties des emprunts perso rendus (H241)', async () => {
    const data = buildDemoDataset(isoDate('2026-12-23'));
    const past = data.loans.filter((l) => l.kind === 'personal' && !l.reservationId);
    expect(past).toHaveLength(3);
    const expected = {
      users: data.users.length,
      borrowers: data.borrowers.length,
      participations: data.participations.length,
      licences: data.licences.length,
      models: data.models.length,
      lifespan_rules: data.lifespanRules.length,
      equipment: data.equipment.length,
      physical_identifiers: data.physicalIdentifiers.length,
      outings: data.outings.length,
      reservations: data.reservations.length + past.length,
      loans: data.loans.length,
      loan_lines: data.loans.flatMap((l) => l.lines).length,
      inspections: data.inspections.length,
      inspection_results: data.inspections.flatMap((i) => i.results).length,
      anomalies: data.anomalies.length,
      disposals: data.disposals.length,
      events: data.events.length,
    };
    const loaded = await Promise.all(
      Object.keys(expected).map(async (table) => {
        const { rows } = await database.db.execute<{ n: number }>(
          sql`select count(*)::int as n from ${sql.identifier(table)}`,
        );
        return [table, rows[0]?.n];
      }),
    );
    expect(Object.fromEntries(loaded)).toEqual(expected);
  });

  it('compte 54 tables, toutes avec une clé primaire', async () => {
    const { rows } = await database.db.execute<{ tables: number; keys: number }>(
      sql`select count(*)::int as tables, count(i.indexrelid)::int as keys from pg_class c left join pg_index i on i.indrelid = c.oid and i.indisprimary where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`,
    );
    expect(rows[0]).toEqual({ tables: 54, keys: 54 });
  });
});
