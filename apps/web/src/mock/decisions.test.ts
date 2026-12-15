/**
 * P8 · Décider après une anomalie, sur l'API simulée : la file (OPS-11, Q39), les quatre décisions
 * d'une personne habilitée (RM-04, RM-05, RM-15, section 4, RM-06), la validation du rebut par un
 * administrateur, les droits (phase B, section 7) et la clé d'idempotence. Tests par tables de cas.
 */
import {
  AnomaliesSchema,
  AnomalyDecidedSchema,
  AnomalyDetailSchema,
  DisposalDecidedSchema,
  DisposalDetailSchema,
  DisposalsSchema,
  IDEMPOTENCY_KEY_HEADER,
  InspectionRecordedSchema,
  InspectionsDueSchema,
  MaintenanceReturnedSchema,
  ProblemSchema,
  ROUTES,
  route,
  type InspectionAnswer,
} from '@app/contracts';
import { isoDate, type EventType } from '@app/domain';
import type { AnomalyRow, EquipmentRow } from '@app/fixtures';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { verdictTrace } from '../fiche/verdictText';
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

/** V8 : la dégaine DEG-00063, dont le mousqueton MOU-00064 est immobilisé par une anomalie. */
const V8_SET = 'DEG-00063';
const V8_BOLT = 'MOU-00064';
/** S5 : la dégaine DEG-00059, immobilisée par un contrôle non conforme sur MOU-00061. */
const S5_SET = 'DEG-00059';
const S5_ROPE = 'MOU-00061';
/** S12 : le casque fêlé, rebut proposé en attente d'un administrateur. */
const S12 = 'CAS-00024';
/** Une autre dégaine d'Aplemont, autorisée. */
const OTHER_BOLT = 'MOU-00068';
/** S4 : la sangle retirée l'an dernier, rebutée. */
const OLD_SLING = 'SAN-00050';

