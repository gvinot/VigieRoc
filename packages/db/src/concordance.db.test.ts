/**
 * Concordance entre SQL et TypeScript (D-22, R2) : sur tout le jeu fictif, la vue
 * `equipment_effective_status` donne le même verdict que `packages/domain`, à la même date du
 * jour. Sans ce test, une liste pourrait dire « utilisable » et la fiche « non utilisable ».
 */
import {
  AVAILABILITIES,
  LOAN_MODES,
  NOT_AUTHORIZED_REASONS,
  SAFETY_STATUSES,
  VERDICT_TITLES,
  addDays,
  effectiveLoanMode,
  effectiveSafetyStatus,
  evaluateVerdict,
  isoDate,
  ppeChecklistMissing,
  type EquipmentState,
  type IsoDate,
} from '@app/domain';
import { buildDemoDataset, type DemoDataset, type EquipmentRow } from '@app/fixtures';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from './client';
import { equipment, equipmentEffectiveStatus } from './schema';
import { seedDemo } from './seed/demo';
import { createTestDatabase, type TestDatabase } from './testing';

const TODAY = isoDate('2026-12-23');

/** L'état qu'attend packages/domain, lu dans le jeu comme le fait l'API simulée. */
function stateReader(data: DemoDataset): (item: EquipmentRow) => EquipmentState {
  const models = new Map(data.models.map((m) => [m.id, m]));
  const types = new Map(data.types.map((t) => [t.id, t]));
  const sites = new Map(data.sites.map((x) => [x.id, x]));
  const byId = new Map(data.equipment.map((e) => [e.id, e]));
  const checkedWithSet = new Set(
    data.inspectionTemplates.flatMap((t) => t.items.map((i) => i.componentTypeId)),
  );
  const stateOf = (item: EquipmentRow): EquipmentState => {
    const model = models.get(item.modelId);
    const type = types.get(model?.typeId ?? '');
    if (!model || !type) throw new Error(`Modèle inconnu : ${item.internalCode}`);
    const parent = byId.get(item.parentEquipmentId ?? '');
    return {
      code: item.internalCode,
      safety: {
        recordedStatus: item.safetyStatus,
        inspectionRequired: type.inspectionTemplateId !== undefined,
        ...(item.nextInspectionDueOn ? { nextInspectionDueOn: item.nextInspectionDueOn } : {}),
      },
      endOfLife: item.endOfLife,
      availability: item.availability,
      loanEnabled: item.isLoanable,
      loanMode: effectiveLoanMode(type.loanMode, model.loanModeOverride, item.loanModeOverride),
      ...(parent ? { parentCode: parent.internalCode } : {}),
      components: data.equipment.filter((e) => e.parentEquipmentId === item.id).map(stateOf),
      siteLends: sites.get(item.siteId)?.lendsEquipment ?? true,
      checklistMissing: ppeChecklistMissing({
        isPpe: type.isPpe,
        hasChecklist: type.inspectionTemplateId !== undefined,
        checkedWithSet: checkedWithSet.has(type.id),
      }),
    };
  };
  return stateOf;
}

/** Ce que la vue et le module doivent dire pareil d'un équipement. */
interface Judgement {
  readonly status: string;
  readonly reason: string | null;
  readonly verdict: string;
  readonly usable: boolean;
  readonly loanable: boolean;
  readonly personalLoanable: boolean;
  readonly endOfLifeNear: boolean;
}

function fromDomain(data: DemoDataset, today: IsoDate): Record<string, Judgement> {
  const stateOf = stateReader(data);
  const options = { settings: { nearEndOfLifeDays: data.settings.nearEndOfLifeDays } };
  return Object.fromEntries(
    data.equipment.map((item) => {
      const state = stateOf(item);
      const verdict = evaluateVerdict(state, today, options);
      const status = effectiveSafetyStatus(state, today, options);
      return [
        item.internalCode,
        {
          status: status.status,
          reason: status.status === 'not_authorized' ? status.reason : null,
          verdict: verdict.title,
          usable: verdict.usable,
          loanable: verdict.loanable,
          personalLoanable: evaluateVerdict(state, today, { ...options, loanKind: 'personal' })
            .loanable,
          endOfLifeNear: verdict.endOfLifeNear !== undefined,
        },
      ];
    }),
  );
}

