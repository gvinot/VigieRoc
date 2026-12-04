/**
 * OPS-08 · Signaler une anomalie depuis la fiche, sur l'API simulée (POST /anomalies) : les mêmes
 * règles qu'un problème signalé au retour (Q39, section 4, photos), les refus de H55, le
 * signalement d'un lecteur ([PROPOSITION] H56), l'action de la fiche et la clé d'idempotence.
 * Tests par tables de cas.
 */
import {
  AnomaliesSchema,
  AnomalyDetailSchema,
  AnomalyReportedSchema,
  IDEMPOTENCY_KEY_HEADER,
  PhotoUploadSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  route,
  type ReturnProblem,
} from '@app/contracts';
import { isoDate, type SafetyStatus } from '@app/domain';
import type { EquipmentRow } from '@app/fixtures';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));
const BASE = 'http://demo.invalid';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  store.reset(today);
});

// --- Données fictives ------------------------------------------------------------------------

/** V2 : un baudrier autorisé et disponible. */
const V2 = 'BAU-00001';
/** Le baudrier à l'étiquette presque illisible : une anomalie mineure ouverte, autorisé. */
const MINOR = 'BAU-00019';
/** S5 : la dégaine immobilisée, son anomalie ouverte. */
const S5_SET = 'DEG-00059';
/** Un mousqueton rattaché à une dégaine autorisée d'Aplemont. */
const BOLT = 'MOU-00068';
/** Une raquette en maintenance. */
const IN_MAINTENANCE = 'RAQ-00214';
/** S12 : le casque fêlé, rebut proposé. */
const S12 = 'CAS-00024';
/** S4 : la sangle rebutée. */
const DISPOSED = 'SAN-00050';