function equipment(code: string): EquipmentRow {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
const byId = (id: string) => store.dataset.equipment.find((e) => e.id === id);
const typeCode = (eq: EquipmentRow) => {
  const model = store.dataset.models.find((m) => m.id === eq.modelId);
  return store.dataset.types.find((t) => t.id === model?.typeId)?.code;
};
/** Les deux mousquetons neufs en réserve à Aplemont. */
const freeCarabiners = () =>
  store.dataset.equipment
    .filter((e) => typeCode(e) === 'MOU' && e.parentEquipmentId === undefined)
    .filter((e) => e.safetyStatus === 'authorized')
    .map((e) => e.internalCode);
const FREE = () => freeCarabiners()[0] ?? '';

function openAnomaly(code: string): AnomalyRow {
  const eq = equipment(code);
  const anomaly = store.dataset.anomalies.find(
    (a) => a.equipmentId === eq.id && a.status === 'open',
  );
  if (!anomaly) throw new Error(`${code} sans anomalie ouverte`);
  return anomaly;
}
/** L'anomalie mineure, sans immobilisation : le baudrier à l'étiquette presque illisible. */
function minorAnomaly(): AnomalyRow {
  const a = store.dataset.anomalies.find((x) => x.description === 'Étiquette presque illisible');
  if (!a) throw new Error('anomalie mineure absente');
  return a;
}
const codeOf = (anomaly: AnomalyRow) => byId(anomaly.equipmentId)?.internalCode ?? '';

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

let keyCounter = 0;
const newKey = () => `01938bbb-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(path: string, body: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  const json: unknown = await response.json();
  if (response.status >= 400) {
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  }
  return { status: response.status, json };
}

async function get(path: string) {
  const response = await fetch(`${BASE}${path}`);
  return { status: response.status, json: (await response.json()) as unknown };
}

/**
 * [VALIDÉ le 07/12] L'état physique est obligatoire dans une décision : sans état précisé, le
 * test confirme l'état actuel de l'équipement. Les cas propres à l'état le donnent eux-mêmes.
 */
const withCondition = (anomaly: AnomalyRow, body: unknown): unknown =>
  typeof body === 'object' && body !== null && !('physicalCondition' in body)
    ? {
        ...body,
        physicalCondition: store.dataset.equipment.find((e) => e.id === anomaly.equipmentId)
          ?.physicalCondition,
      }
    : body;

const decide = (anomaly: AnomalyRow, body: unknown, key?: string | null) =>
  post(route(ROUTES.anomalyDecision, { id: anomaly.id }), withCondition(anomaly, body), key);

async function decided(anomaly: AnomalyRow, body: unknown) {
  const { status, json } = await decide(anomaly, body);
  expect(status, JSON.stringify(json)).toBe(200);
  return AnomalyDecidedSchema.parse(json);
}

async function refused(anomaly: AnomalyRow, body: unknown, status: number, code: string) {
  const before = counts();
  const res = await decide(anomaly, body);
  expect(res.status, JSON.stringify(res.json)).toBe(status);
  expect(ProblemSchema.parse(res.json).code).toBe(code);
  // Un refus n'écrit rien.
  expect(counts()).toEqual(before);
}

/** Ce qu'une décision écrit : un refus ne doit rien laisser. */
function counts() {
  const d = store.dataset;
  return {
    inspections: d.inspections.length,
    anomalies: d.anomalies.map((a) => a.status).join(),
    disposals: d.disposals.map((x) => x.status).join(),
    events: d.events.length,
    statuses: d.equipment.map((e) => `${e.safetyStatus}/${e.availability}`).join(),
    parents: d.equipment.map((e) => e.parentEquipmentId ?? '').join(),
  };
}

/** Le contrôle d'une remise en service (P7), lié à l'anomalie : conforme sauf ce que le cas change. */
async function inspectFor(
  anomaly: AnomalyRow,
  code: string,
  over: Readonly<Record<number, InspectionAnswer['result']>> = {},
) {
  const eq = equipment(code);
  const template = await get(
    `${route(ROUTES.equipmentInspectionTemplate, { id: eq.id })}?anomalyId=${anomaly.id}`,
  );
  expect(template.status, JSON.stringify(template.json)).toBe(200);
  const { id: templateId, items } = template.json as { id: string; items: { order: number }[] };
  const res = await post(ROUTES.inspections, {
    equipmentId: eq.id,
    templateId,
    anomalyId: anomaly.id,
    accessMode: 'search',
    answers: items.map((i) => ({ order: i.order, result: over[i.order] ?? 'compliant' })),
    // Non conforme, « Endommagé » vaut pour toute nature, dégât constaté compris (Q69, 07/12).
    physicalCondition: Object.values(over).includes('non_compliant') ? 'damaged' : 'good',
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return InspectionRecordedSchema.parse(res.json);
}

const eventsOf = (events: readonly { eventType: EventType; equipmentId: string }[]) =>
  events.map((e) => `${byId(e.equipmentId)?.internalCode ?? '?'}:${e.eventType}`);

// --- La file des anomalies (OPS-11) ----------------------------------------------------------

describe('La file des anomalies : GET /v1/anomalies', () => {
  it('les anomalies ouvertes, les plus graves d’abord, puis les plus anciennes (Q39)', async () => {
    const { status, json } = await get(ROUTES.anomalies);
    expect(status).toBe(200);
    const { items } = AnomaliesSchema.parse(json);
    const rank = { critical: 0, major: 1, minor: 2 } as const;
    const keys = items.map((i) => `${String(rank[i.severity ?? 'minor'])} ${i.reportedOn}`);
    expect(keys).toEqual([...keys].sort());
    expect(items.map((i) => i.code)).toEqual(
      expect.arrayContaining([V8_BOLT, S5_SET, codeOf(minorAnomaly())]),
    );
    // S12 : la décision est prise, le rebut attend l'administrateur.
    expect(items.map((i) => i.code)).not.toContain(S12);
  });

  it('chaque ligne : immobilisé ou utilisable, et l’ensemble d’un composant', async () => {
    const { items } = AnomaliesSchema.parse((await get(ROUTES.anomalies)).json);
    const v8 = items.find((i) => i.code === V8_BOLT);
    expect(v8).toMatchObject({ setCode: V8_SET, immobilized: true, severity: 'major' });
    const minor = items.find((i) => i.id === minorAnomaly().id);
    expect(minor).toMatchObject({ immobilized: false, severity: 'minor' });
  });
});

describe('Une anomalie : GET /v1/anomalies/{id}', () => {
  it('V8 : le mousqueton en cause, sa dégaine à contrôler, les mousquetons libres', async () => {
    const anomaly = openAnomaly(V8_BOLT);
    const { status, json } = await get(route(ROUTES.anomaly, { id: anomaly.id }));
    expect(status).toBe(200);
    const detail = AnomalyDetailSchema.parse(json);
    expect(detail.target.code).toBe(V8_SET);
    expect(detail.equipment.verdict.title).toBe('immobilized');
    expect(detail.set?.code).toBe(V8_SET);
    const bolt = detail.set?.components.find((c) => c.code === V8_BOLT);
    expect(bolt?.inCause).toBe(true);
    expect(bolt?.candidates.map((c) => c.code)).toEqual(freeCarabiners());
    expect(detail.set?.components.filter((c) => c.inCause)).toHaveLength(1);
    expect(detail.inspections).toEqual([]);
  });

  it('un baudrier n’est pas un ensemble : remplacer un composant est sans objet', async () => {
    const anomaly = minorAnomaly();
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: anomaly.id }))).json,
    );
    expect(detail.set).toBeUndefined();
    expect(detail.target.code).toBe(codeOf(anomaly));
  });
});

// --- Remettre en service (RM-05) --------------------------------------------------------------

describe('Remettre en service : un contrôle conforme lié à l’anomalie, puis la décision motivée', () => {
  it('[H43] le contrôle lié à l’anomalie ne change aucun statut et n’ouvre pas d’autre anomalie', async () => {
    const anomaly = openAnomaly(V8_BOLT);
    const anomalies = store.dataset.anomalies.length;
    const recorded = await inspectFor(anomaly, V8_SET);
    expect(recorded.kind).toBe('after_anomaly');
    expect(recorded.anomaly).toBeUndefined();
    expect(store.dataset.anomalies).toHaveLength(anomalies);
    expect(equipment(V8_BOLT).safetyStatus).toBe('immobilized');
    expect(equipment(V8_SET).safetyStatus).toBe('authorized');
    expect(recorded.safetyStatusAfter).toBe('authorized');
    expect(store.dataset.inspections.at(-1)?.anomalyId).toBe(anomaly.id);
  });

  it.each([
    // V8 : l'anomalie porte sur le mousqueton ; le contrôle, sur sa dégaine.
    ['V8, mousqueton immobilisé', () => openAnomaly(V8_BOLT), V8_SET, [V8_BOLT]],
    // S5 : l'ensemble et son mousqueton immobilisés ; le contrôle conforme couvre les deux (H43).
    ['S5, dégaine immobilisée', () => openAnomaly(S5_SET), S5_SET, [S5_SET, S5_ROPE]],
  ] as const)('conforme : %s → autorisé, anomalie close', async (_label, pick, target, lifted) => {
    const anomaly = pick();
    const inspected = target;
    const recorded = await inspectFor(anomaly, inspected);
    const result = await decided(anomaly, {
      decision: 'return_to_service',
      inspectionId: recorded.inspection.id,
      reason: 'Contrôle conforme, défaut écarté.',
    });
    expect(result.anomaly).toMatchObject({ status: 'decided', decision: 'returned_to_service' });
    expect(result.anomaly.note).toBe('Contrôle conforme, défaut écarté.');
    expect(result.equipment.code).toBe(inspected);
    expect(result.equipment.verdict.usable).toBe(true);
    expect(equipment(inspected).safetyStatus).toBe('authorized');
    expect(equipment(inspected).nextInspectionDueOn).toBe(recorded.nextDueOn);
    for (const code of lifted) expect(equipment(code).safetyStatus).toBe('authorized');
    // RM-04 : chaque levée est nominative et motivée ; la fiche de l'équipement de l'anomalie
    // garde la remise en service, même sans levée (H43).
    const logged = [...new Set([...lifted, codeOf(anomaly)])].sort();
    const back = result.events.filter((e) => e.eventType === 'returned_to_service');
    expect(back.map((e) => byId(e.equipmentId)?.internalCode).sort()).toEqual(logged);
    for (const e of back) {
      expect(e.reason).toBe('Contrôle conforme, défaut écarté.');
      expect(e.actor?.displayName).toBe('A. Roux');
    }
  });

  it('audit du 12/12 : une anomalie mineure n’immobilise pas, la remise en service est refusée (RM-05)', async () => {
    // Q39 : une anomalie mineure, sans immobilisation ; même avec un contrôle conforme lié.
    const anomaly = minorAnomaly();
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: anomaly.id }))).json,
    );
    expect(detail.possibleDecisions).toEqual([
      'send_to_maintenance',
      'propose_disposal',
      'close_in_service',
    ]);
    const recorded = await inspectFor(anomaly, codeOf(anomaly));
    await refused(
      anomaly,
      { decision: 'return_to_service', inspectionId: recorded.inspection.id, reason: 'Essai' },
      422,
      'anomaly.not_immobilized',
    );
    expect(anomaly.status).toBe('open');
  });

  it.each([
    [
      'V8, mousqueton immobilisé',
      V8_BOLT,
      ['return_to_service', 'replace_component', 'send_to_maintenance'],
    ],
    [
      'S5, dégaine immobilisée',
      S5_SET,
      ['return_to_service', 'replace_component', 'send_to_maintenance', 'propose_disposal'],
    ],
  ] as const)('les suites possibles que l’API donne : %s', async (_label, code, expected) => {
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: openAnomaly(code).id }))).json,
    );
    expect(detail.possibleDecisions).toEqual(expected);
  });

  it('Q80 (proposition du 15/12) : BAU-00019 se clôt, reste en service ; le statut ne change pas', async () => {
    const anomaly = minorAnomaly();
    const eq = byId(anomaly.equipmentId);
    const before = eq?.safetyStatus;
    // Le motif est obligatoire (RM-04).
    expect((await decide(anomaly, { decision: 'close_in_service', reason: '' })).status).toBe(400);
    const done = await decided(anomaly, {
      decision: 'close_in_service',
      reason: 'Étiquette refaite, rien à signaler sur le baudrier.',
    });
    expect(done.anomaly).toMatchObject({
      status: 'decided',
      decision: 'closed_in_service',
      decidedBy: { displayName: 'A. Roux' },
      note: 'Étiquette refaite, rien à signaler sur le baudrier.',
    });
    expect(byId(anomaly.equipmentId)?.safetyStatus).toBe(before);
    expect(done.events.map((e) => e.eventType)).toEqual(['anomaly_closed']);
    expect(done.events[0]).toMatchObject({
      reason: 'Étiquette refaite, rien à signaler sur le baudrier.',
      actor: { displayName: 'A. Roux' },
    });
  });

  it.each([
    ['V8, mousqueton immobilisé', V8_BOLT, 422, 'anomaly.immobilized'],
    ['S5, dégaine immobilisée', S5_SET, 422, 'anomaly.immobilized'],
  ] as const)('Q80 : clore est refusé, %s (RM-05)', async (_label, code, status, expected) => {
    await refused(
      openAnomaly(code),
      { decision: 'close_in_service', reason: 'Essai' },
      status,
      expected,
    );
  });

  it('Q80 : clore demande une habilitation EPI', async () => {
    asUser('B. Morel');
    await refused(
      minorAnomaly(),
      { decision: 'close_in_service', reason: 'Essai' },
      403,
      'inspection.not_qualified',
    );
  });

  it('non conforme : l’anomalie reste ouverte, la remise est refusée', async () => {
    const anomaly = openAnomaly(V8_BOLT);
    const recorded = await inspectFor(anomaly, V8_SET, { 1: 'non_compliant' });
    expect(recorded.result).toBe('non_compliant');
    expect(anomaly.status).toBe('open');
    await refused(
      anomaly,
      { decision: 'return_to_service', inspectionId: recorded.inspection.id, reason: 'Essai' },
      422,
      'anomaly.inspection_non_compliant',
    );
  });

  it('un contrôle conforme suivi d’un non conforme : c’est le dernier qui compte', async () => {
    const anomaly = openAnomaly(V8_BOLT);
    const first = await inspectFor(anomaly, V8_SET);
    await inspectFor(anomaly, V8_SET, { 2: 'non_compliant' });
    await refused(
      anomaly,
      { decision: 'return_to_service', inspectionId: first.inspection.id, reason: 'Essai' },
      422,
      'anomaly.inspection_non_compliant',
    );
  });

  it.each([
    ['sans contrôle lié', () => '01938bbb-0000-7000-8000-999999999999'],
    [
      'avec le contrôle d’une autre anomalie',
      () => store.dataset.inspections.find((i) => i.anomalyId === undefined)?.id ?? '',
    ],
  ])('%s : refusée (RM-05)', async (_label, inspectionId) => {
    await refused(
      openAnomaly(V8_BOLT),
      { decision: 'return_to_service', inspectionId: inspectionId(), reason: 'Essai' },
      422,
      'anomaly.inspection_missing',
    );
  });

  it('[H20] sans lien avec l’anomalie, un immobilisé ne se contrôle pas', async () => {
    const res = await get(route(ROUTES.equipmentInspectionTemplate, { id: equipment(S5_SET).id }));
    expect(res.status).toBe(422);
    expect(ProblemSchema.parse(res.json).code).toBe('inspection.immobilized');
  });
});

// --- Remplacer un composant (RM-15) -----------------------------------------------------------

describe('Remplacer un composant : V8, MOU-00064 par un mousqueton libre', () => {
  it.each([
    ['rebuté', 'disposal'],
    ['réaffecté', 'reassigned'],
  ] as const)('le mousqueton retiré est %s', async (_label, removedOutcome) => {
    const anomaly = openAnomaly(V8_BOLT);
    const added = FREE();
    const set = equipment(V8_SET);
    const result = await decided(anomaly, {
      decision: 'replace_component',
      removedCode: V8_BOLT,
      addedCode: added,
      removedOutcome,
    });
    // RM-15 : l'ensemble garde son identité ; le remplacement est daté.
    expect(result.equipment.code).toBe(V8_SET);
    expect(result.anomaly).toMatchObject({ status: 'decided', decision: 'component_replaced' });
    expect(equipment(added).parentEquipmentId).toBe(set.id);
    expect(equipment(added).siteId).toBe(set.siteId);
    expect(equipment(V8_BOLT).parentEquipmentId).toBeUndefined();
    // RM-04 : le mousqueton retiré garde son immobilisation.
    expect(equipment(V8_BOLT).safetyStatus).toBe('immobilized');
    // Section 4 et H44 : l'ensemble attend un contrôle conforme après le remplacement.
    expect(set.safetyStatus).toBe('immobilized');
    expect(result.equipment.verdict.usable).toBe(false);
    const written = eventsOf(result.events);
    expect(written).toEqual(
      expect.arrayContaining([
        `${V8_SET}:component_replaced`,
        `${V8_BOLT}:component_detached`,
        `${added}:component_attached`,
        `${V8_SET}:end_of_life_recalculated`,
        `${V8_SET}:immobilized`,
      ]),
    );
    const disposal = store.dataset.disposals.find((d) => d.equipmentId === equipment(V8_BOLT).id);
    if (removedOutcome === 'disposal') {
      // RM-06 : le rebut du composant attend un administrateur.
      expect(disposal?.status).toBe('proposed');
      expect(written).toContain(`${V8_BOLT}:disposal_proposed`);
    } else {
      expect(disposal).toBeUndefined();
      expect(freeCarabiners()).not.toContain(V8_BOLT);
    }
  });

  it('la date limite de l’ensemble est recalculée et écrite au journal', async () => {
    const result = await decided(openAnomaly(V8_BOLT), {
      decision: 'replace_component',
      removedCode: V8_BOLT,
      addedCode: FREE(),
      removedOutcome: 'disposal',
    });
    const recalculated = result.events.find((e) => e.eventType === 'end_of_life_recalculated');
    expect(recalculated?.payload).toHaveProperty('from');
    expect(recalculated?.payload).toHaveProperty('to');
    expect(equipment(V8_SET).endOfLife).toEqual(recalculated?.payload['to']);
  });

  it('puis le contrôle après réparation remet la dégaine en service (section 4)', async () => {
    await decided(openAnomaly(V8_BOLT), {
      decision: 'replace_component',
      removedCode: V8_BOLT,
      addedCode: FREE(),
      removedOutcome: 'disposal',
    });
    const due = InspectionsDueSchema.parse((await get(ROUTES.inspectionsDue)).json);
    expect(due.items.find((i) => i.code === V8_SET)?.cause).toBe('after_repair');

    const set = equipment(V8_SET);
    const template = await get(route(ROUTES.equipmentInspectionTemplate, { id: set.id }));
    expect(template.status).toBe(200);
    const { id: templateId, items } = template.json as { id: string; items: { order: number }[] };
    const res = await post(ROUTES.inspections, {
      equipmentId: set.id,
      templateId,
      accessMode: 'search',
      answers: items.map((i) => ({ order: i.order, result: 'compliant' })),
      physicalCondition: 'good',
    });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(res.json);
    expect(recorded.kind).toBe('after_repair');
    expect(set.safetyStatus).toBe('authorized');
    expect(recorded.equipment.verdict.loanable).toBe(true);
    expect(recorded.events.map((e) => e.eventType)).toContain('returned_to_service');
  });

  it.each([
    [
      'le mousqueton retiré n’est pas dans cette dégaine',
      OTHER_BOLT,
      FREE,
      'anomaly.component_not_attached',
    ],
    [
      'le nouveau est rattaché à une autre dégaine',
      V8_BOLT,
      () => OTHER_BOLT,
      'anomaly.replacement_unsuitable',
    ],
    [
      'le nouveau n’est pas un mousqueton',
      V8_BOLT,
      () => OLD_SLING,
      'anomaly.replacement_unsuitable',
    ],
  ])('%s : refusé', async (_label, removedCode, addedCode, code) => {
    await refused(
      openAnomaly(V8_BOLT),
      {
        decision: 'replace_component',
        removedCode,
        addedCode: addedCode(),
        removedOutcome: 'reassigned',
      },
      422,
      code,
    );
  });

  it('un baudrier n’est pas un ensemble : refusé', async () => {
    await refused(
      minorAnomaly(),
      {
        decision: 'replace_component',
        removedCode: V8_BOLT,
        addedCode: FREE(),
        removedOutcome: 'reassigned',
      },
      422,
      'anomaly.not_a_set',
    );
  });
});

// --- Envoyer en maintenance (section 4) ------------------------------------------------------

describe('Envoyer en maintenance', () => {
  it.each([
    ['S5 : la dégaine immobilisée', () => openAnomaly(S5_SET), S5_SET],
    // RM-29 : un composant suit son ensemble ; c'est la dégaine qui part.
    ['V8 : le mousqueton, avec sa dégaine', () => openAnomaly(V8_BOLT), V8_SET],
  ] as const)('%s → en maintenance, pas prêtable', async (_label, pick, target) => {
    const anomaly = pick();
    const before = equipment(codeOf(anomaly)).safetyStatus;
    const result = await decided(anomaly, {
      decision: 'send_to_maintenance',
      reason: 'Envoyée au fabricant pour expertise.',
    });
    expect(result.anomaly).toMatchObject({ status: 'decided', decision: 'sent_to_maintenance' });
    expect(result.equipment.code).toBe(target);
    const set = equipment(target);
    expect(set.availability).toBe('in_maintenance');
    for (const c of store.dataset.equipment.filter((e) => e.parentEquipmentId === set.id)) {
      expect(c.availability).toBe('in_maintenance');
    }
    expect(result.equipment.verdict.loanable).toBe(false);
    // Le statut de sécurité ne bouge pas : immobilisé jusqu'au retour.
    expect(equipment(codeOf(anomaly)).safetyStatus).toBe(before);
    const sent = result.events.find((e) => e.eventType === 'sent_to_maintenance');
    expect(sent?.reason).toBe('Envoyée au fabricant pour expertise.');
    expect(byId(sent?.equipmentId ?? '')?.internalCode).toBe(target);
  });

  it('un équipement emprunté ne part pas en maintenance (section 4)', async () => {
    const anomaly = openAnomaly(S5_SET);
    equipment(S5_SET).availability = 'on_loan';
    await refused(
      anomaly,
      { decision: 'send_to_maintenance', reason: 'Essai' },
      409,
      'anomaly.not_available',
    );
  });
});

// --- Retour de maintenance (section 4, H46) ---------------------------------------------------

describe('Retour de maintenance (section 4, H46)', () => {
  const back = (code: string, key?: string | null) =>
    post(route(ROUTES.equipmentMaintenanceReturn, { id: equipment(code).id }), {}, key);

  it.each([
    // départ, ce qui revient, statut au retour, anomalie rouverte, raison dans la trace
    ['S5 : la dégaine immobilisée', () => openAnomaly(S5_SET), S5_SET, 'immobilized', true],
    [
      'V8 : la dégaine dont le mousqueton est immobilisé',
      () => openAnomaly(V8_BOLT),
      V8_SET,
      'to_inspect',
      true,
    ],
    [
      'BAU-00019 : un baudrier autorisé, EPI',
      () => minorAnomaly(),
      'BAU-00019',
      'to_inspect',
      false,
    ],
  ] as const)('%s → disponible, %s', async (_label, pick, target, status, reopened) => {
    const anomaly = pick();
    await decided(anomaly, { decision: 'send_to_maintenance', reason: 'Réparation.' });
    const { status: code, json } = await back(target);
    expect(code, JSON.stringify(json)).toBe(200);
    const result = MaintenanceReturnedSchema.parse(json);
    const set = equipment(target);
    // RM-29 : l'ensemble revient avec ses composants.
    for (const row of [
      set,
      ...store.dataset.equipment.filter((e) => e.parentEquipmentId === set.id),
    ]) {
      expect(row.availability).toBe('available');
    }
    // RM-04 : rien ne se lève.
    expect(set.safetyStatus).toBe(status);
    expect(result.equipment.verdict.loanable).toBe(false);
    expect(eventsOf(result.events)).toEqual([`${target}:back_from_maintenance`]);
    // L'anomalie rouverte revient dans la file de P8, pour la remise en service (RM-05).
    expect(result.reopenedAnomalyId).toBe(reopened ? anomaly.id : undefined);
    expect(anomaly.status).toBe(reopened ? 'open' : 'decided');
    const { items } = AnomaliesSchema.parse((await get(ROUTES.anomalies)).json);
    expect(items.some((a) => a.id === anomaly.id)).toBe(reopened);
  });

  it('un EPI autorisé passe « à contrôler » : la trace dit pourquoi', async () => {
    await decided(minorAnomaly(), { decision: 'send_to_maintenance', reason: 'Réparation.' });
    const result = MaintenanceReturnedSchema.parse((await back('BAU-00019')).json);
    expect(result.equipment.verdict.title).toBe('to_inspect');
    expect(verdictTrace(result.equipment).map((l) => l.text)).toContainEqual(
      expect.stringMatching(/revenu de maintenance.*Contrôle requis pour un EPI \(section 4\)/),
    );
  });

  it('RAQ-00214 : une raquette, pas un EPI, revient disponible et autorisée', async () => {
    const result = MaintenanceReturnedSchema.parse((await back('RAQ-00214')).json);
    expect(result.equipment).toMatchObject({
      availability: 'available',
      safetyStatus: { status: 'authorized' },
    });
    expect(result.equipment.verdict.loanable).toBe(true);
    expect(result.reopenedAnomalyId).toBeUndefined();
  });

  it('immobilisée, la dégaine se remet en service par P8 : contrôle conforme, puis décision', async () => {
    const anomaly = openAnomaly(S5_SET);
    await decided(anomaly, { decision: 'send_to_maintenance', reason: 'Doigt remplacé.' });
    await back(S5_SET);
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: anomaly.id }))).json,
    );
    expect(detail.status).toBe('open');
    expect(detail.equipment.availability).toBe('available');
    // Sans contrôle lié, la remise en service est refusée (RM-05).
    await refused(
      anomaly,
      { decision: 'return_to_service', inspectionId: anomaly.id, reason: 'Réparée.' },
      422,
      'anomaly.inspection_missing',
    );
  });

  it.each([
    ['pas en maintenance', 'BAU-00019', 'Gestionnaire', 409, 'equipment.not_in_maintenance'],
    ['un lecteur', 'RAQ-00214', 'J. Durand', 403, 'auth.forbidden'],
  ])('refus : %s', async (_label, code, user, status, problem) => {
    if (user !== 'Gestionnaire') asUser(user);
    const before = equipment(code).version;
    const { status: got, json } = await back(code);
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(problem);
    expect(equipment(code).version).toBe(before);
  });

  it('envoi répété : la même clé rend la même réponse, sans écrire deux fois', async () => {
    const key = newKey();
    const first = await back('RAQ-00214', key);
    const events = store.dataset.events.length;
    const again = await back('RAQ-00214', key);
    expect(again).toEqual(first);
    expect(store.dataset.events.length).toBe(events);
  });
});

// --- Proposer le rebut, puis l'administrateur (RM-06) ----------------------------------------

describe('Proposer le rebut', () => {
  it('le rebut proposé attend un administrateur ; la fiche reste consultable', async () => {
    const anomaly = minorAnomaly();
    const eq = equipment(codeOf(anomaly));
    const before = eq.safetyStatus;
    const result = await decided(anomaly, { decision: 'propose_disposal', reason: 'Usé.' });
    expect(result.anomaly).toMatchObject({ status: 'decided', decision: 'disposal_proposed' });
    expect(result.anomaly.disposal?.status).toBe('proposed');
    expect(eq.safetyStatus).toBe(before);
    expect(eventsOf(result.events)).toEqual([`${eq.internalCode}:disposal_proposed`]);
    const { items } = DisposalsSchema.parse((await get(ROUTES.disposals)).json);
    expect(items.map((d) => d.code)).toEqual(expect.arrayContaining([S12, eq.internalCode]));
    expect((await get(route(ROUTES.equipment, { id: eq.id }))).status).toBe(200);
  });

  it('un composant rattaché ne se rebute pas seul : on le remplace (H47)', async () => {
    await refused(
      openAnomaly(V8_BOLT),
      { decision: 'propose_disposal', reason: 'Choc.' },
      422,
      'anomaly.attached_component',
    );
  });
});

describe('Valider, refuser ou annuler un rebut : l’administrateur (RM-06)', () => {
  const s12Disposal = () => {
    const d = store.dataset.disposals.find((x) => x.equipmentId === equipment(S12).id);
    if (!d) throw new Error('S12 sans rebut');
    return d;
  };
  const approval = (body: unknown, key?: string) =>
    post(route(ROUTES.disposalApproval, { id: s12Disposal().id }), body, key);
  const cancellation = (body: unknown) =>
    post(route(ROUTES.disposalCancellation, { id: s12Disposal().id }), body);

  beforeEach(() => {
    asUser('A. Leroy');
  });

  it('GET /v1/disposals/{id} : la proposition, son anomalie et le verdict', async () => {
    const res = await get(route(ROUTES.disposal, { id: s12Disposal().id }));
    const detail = DisposalDetailSchema.parse(res.json);
    expect(detail).toMatchObject({
      code: S12,
      status: 'proposed',
      reason: 'Coque fêlée : casque non réparable',
    });
    expect(detail.proposedBy.displayName).toBe('C. Martin');
    expect(detail.anomaly?.severity).toBe('critical');
    expect(detail.equipment.verdict.title).toBe('immobilized');
  });

  it('validé : rebuté, définitif ; la fiche reste consultable', async () => {
    const res = await approval({ decision: 'approve' });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const result = DisposalDecidedSchema.parse(res.json);
    expect(result.disposal).toMatchObject({ status: 'approved' });
    expect(result.disposal.approvedBy?.displayName).toBe('A. Leroy');
    expect(equipment(S12).safetyStatus).toBe('disposed');
    expect(result.equipment.verdict.title).toBe('disposed');
    expect(eventsOf(result.events)).toEqual([`${S12}:disposal_approved`]);
    expect((await get(route(ROUTES.equipment, { id: equipment(S12).id }))).status).toBe(200);
  });

  it('refusé, avec un motif : l’anomalie est rouverte, le casque reste immobilisé', async () => {
    const res = await approval({ decision: 'refuse', reason: 'Coque à changer : réparable.' });
    expect(res.status).toBe(200);
    const result = DisposalDecidedSchema.parse(res.json);
    expect(result.disposal).toMatchObject({
      status: 'refused',
      refusalReason: 'Coque à changer : réparable.',
    });
    expect(equipment(S12).safetyStatus).toBe('immobilized');
    expect(openAnomaly(S12).decision).toBeUndefined();
    const [event] = result.events;
    expect(event?.eventType).toBe('disposal_cancelled');
    expect(event?.payload).toMatchObject({ outcome: 'refused' });
    expect(event?.reason).toBe('Coque à changer : réparable.');
  });

  it('annulé après validation, avec un motif : le statut d’avant revient (section 4)', async () => {
    await approval({ decision: 'approve' });
    const res = await cancellation({ reason: 'Rebuté par erreur : mauvais casque.' });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const result = DisposalDecidedSchema.parse(res.json);
    expect(result.disposal).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'Rebuté par erreur : mauvais casque.',
    });
    expect(equipment(S12).safetyStatus).toBe('immobilized');
    expect(result.events.map((e) => e.eventType)).toEqual(['disposal_cancelled']);
  });

  it.each([
    [
      'refusé',
      () => approval({ decision: 'refuse', reason: 'Coque à changer : réparable.' }),
      'refused',
      'Coque à changer : réparable.',
      'rebut refusé',
    ],
    [
      'annulé',
      async () => {
        await approval({ decision: 'approve' });
        return cancellation({ reason: 'Rebuté par erreur : mauvais casque.' });
      },
      'cancelled',
      'Rebuté par erreur : mauvais casque.',
      'rebut annulé',
    ],
  ])(
    'H47 : %s, l’événement porte la nature, l’auteur et le motif, et la fiche l’affiche',
    async (_label, act, outcome, reason, phrase) => {
      const result = DisposalDecidedSchema.parse((await act()).json);
      expect(result.events[0]).toMatchObject({
        eventType: 'disposal_cancelled',
        payload: { outcome },
        actor: { displayName: 'A. Leroy' },
        reason,
      });
      // La trace du verdict, sur la fiche : la nature, l'auteur et le motif.
      expect(
        result.equipment.trace.find((t) => t.eventType === 'disposal_cancelled'),
      ).toMatchObject({ outcome, note: reason, actor: { displayName: 'A. Leroy' } });
      const lines = verdictTrace(result.equipment).map((l) =>
        `${l.who ?? ''} · ${l.text}`.replaceAll(' ', ' ').replaceAll(' ', ' '),
      );
      expect(
        lines.some((l) => l.startsWith(`A. Leroy · ${phrase} le `) && l.endsWith(` : ${reason}`)),
      ).toBe(true);
      // Le rebut proposé n'est plus montré : c'est son issue qui compte.
      expect(result.equipment.trace.map((t) => t.eventType)).not.toContain('disposal_proposed');
    },
  );

  it.each([
    [
      'annuler un rebut seulement proposé',
      () => cancellation({ reason: 'Essai' }),
      'disposal.not_approved',
    ],
    [
      'valider deux fois',
      async () => {
        await approval({ decision: 'approve' });
        return approval({ decision: 'approve' });
      },
      'disposal.not_proposed',
    ],
    [
      'refuser un rebut validé',
      async () => {
        await approval({ decision: 'approve' });
        return approval({ decision: 'refuse', reason: 'Essai' });
      },
      'disposal.not_proposed',
    ],
  ])('%s : refusé (RM-06)', async (_label, run, code) => {
    const res = await run();
    expect(res.status).toBe(409);
    expect(ProblemSchema.parse(res.json).code).toBe(code);
  });
});

// --- Droits (phase B, section 7) --------------------------------------------------------------

describe('Droits : chaque décision demande sa permission', () => {
  const bodies = () => ({
    return_to_service: {
      decision: 'return_to_service',
      inspectionId: '01938bbb-0000-7000-8000-999999999999',
      reason: 'Essai',
    },
    replace_component: {
      decision: 'replace_component',
      removedCode: V8_BOLT,
      addedCode: FREE(),
      removedOutcome: 'reassigned',
    },
    send_to_maintenance: { decision: 'send_to_maintenance', reason: 'Essai' },
    propose_disposal: { decision: 'propose_disposal', reason: 'Essai' },
  });

  it.each([
    ['J. Durand', 'lecteur', 'return_to_service', 'auth.forbidden'],
    ['J. Durand', 'lecteur', 'replace_component', 'auth.forbidden'],
    ['J. Durand', 'lecteur', 'send_to_maintenance', 'auth.forbidden'],
    ['J. Durand', 'lecteur', 'propose_disposal', 'auth.forbidden'],
    // S15 : éditeur sans habilitation EPI ; le refus dit ce qui manque (D-11).
    ['B. Morel', 'éditeur non habilité', 'return_to_service', 'inspection.not_qualified'],
    ['B. Morel', 'éditeur non habilité', 'replace_component', 'inspection.not_qualified'],
    ['B. Morel', 'éditeur non habilité', 'send_to_maintenance', 'inspection.not_qualified'],
    ['A. Leroy', 'administrateur non habilité', 'replace_component', 'inspection.not_qualified'],
  ] as const)('%s (%s) : %s refusé, 403', async (name, _role, decision, code) => {
    asUser(name);
    const anomaly = decision === 'propose_disposal' ? minorAnomaly() : openAnomaly(V8_BOLT);
    await refused(anomaly, bodies()[decision], 403, code);
  });

  it('B. Morel, éditeur non habilité, peut proposer un rebut (disposal.propose)', async () => {
    asUser('B. Morel');
    await decided(minorAnomaly(), { decision: 'propose_disposal', reason: 'Usé.' });
  });

  // Validé le 07/12 : le responsable du matériel voit la file des rebuts, sans valider (RM-06).
  it.each([['A. Roux'], ['C. Martin'], ['M. Garnier'], ['J. Durand'], ['B. Morel']])(
    '%s ne valide pas un rebut (disposal.approve)',
    async (name) => {
      asUser(name);
      const d = store.dataset.disposals.find((x) => x.status === 'proposed');
      const res = await post(route(ROUTES.disposalApproval, { id: d?.id ?? '' }), {
        decision: 'approve',
      });
      expect(res.status).toBe(403);
      expect(d?.status).toBe('proposed');
    },
  );
});

// --- Idempotence -------------------------------------------------------------------------------

describe('Clé d’idempotence : un envoi répété ne décide qu’une fois', () => {
  it('la même clé rend la même réponse, sans rien écrire de plus', async () => {
    const anomaly = openAnomaly(S5_SET);
    const body = { decision: 'send_to_maintenance', reason: 'Expertise.' };
    const key = newKey();
    const first = await decide(anomaly, body, key);
    const written = counts();
    const again = await decide(anomaly, body, key);
    expect(again).toEqual(first);
    expect(counts()).toEqual(written);
  });

  it('une autre clé sur une anomalie déjà décidée : refusée', async () => {
    const anomaly = openAnomaly(S5_SET);
    const body = { decision: 'send_to_maintenance', reason: 'Expertise.' };
    await decided(anomaly, body);
    await refused(anomaly, body, 409, 'anomaly.not_open');
  });

  it('la même clé pour une autre décision : refusée', async () => {
    const anomaly = openAnomaly(S5_SET);
    const key = newKey();
    await decide(anomaly, { decision: 'send_to_maintenance', reason: 'Expertise.' }, key);
    const res = await decide(anomaly, { decision: 'propose_disposal', reason: 'Usé.' }, key);
    expect(res.status).toBe(422);
  });

  it('sans clé : refusée', async () => {
    const res = await decide(
      openAnomaly(S5_SET),
      { decision: 'propose_disposal', reason: 'Usé.' },
      null,
    );
    expect(res.status).toBe(400);
  });

  it('valider deux fois avec la même clé : une seule validation', async () => {
    asUser('A. Leroy');
    const d = store.dataset.disposals.find((x) => x.status === 'proposed');
    const key = newKey();
    const path = route(ROUTES.disposalApproval, { id: d?.id ?? '' });
    const first = await post(path, { decision: 'approve' }, key);
    const events = store.dataset.events.length;
    const again = await post(path, { decision: 'approve' }, key);
    expect(again).toEqual(first);
    expect(store.dataset.events).toHaveLength(events);
  });
});

// --- L'état physique de la décision ([VALIDÉ le 07/12]) ------------------------------------

describe('[VALIDÉ le 07/12] l’état physique, champ obligatoire de la décision (H148)', () => {
  const nbsp = (s: string | undefined) => s?.replaceAll(' ', ' ');

  it('sans état physique : la décision est refusée (400), rien ne change', async () => {
    const anomaly = openAnomaly(S5_SET);
    const before = counts();
    const { status } = await post(route(ROUTES.anomalyDecision, { id: anomaly.id }), {
      decision: 'send_to_maintenance',
      reason: 'Expertise.',
    });
    expect(status).toBe(400);
    expect(counts()).toEqual(before);
    expect(anomaly.status).toBe('open');
  });

  it.each([
    // cas, anomalie, état choisi (undefined : l'état actuel, confirmé), début de la phrase
    ['confirmé', () => openAnomaly(S5_SET), undefined, /^État physique confirmé : [^→]+\.$/],
    ['corrigé', () => openAnomaly(S5_SET), 'worn', /^État physique corrigé : .+ → Usé\.$/],
    // RM-29 : l'événement porte sur la dégaine ; la phrase nomme le mousqueton de l'anomalie.
    [
      'corrigé, sur un composant',
      () => openAnomaly(V8_BOLT),
      'unusable',
      /^MOU-00064 : état physique corrigé : .+ → Hors d'usage\.$/,
    ],
  ] as const)(
    '%s : l’état devient celui de l’équipement de l’anomalie',
    async (_l, pick, chosen, sentence) => {
      const anomaly = pick();
      const eq = byId(anomaly.equipmentId);
      const condition = chosen ?? eq?.physicalCondition;
      const result = await decided(anomaly, {
        decision: 'send_to_maintenance',
        reason: 'Expertise.',
        physicalCondition: condition,
      });
      expect(byId(anomaly.equipmentId)?.physicalCondition).toBe(condition);
      expect(result.anomaly.decidedCondition).toBe(condition);
      const first = result.events[0];
      expect(nbsp(first?.summary)).toMatch(sentence);
    },
  );

  it('l’état proposé : l’état déclaré au signalement, sinon l’état actuel', async () => {
    const anomaly = openAnomaly(S5_SET);
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: anomaly.id }))).json,
    );
    // Une anomalie du jeu fictif n'a pas de nature : l'état actuel est proposé.
    expect(detail.nature).toBeUndefined();
    expect(detail.decisionCondition).toBe(byId(anomaly.equipmentId)?.physicalCondition);
  });
});