async function fromView(db: Database, today: IsoDate): Promise<Record<string, Judgement>> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.today', ${today}, true)`);
    const rows = await tx
      .select()
      .from(equipmentEffectiveStatus)
      .innerJoin(equipment, eq(equipment.id, equipmentEffectiveStatus.equipmentId));
    return Object.fromEntries(
      rows.map(({ equipment: item, equipment_effective_status: view }) => {
        expect(view.asOf).toBe(today);
        return [
          item.internalCode,
          {
            status: view.effectiveStatus,
            reason: view.notAuthorizedReason,
            verdict: view.verdict,
            usable: view.isUsable,
            loanable: view.isLoanable,
            personalLoanable: view.isLoanable && view.loanMode === 'personal_allowed',
            endOfLifeNear: view.isEndOfLifeNear,
          },
        ];
      }),
    );
  });
}

/**
 * Le même jeu, avec les situations que ses scénarios ne montrent pas : chaque équipement reçoit
 * une autre combinaison des champs que lit le verdict, chacun changeant à son propre rythme.
 */
function crossed(data: DemoDataset): DemoDataset {
  const at = <T>(values: readonly T[], n: number): T => values[n % values.length] as T;
  const dates = [-400, -1, 0, 1, 14, 15, 16, 400].map((n) => addDays(data.today, n));
  return {
    ...data,
    // Un type EPI sans liste de contrôle (H118), et un type sans modalité (H136).
    types: data.types.map(({ inspectionTemplateId, loanMode, ...type }) => ({
      ...type,
      ...(inspectionTemplateId && type.code !== 'CAS' ? { inspectionTemplateId } : {}),
      ...(loanMode && type.code !== 'RAQ' ? { loanMode } : {}),
    })),
    equipment: data.equipment.map((original, i) => {
      const item = { ...original };
      delete item.nextInspectionDueOn;
      const due = at([undefined, ...dates], i);
      const mode = at([undefined, undefined, ...LOAN_MODES], Math.floor(i / 2));
      const end = at(['undetermined', 'none', ...dates, ...dates], Math.floor(i / 3));
      return {
        ...item,
        // Autorisé une fois sur deux : c'est là que les autres champs comptent.
        safetyStatus: at(['authorized', ...SAFETY_STATUSES, 'authorized'], Math.floor(i / 5)),
        availability: at(['available', 'available', ...AVAILABILITIES], Math.floor(i / 7)),
        isLoanable: i % 11 !== 0,
        ...(due ? { nextInspectionDueOn: due } : {}),
        ...(mode ? { loanModeOverride: mode } : {}),
        endOfLife:
          end === 'undetermined'
            ? { kind: 'undetermined', missing: ['manufacture_date'] }
            : end === 'none'
              ? { kind: 'none', reason: 'unlimited' }
              : { kind: 'known', date: isoDate(end), boundBy: 'manufacture' },
      };
    }),
  };
}

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(async () => {
  await database.close();
});

/** Charge un jeu, lance le test, puis annule tout : chaque test part d'une base vide. */
async function withDataset(data: DemoDataset, run: (db: Database) => Promise<void>): Promise<void> {
  const rollback = new Error('annulation voulue');
  await database.db
    .transaction(async (tx) => {
      await seedDemo(tx, data);
      await run(tx);
      throw rollback;
    })
    .catch((error: unknown) => {
      if (error !== rollback) throw error;
    });
}

describe('concordance de la vue equipment_effective_status et de packages/domain', () => {
  it('donne le même verdict pour chaque équipement des fixtures, le jour même et plus tard', async () => {
    const data = buildDemoDataset(TODAY);
    await withDataset(data, async (db) => {
      // Les jours suivants font passer échéances et dates limites, sans toucher aux données.
      for (const days of [0, 1, 12, 13, 60, 400, 4000]) {
        const day = addDays(TODAY, days);
        const expected = fromDomain(data, day);
        expect(Object.keys(expected)).toHaveLength(data.equipment.length);
        expect(await fromView(db, day), `au ${day}`).toEqual(expected);
      }
    });
  });

  it('donne le même verdict pour les combinaisons que les fixtures ne montrent pas', async () => {
    const data = crossed(buildDemoDataset(TODAY));
    const expected = fromDomain(data, TODAY);
    // Le croisement couvre tous les titres et toutes les raisons, sinon il ne prouve rien.
    const judgements = Object.values(expected);
    expect(new Set(judgements.map((j) => j.verdict))).toEqual(new Set(VERDICT_TITLES));
    expect(new Set(judgements.map((j) => j.reason))).toEqual(
      new Set([null, ...NOT_AUTHORIZED_REASONS]),
    );
    await withDataset(data, async (db) => {
      expect(await fromView(db, TODAY)).toEqual(expected);
    });
  });
});
