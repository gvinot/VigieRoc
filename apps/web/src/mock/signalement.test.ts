/**
 * OPS-08 · Signaler une anomalie depuis la fiche, sur l'API simulée (POST /anomalies) : les mêmes
 * règles qu'un problème signalé au retour (Q39, section 4, photos), les refus de H55, le
 * signalement d'un lecteur (H56, validée le 04/12), l'action de la fiche et la clé d'idempotence.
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
  nature: 'damage',
  severity: 'major',
  immobilize: true,
  physicalCondition: 'damaged',
};
const LABEL: ReturnProblem = {
  description: 'Étiquette décollée',
  nature: 'other',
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
      { ...CRACK, severity: 'critical', physicalCondition: 'unusable' },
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
    expect(result.equipment.safetyStatus).toEqual({ status });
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

describe('Le signalement d’un lecteur (section 7, H56, validée le 04/12)', () => {
  it.each([
    // qui, gravité, immobiliser, réponse, statut après
    // Q39 impose l'immobilisation : c'est une règle, le lecteur immobilise.
    ['J. Durand', 'major', true, 201, 'immobilized'],
    ['J. Durand', 'critical', true, 201, 'immobilized'],
    ['J. Durand', 'minor', false, 201, 'authorized'],
    // Mineure : immobiliser est l'action « Immobiliser », qui demande safety.restrict.
    ['J. Durand', 'minor', true, 403, 'authorized'],
    ['A. Roux', 'minor', true, 201, 'immobilized'],
    ['A. Roux', 'major', true, 201, 'immobilized'],
  ] as const)(
    '%s, %s, immobiliser %s : %i, %s',
    async (name, severity, immobilize, expected, status) => {
      asUser(name);
      expect(await actionsOf(V2)).toContain('report_anomaly');
      const before = {
        anomalies: store.dataset.anomalies.length,
        events: store.dataset.events.length,
      };
      const { status: code, json } = await report(V2, {
        description: 'Sangle entaillée',
        severity,
        immobilize,
        ...(severity === 'minor'
          ? { nature: 'other' as const }
          : { nature: 'damage' as const, physicalCondition: 'damaged' as const }),
      });
      expect(code, JSON.stringify(json)).toBe(expected);
      expect(equipment(V2).safetyStatus).toBe(status);
      if (expected === 403) {
        expect(ProblemSchema.parse(json).code).toBe('auth.forbidden');
        expect(store.dataset.anomalies.length).toBe(before.anomalies);
        expect(store.dataset.events.length).toBe(before.events);
        return;
      }
      const result = AnomalyReportedSchema.parse(json);
      // L'événement nomme la personne qui signale.
      expect(result.events.every((e) => e.actor?.displayName === name)).toBe(true);
      const detail = AnomalyDetailSchema.parse(
        await get(route(ROUTES.anomaly, { id: result.anomaly.id })),
      );
      expect(detail.reportedBy.displayName).toBe(name);
      expect(detail.duringReturn).toBe(false);
    },
  );
});

// --- Rebut proposé (H55) ---------------------------------------------------------------------

describe('Rebut proposé : le signalement est accepté ([HYPOTHÈSE H55])', () => {
  /** V2 : une anomalie mineure, puis le rebut proposé ; il reste Autorisé et prêtable (H47). */
  async function minorThenDisposal(): Promise<{ first: string; disposal: string }> {
    const first = (await reported(V2, LABEL)).anomaly.id;
    const decided = await post(route(ROUTES.anomalyDecision, { id: first }), {
      decision: 'propose_disposal',
      reason: 'Baudrier de plus de dix ans.',
      physicalCondition: 'damaged',
    });
    expect(decided.status, JSON.stringify(decided.json)).toBe(200);
    const disposal = store.dataset.disposals.find(
      (d) => d.equipmentId === equipment(V2).id && d.status === 'proposed',
    );
    if (!disposal) throw new Error('rebut absent');
    return { first, disposal: disposal.id };
  }
  const decide = (id: string) =>
    post(route(ROUTES.anomalyDecision, { id }), {
      decision: 'send_to_maintenance',
      reason: 'Réparation.',
      physicalCondition: 'damaged',
    });
  const openIds = async () =>
    AnomaliesSchema.parse(await get(ROUTES.anomalies)).items.map((a) => a.id);

  it.each([
    // cas, préparation, statut avant, statut après
    ['Autorisé et prêtable après une anomalie mineure', 'minor', 'authorized', 'immobilized'],
    ['S12, déjà immobilisé', 'S12', 'immobilized', 'immobilized'],
  ] as const)('%s : accepté, Q39 s’applique', async (_label, setup, before, after) => {
    const code = setup === 'S12' ? S12 : V2;
    if (setup === 'minor') {
      await minorThenDisposal();
      // Le rebut proposé laisse le statut tel quel (H47) : V2 reste prêtable.
      const scan = ScanResponseSchema.parse(await get(route(ROUTES.scan, { code: V2 })));
      expect(scan.equipment.verdict.loanable).toBe(true);
    }
    expect(equipment(code).safetyStatus).toBe(before);
    expect(await actionsOf(code)).toContain('report_anomaly');
    const result = await reported(code, CRACK);
    expect(equipment(code).safetyStatus).toBe(after);
    expect(result.equipment.verdict.usable).toBe(false);
    expect(await openIds()).toContain(result.anomaly.id);
  });

  it('entre-temps, P8 ne la décide pas : l’administrateur tranche d’abord', async () => {
    await minorThenDisposal();
    const second = (await reported(V2, CRACK)).anomaly.id;
    const { status, json } = await decide(second);
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe('anomaly.disposal_proposed');
    expect(store.dataset.anomalies.find((a) => a.id === second)?.status).toBe('open');
  });

  it.each([
    // décision de l'administrateur, statut de la première, de la nouvelle, P8 ensuite
    ['validé', { decision: 'approve' }, 'decided', 'decided', 409],
    ['refusé', { decision: 'refuse', reason: 'Encore en bon état.' }, 'open', 'open', 200],
  ] as const)(
    'rebut %s : la première anomalie %s, la nouvelle %s ; P8 répond %i',
    async (_label, body, firstAfter, secondAfter, p8) => {
      const { first, disposal } = await minorThenDisposal();
      const second = (await reported(V2, CRACK)).anomaly.id;
      asUser('A. Leroy');
      const res = await post(route(ROUTES.disposalApproval, { id: disposal }), body);
      expect(res.status, JSON.stringify(res.json)).toBe(200);
      const row = (id: string) => store.dataset.anomalies.find((a) => a.id === id);
      expect(row(first)?.status).toBe(firstAfter);
      expect(row(second)?.status).toBe(secondAfter);
      // Validé : la nouvelle suit le rebut et sort de la file ; refusé : les deux s'y retrouvent.
      expect((await openIds()).includes(second)).toBe(secondAfter === 'open');
      if (secondAfter === 'decided') {
        expect(row(second)).toMatchObject({
          decision: 'disposal_proposed',
          note: `Close à la validation du rebut de ${V2}`,
        });
        expect(equipment(V2).safetyStatus).toBe('disposed');
      }
      asUser('A. Roux');
      expect((await decide(second)).status).toBe(p8);
    },
  );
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