function equipment(code: string): EquipmentRow {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
/** Le casque que Léa Bernard a emprunté le 29/11. */
function borrowedHelmet(): string {
  const lea = store.dataset.borrowers.find((b) => b.lastName === 'Bernard');
  const loan = store.dataset.loans.find((l) => l.borrowerId === lea?.id && l.status === 'open');
  const codes = (loan?.lines ?? []).map(
    (l) => store.dataset.equipment.find((e) => e.id === l.equipmentId)?.internalCode ?? '',
  );
  const helmet = codes.find((c) => c.startsWith('CAS'));
  if (!helmet) throw new Error('casque de Léa absent');
  return helmet;
}
function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

let keyCounter = 0;
const newKey = () => `01938ddd-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(path: string, body: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const get = async (path: string) => (await fetch(`${BASE}${path}`)).json() as Promise<unknown>;

const CRACK: ReturnProblem = {
  description: 'Fêlure sur la coque',
  severity: 'major',
  immobilize: true,
};
const LABEL: ReturnProblem = {
  description: 'Étiquette décollée',
  severity: 'minor',
  immobilize: false,
};

const report = (code: string, problem: ReturnProblem = CRACK, key?: string) =>
  post(ROUTES.anomalies, { equipmentId: equipment(code).id, accessMode: 'scan', problem }, key);

async function reported(code: string, problem: ReturnProblem = CRACK) {
  const { status, json } = await report(code, problem);
  expect(status, JSON.stringify(json)).toBe(201);
  return AnomalyReportedSchema.parse(json);
}

const actionsOf = async (code: string) =>
  ScanResponseSchema.parse(await get(route(ROUTES.scan, { code }))).actions;

// --- Signalements acceptés ---------------------------------------------------------------------

describe('OPS-08 depuis la fiche : les règles du retour (Q39, section 4)', () => {
  it.each([
    // cas, code, problème, statut après, disponibilité après, événements
    [
      'mineure sans immobiliser',
      (): string => V2,
      LABEL,
      'authorized',
      'available',
      ['anomaly_reported'],
    ],
    [
      'mineure, immobilisée au choix',
      (): string => V2,
      { ...LABEL, immobilize: true },
      'immobilized',
      'available',
      ['anomaly_reported', 'immobilized'],
    ],
    [
      'majeure',
      (): string => V2,
      CRACK,
      'immobilized',
      'available',
      ['anomaly_reported', 'immobilized'],
    ],
    [
      'critique',
      (): string => V2,
      { ...CRACK, severity: 'critical' },
      'immobilized',
      'available',
      ['anomaly_reported', 'immobilized'],
    ],
    // H55 : emprunté, l'équipement reste emprunté ; l'anomalie n'a pas d'emprunt d'origine.
    [
      'emprunté',
      borrowedHelmet,
      CRACK,
      'immobilized',
      'on_loan',
      ['anomaly_reported', 'immobilized'],
    ],
    // H55 : l'anomalie porte sur le composant, qui suit son ensemble pour la disponibilité (RM-29).
    [
      'composant rattaché',
      (): string => BOLT,
      CRACK,
      'immobilized',
      'available',
      ['anomaly_reported', 'immobilized'],
    ],
    // H55 : une autre anomalie s'ajoute à celle qui est ouverte.
    [
      'anomalie déjà ouverte',
      (): string => MINOR,
      CRACK,
      'immobilized',
      'available',
      ['anomaly_reported', 'immobilized'],
    ],
    // H15 : déjà immobilisé, rien ne change, et pas d'événement « immobilisation ».
    [
      'déjà immobilisé',
      (): string => S5_SET,
      CRACK,
      'immobilized',
      'available',
      ['anomaly_reported'],
    ],
  ] as const)('%s', async (_label, pick, problem, status, availability, events) => {
    const code = pick();
    const before = store.dataset.anomalies.length;
    const result = await reported(code, problem);
    const eq = equipment(code);
    expect(eq.safetyStatus).toBe(status satisfies SafetyStatus);
    expect(eq.availability).toBe(availability);
    // L'API renvoie le nouveau verdict : l'écran n'a rien à calculer.
    expect(result.equipment.safetyStatus).toBe(status);
    expect(result.equipment.verdict.usable).toBe(status !== 'immobilized');
    expect(result.events.map((e) => e.eventType)).toEqual(events);
    expect(result.events.every((e) => e.accessMode === 'scan')).toBe(true);
    expect(result.anomaly).toMatchObject({
      code,
      description: problem.description,
      severity: problem.severity,
      immobilizing: problem.immobilize,
      photos: [],
    });
    expect(store.dataset.anomalies.length).toBe(before + 1);
    expect(store.dataset.anomalies.at(-1)?.loanId).toBeUndefined();
    // La nouvelle anomalie entre dans la file de P8.
    const { items } = AnomaliesSchema.parse(await get(ROUTES.anomalies));
    expect(items.some((a) => a.id === result.anomaly.id)).toBe(true);
  });

  it('Q39 : une anomalie majeure qui n’immobilise pas est refusée par le contrat', async () => {
    const { status } = await report(V2, { ...CRACK, immobilize: false });
    expect(status).toBe(400);
    expect(store.dataset.anomalies.some((a) => a.description === CRACK.description)).toBe(false);
  });
});

// --- Refus (H55) -------------------------------------------------------------------------------

describe('OPS-08 depuis la fiche : les refus ([HYPOTHÈSE H55])', () => {
  it.each([
    ['en maintenance', (): string => IN_MAINTENANCE, 'anomaly.in_maintenance'],
    ['rebut proposé', (): string => S12, 'anomaly.disposal_proposed'],
    ['rebuté', (): string => DISPOSED, 'anomaly.disposed'],
  ] as const)('%s : 409 %s, rien n’est écrit', async (_label, pick, code) => {
    const target = pick();
    const before = {
      anomalies: store.dataset.anomalies.length,
      events: store.dataset.events.length,
    };
    const { status, json } = await report(target);
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(store.dataset.anomalies.length).toBe(before.anomalies);
    expect(store.dataset.events.length).toBe(before.events);
    // La fiche ne propose pas l'action.
    expect(await actionsOf(target)).not.toContain('report_anomaly');
  });

  it('RM-29 : le composant d’un ensemble en maintenance l’est aussi', async () => {
    const set = equipment(BOLT).parentEquipmentId ?? '';
    const row = store.dataset.equipment.find((e) => e.id === set);
    if (!row) throw new Error('ensemble absent');
    row.availability = 'in_maintenance';
    const { status, json } = await report(BOLT);
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe('anomaly.in_maintenance');
  });

  it.each([V2, MINOR, S5_SET, BOLT])(
    '%s : la fiche propose « Signaler une anomalie »',
    async (code) => {
      expect(await actionsOf(code)).toContain('report_anomaly');
    },
  );
});

// --- Qui signale (section 7, H56) ----------------------------------------------------------------

describe('Le signalement d’un lecteur (section 7, [PROPOSITION] H56)', () => {
  it.each([
    ['un lecteur', 'J. Durand'],
    ['un éditeur', 'A. Roux'],
  ])('%s immobilise selon Q39 ; l’événement le nomme', async (_label, name) => {
    asUser(name);
    expect(await actionsOf(V2)).toContain('report_anomaly');
    const result = await reported(V2);
    expect(equipment(V2).safetyStatus).toBe('immobilized');
    expect(result.events.map((e) => [e.eventType, e.actor?.displayName])).toEqual([
      ['anomaly_reported', name],
      ['immobilized', name],
    ]);
    const detail = AnomalyDetailSchema.parse(
      await get(route(ROUTES.anomaly, { id: result.anomaly.id })),
    );
    expect(detail.reportedBy.displayName).toBe(name);
    expect(detail.duringReturn).toBe(false);
  });
});

// --- Photos et idempotence ---------------------------------------------------------------------

describe('Photos et clé d’idempotence', () => {
  async function upload(name: string): Promise<string> {
    const { status, json } = await post(
      ROUTES.photoUploads,
      { name, mimeType: 'image/jpeg', size: 4 },
      null,
    );
    expect(status).toBe(201);
    const { storageKey, uploadUrl } = PhotoUploadSchema.parse(json);
    await fetch(`${BASE}${uploadUrl}`, {
      method: 'PUT',
      body: new Uint8Array([1, 2, 3, 4]),
      headers: { 'Content-Type': 'image/jpeg' },
    });
    return storageKey;
  }

  it.each([[[]], [['coque.jpg']], [['coque.jpg', 'jugulaire.jpg']]])(
    'photos %j : jointes à l’anomalie, montrées en P8',
    async (names) => {
      const keys = await Promise.all(names.map(upload));
      const result = await reported(V2, {
        ...CRACK,
        ...(keys.length > 0 ? { photos: keys.map((storageKey) => ({ storageKey })) } : {}),
      });
      expect(result.anomaly.photos.map((p) => p.name)).toEqual(names);
      const detail = AnomalyDetailSchema.parse(
        await get(route(ROUTES.anomaly, { id: result.anomaly.id })),
      );
      expect(detail.photos.map((p) => p.name)).toEqual(names);
    },
  );

  it('une photo pas envoyée est refusée, et rien n’est écrit', async () => {
    const before = store.dataset.anomalies.length;
    const { status, json } = await report(V2, {
      ...CRACK,
      photos: [{ storageKey: 'photos/inconnue' }],
    });
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('photo.not_uploaded');
    expect(store.dataset.anomalies.length).toBe(before);
    expect(equipment(V2).safetyStatus).toBe('authorized');
  });

  it('la même clé renvoyée : une seule anomalie', async () => {
    const key = newKey();
    const first = await report(V2, CRACK, key);
    const again = await report(V2, CRACK, key);
    expect(again).toEqual(first);
    expect(store.dataset.anomalies.filter((a) => a.description === CRACK.description)).toHaveLength(
      1,
    );
  });
});