// --- Nature d'une anomalie ([PROPOSITION du 07/12]) --------------------------------------------

describe('[PROPOSITION du 07/12] la nature d’une anomalie et l’état physique déclaré (H147)', () => {
  it.each([
    // nature, état déclaré, réponse, code du refus
    ['damage', 'worn', 201, undefined],
    ['damage', 'damaged', 201, undefined],
    ['damage', 'unusable', 201, undefined],
    ['damage', undefined, 422, 'anomaly.physical_condition_required'],
    ['damage', 'good', 422, 'anomaly.physical_condition_not_allowed'],
    ['damage', 'new', 422, 'anomaly.physical_condition_not_allowed'],
    ['event', undefined, 201, undefined],
    ['event', 'damaged', 422, 'anomaly.physical_condition_unexpected'],
    ['other', undefined, 201, undefined],
    ['other', 'worn', 422, 'anomaly.physical_condition_unexpected'],
  ] as const)('%s, état %s : %i %s', async (nature, condition, expected, code) => {
    const before = {
      condition: equipment(V2).physicalCondition,
      anomalies: store.dataset.anomalies.length,
      events: store.dataset.events.length,
    };
    const { status, json } = await report(V2, {
      description: 'Sangle entaillée',
      nature,
      severity: 'major',
      immobilize: true,
      ...(condition ? { physicalCondition: condition } : {}),
    });
    expect(status, JSON.stringify(json)).toBe(expected);
    if (code) {
      expect(ProblemSchema.parse(json).code).toBe(code);
      // Refusé avant toute écriture : ni anomalie, ni événement, ni immobilisation.
      expect(store.dataset.anomalies.length).toBe(before.anomalies);
      expect(store.dataset.events.length).toBe(before.events);
      expect(equipment(V2).safetyStatus).toBe('authorized');
      return;
    }
    // La gravité décide seule de l'immobilisation (Q39), quelle que soit la nature.
    expect(equipment(V2).safetyStatus).toBe('immobilized');
    expect(equipment(V2).physicalCondition).toBe(condition ?? before.condition);
  });

  it('sans nature : la demande est refusée (400), rien n’est écrit', async () => {
    const before = store.dataset.anomalies.length;
    const { status } = await post(ROUTES.anomalies, {
      equipmentId: equipment(V2).id,
      accessMode: 'scan',
      problem: { description: 'Sangle entaillée', severity: 'minor', immobilize: false },
    });
    expect(status).toBe(400);
    expect(store.dataset.anomalies.length).toBe(before);
  });

  it.each([
    // nature, état, phrase de l'historique, état déclaré sur l'anomalie, état proposé à la décision
    [
      'damage',
      'damaged',
      'Sangle entaillée. Dégât constaté. Gravité majeure. État physique déclaré : Bon état → Endommagé.',
      'damaged',
      'damaged',
    ],
    ['event', undefined, 'Sangle entaillée. Événement subi. Gravité majeure.', undefined, 'good'],
    [
      'other',
      undefined,
      'Sangle entaillée. Autre nature (manquant, marquage, notice). Gravité majeure.',
      undefined,
      'good',
    ],
  ] as const)(
    '%s : l’historique note la nature, et qui a déclaré l’état',
    async (nature, condition, summary, declared, proposed) => {
      asUser('C. Martin');
      expect(equipment(V2).physicalCondition).toBe('good');
      const result = await reported(V2, {
        description: 'Sangle entaillée',
        nature,
        severity: 'major',
        immobilize: true,
        ...(condition ? { physicalCondition: condition } : {}),
      });
      const event = result.events.find((e) => e.eventType === 'anomaly_reported');
      expect(event?.summary?.replaceAll(' ', ' ')).toBe(summary);
      expect(event?.actor?.displayName).toBe('C. Martin');
      const detail = AnomalyDetailSchema.parse(
        await get(route(ROUTES.anomaly, { id: result.anomaly.id })),
      );
      expect(detail.nature).toBe(nature);
      expect(detail.declaredCondition?.condition).toBe(declared);
      expect(detail.declaredCondition?.declaredBy.displayName).toBe(
        declared ? 'C. Martin' : undefined,
      );
      // P8 : l'état déclaré est proposé à la décision, sinon l'état actuel.
      expect(detail.decisionCondition).toBe(proposed);
    },
  );
});
