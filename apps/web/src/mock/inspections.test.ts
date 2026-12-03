/**
 * P7 · Contrôler un équipement : la liste de points (Q22), le résultat avant l'enregistrement
 * (Q40), le contrôle enregistré par l'API simulée (RM-04, RM-05, RM-10, RM-30, section 4),
 * l'anomalie d'un contrôle non conforme (Q39), l'habilitation (D-11) et la clé d'idempotence.
 * Tests par tables de cas.
 */
import {
  IDEMPOTENCY_KEY_HEADER,
  InspectionAnswersProblemSchema,
  InspectionPreviewSchema,
  InspectionRecordedSchema,
  InspectionTemplateSchema,
  InspectionsDueSchema,
  ProblemSchema,
  ROUTES,
  route,
  type InspectionAnswer,
} from '@app/contracts';
import { isoDate, type AnomalySeverity, type EventType, type SafetyStatus } from '@app/domain';
import type { InspectionTemplateRow } from '@app/fixtures';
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

function equipment(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
function templateOf(code: string): InspectionTemplateRow {
  const eq = equipment(code);
  const model = store.dataset.models.find((m) => m.id === eq.modelId);
  const type = store.dataset.types.find((t) => t.id === model?.typeId);
  const template = store.dataset.inspectionTemplates.find(
    (t) => t.id === type?.inspectionTemplateId,
  );
  if (!template) throw new Error(`${code} sans modèle de contrôle`);
  return template;
}
function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

/** S1 : baudrier d'Aplemont dont le contrôle annuel est échu. */
const S1 = 'BAU-00011';
/** V2 : baudrier autorisé, échéance à venir. */
const V2 = 'BAU-00001';
/** Un baudrier rebuté il y a six mois. */
const DISPOSED = 'BAU-00005';
/** S13 : casque neuf, à contrôler avant mise en service ; sa liste de points est vide (Q22). */
const NEW_HELMET = 'CAS-00232';
/** S6 : raquettes, sans modèle de contrôle (H6). */
const SNOWSHOES = 'RAQ-00213';
/** S5 : mousqueton de la dégaine DEG-00059. */
const S5_BOLT = 'MOU-00061';
const S5_SET = 'DEG-00059';
/** V8 : dégaine dont un mousqueton est immobilisé. */
const V8_SET = 'DEG-00063';
const V8_BOLT = 'MOU-00064';

/** Les cinq points du baudrier, dans l'ordre : conforme partout, sauf ce que le cas change. */
function answers(over: Readonly<Record<number, InspectionAnswer['result']>> = {}) {
  return [1, 2, 3, 4, 5].map((order): InspectionAnswer => ({
    order,
    result: over[order] ?? 'compliant',
  }));
}

function inspection(
  code: string,
  over: {
    answers?: InspectionAnswer[];
    severity?: AnomalySeverity;
    notes?: string;
    templateId?: string;
  } = {},
) {
  return {
    equipmentId: equipment(code).id,
    templateId: over.templateId ?? templateOf(code).id,
    accessMode: 'scan',
    answers: over.answers ?? answers(),
    physicalCondition: 'good',
    ...(over.severity ? { severity: over.severity } : {}),
    ...(over.notes ? { notes: over.notes } : {}),
  };
}

let keyCounter = 0;
const newKey = () => `01938aaa-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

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

/** Ce que le contrôle écrit : un refus ne doit rien laisser. */
function counts() {
  const d = store.dataset;
  return {
    inspections: d.inspections.length,
    anomalies: d.anomalies.length,
    events: d.events.length,
    statuses: d.equipment.map((e) => e.safetyStatus).join(),
  };
}

/** Points de test pour la dégaine : la vraie liste reste vide (Q22), seul ce test en donne. */
function giveQuickdrawTestChecklist() {
  const template = templateOf(V8_SET) as { items: InspectionTemplateRow['items'] };
  template.items = [
    { order: 1, label: 'Point de test A' },
    { order: 2, label: 'Point de test B' },
  ];
}

// --- Liste de points ---------------------------------------------------------------------------

describe('La liste de points d’un équipement : GET /v1/equipment/{id}/inspection-template', () => {
  it('un baudrier : les cinq points des maquettes, en grille d’exemple (Q22)', async () => {
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(S1).id }),
    );
    expect(status).toBe(200);
    const template = InspectionTemplateSchema.parse(json);
    expect(template.items.map((i) => i.label)).toEqual([
      'Sangles',
      'Coutures',
      'Boucles et réglages',
      'Pontet',
      'Marquage lisible',
    ]);
    expect(template.sourceLabel).toBe("Grille d'exemple, avant la grille FFME (Q22)");
    expect(template.periodMonths).toBe(12);
  });

  it.each([
    // Q22 : aucun critère n'est inventé quand la grille manque.
    [NEW_HELMET, 'inspection.no_checklist', /Casque.*(Q22).*aucun critère/],
    [SNOWSHOES, 'inspection.no_template', /Raquettes.*modèle de contrôle/],
    [S5_BOLT, 'inspection.component', /DEG-00059/],
    [DISPOSED, 'inspection.disposed', /rebuté/],
  ])('%s : refus %s, avec un message clair', async (code, problemCode, message) => {
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(code).id }),
    );
    expect(status).toBe(422);
    const problem = ProblemSchema.parse(json);
    expect(problem.code).toBe(problemCode);
    expect(problem.detail).toMatch(message);
  });

  it('Q22 : un type sans liste de points n’en reçoit aucune', async () => {
    await get(route(ROUTES.equipmentInspectionTemplate, { id: equipment(NEW_HELMET).id }));
    expect(templateOf(NEW_HELMET).items).toEqual([]);
  });
});

// --- Habilitation ------------------------------------------------------------------------------

describe('D-11 : seule une personne habilitée EPI contrôle (isQualifiedOn)', () => {
  it.each([
    // profil, statut, code du refus
    ['A. Roux', 201, undefined],
    ['C. Martin', 201, undefined],
    ['L. Petit', 201, undefined],
    // S15 : éditeur sans habilitation.
    ['B. Morel', 403, 'inspection.not_qualified'],
    // L'administrateur n'est pas habilité dans le jeu fictif.
    ['A. Leroy', 403, 'inspection.not_qualified'],
    // Un lecteur n'a pas la permission, habilitation ou non.
    ['J. Durand', 403, 'auth.forbidden'],
  ] as const)('%s : %i %s', async (who, expected, problemCode) => {
    asUser(who);
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, inspection(S1));
    expect(status).toBe(expected);
    if (problemCode) {
      expect(ProblemSchema.parse(json).code).toBe(problemCode);
      expect(counts()).toEqual(before);
    } else {
      expect(InspectionRecordedSchema.parse(json).inspection.inspector.displayName).toBe(who);
    }
  });

  it.each([ROUTES.inspectionPreview])(
    'la lecture du résultat est refusée aussi sans habilitation : %s',
    async (path) => {
      asUser('B. Morel');
      const { status, json } = await post(path, inspection(S1), null);
      expect(status).toBe(403);
      expect(ProblemSchema.parse(json).code).toBe('inspection.not_qualified');
    },
  );

  it('la liste de points est refusée sans habilitation', async () => {
    asUser('B. Morel');
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(S1).id }),
    );
    expect(status).toBe(403);
    expect(ProblemSchema.parse(json).code).toBe('inspection.not_qualified');
  });
});

// --- Résultat avant l'enregistrement -------------------------------------------------------------

describe('Résultat avant l’enregistrement : POST /v1/inspections/preview (Q40, RM-30)', () => {
  it.each([
    {
      name: 'conforme partout : Autorisé, prochaine échéance dans 12 mois',
      answers: answers(),
      result: 'compliant',
      after: 'authorized',
      nextDueOn: '2027-12-02',
      watch: [],
      nonCompliant: [],
    },
    {
      name: 'Q40 : un point « à surveiller » laisse le contrôle conforme',
      answers: answers({ 2: 'watch' }),
      result: 'compliant',
      after: 'authorized',
      nextDueOn: '2027-12-02',
      watch: ['Coutures'],
      nonCompliant: [],
    },
    {
      name: 'un point non conforme : Immobilisé, pas de prochaine échéance',
      answers: answers({ 1: 'non_compliant', 2: 'watch' }),
      result: 'non_compliant',
      after: 'immobilized',
      nextDueOn: undefined,
      watch: ['Coutures'],
      nonCompliant: ['Sangles'],
    },
  ] as const)('$name', async (c) => {
    const before = counts();
    const { status, json } = await post(
      ROUTES.inspectionPreview,
      { equipmentId: equipment(S1).id, templateId: templateOf(S1).id, answers: c.answers },
      null,
    );
    expect(status).toBe(200);
    const preview = InspectionPreviewSchema.parse(json);
    expect(preview.result).toBe(c.result);
    expect(preview.safetyStatusBefore).toBe('authorized');
    expect(preview.safetyStatusAfter).toBe(c.after);
    expect(preview.nextDueOn).toBe(c.nextDueOn);
    expect(preview.kind).toBe('periodic');
    expect(preview.watch.map((p) => p.label)).toEqual(c.watch);
    expect(preview.nonCompliant.map((p) => p.label)).toEqual(c.nonCompliant);
    expect(counts()).toEqual(before);
  });

  it('tous les points sont obligatoires : les points sans réponse sont nommés', async () => {
    const { status, json } = await post(
      ROUTES.inspectionPreview,
      {
        equipmentId: equipment(S1).id,
        templateId: templateOf(S1).id,
        answers: answers().slice(0, 3),
      },
      null,
    );
    expect(status).toBe(422);
    const problem = InspectionAnswersProblemSchema.parse(json);
    expect(problem.code).toBe('inspection.answers_incomplete');
    expect(problem.missing.map((m) => m.label)).toEqual(['Pontet', 'Marquage lisible']);
  });

  it('S13 : un casque neuf passe son contrôle de mise en service… s’il a une liste (Q22)', async () => {
    const { status, json } = await post(
      ROUTES.inspectionPreview,
      {
        equipmentId: equipment(NEW_HELMET).id,
        templateId: templateOf(NEW_HELMET).id,
        answers: answers(),
      },
      null,
    );
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('inspection.no_checklist');
  });
});

// --- Enregistrement ------------------------------------------------------------------------------

interface RecordCase {
  readonly name: string;
  readonly code: string;
  readonly answers: InspectionAnswer[];
  readonly severity?: AnomalySeverity;
  readonly notes?: string;
  readonly result: 'compliant' | 'non_compliant';
  readonly before: SafetyStatus;
  readonly after: SafetyStatus;
  readonly nextDueOn?: string;
  readonly kind: 'periodic' | 'commissioning';
  /** Les événements écrits, dans l'ordre. */
  readonly events: readonly EventType[];
  readonly anomaly?: { severity: AnomalySeverity; description: string };
  readonly verdict: string;
}

const RECORD_CASES: readonly RecordCase[] = [
  {
    name: 'S1 conforme : Autorisé, échéance dans 12 mois, de nouveau utilisable',
    code: S1,
    answers: answers(),
    result: 'compliant',
    before: 'authorized',
    after: 'authorized',
    nextDueOn: '2027-12-02',
    kind: 'periodic',
    events: ['inspected'],
    verdict: 'loanable',
  },
  {
    name: 'Q40 : « à surveiller » seulement, conforme, le point est noté dans l’historique',
    code: S1,
    answers: answers({ 2: 'watch' }),
    notes: 'Coutures à revoir au prochain contrôle.',
    result: 'compliant',
    before: 'authorized',
    after: 'authorized',
    nextDueOn: '2027-12-02',
    kind: 'periodic',
    events: ['inspected'],
    verdict: 'loanable',
  },
  {
    name: 'V2 : contrôle avant l’échéance, la nouvelle échéance part d’aujourd’hui (RM-30)',
    code: V2,
    answers: answers(),
    result: 'compliant',
    before: 'authorized',
    after: 'authorized',
    nextDueOn: '2027-12-02',
    kind: 'periodic',
    events: ['inspected'],
    verdict: 'end_of_life_near',
  },
  {
    name: 'non conforme, gravité majeure : Immobilisé, une anomalie est ouverte (Q39)',
    code: S1,
    answers: answers({ 1: 'non_compliant' }),
    severity: 'major',
    notes: 'Sangle de cuisse entaillée sur 1 cm.',
    result: 'non_compliant',
    before: 'authorized',
    after: 'immobilized',
    kind: 'periodic',
    events: ['inspected', 'anomaly_reported', 'immobilized'],
    anomaly: {
      severity: 'major',
      description: 'Contrôle non conforme : Sangles. Sangle de cuisse entaillée sur 1 cm.',
    },
    verdict: 'immobilized',
  },
  {
    name: 'non conforme, gravité critique, sans observation : l’anomalie nomme les points',
    code: S1,
    answers: [
      { order: 1, result: 'non_compliant', comment: 'Entaille de 1 cm' },
      { order: 2, result: 'compliant' },
      { order: 3, result: 'compliant' },
      { order: 4, result: 'non_compliant' },
      { order: 5, result: 'watch' },
    ],
    severity: 'critical',
    result: 'non_compliant',
    before: 'authorized',
    after: 'immobilized',
    kind: 'periodic',
    events: ['inspected', 'anomaly_reported', 'immobilized'],
    anomaly: {
      severity: 'critical',
      description: 'Contrôle non conforme : Sangles (Entaille de 1 cm), Pontet.',
    },
    verdict: 'immobilized',
  },
];

describe('Contrôle : POST /v1/inspections (P7)', () => {
  it.each(RECORD_CASES)('$name', async (c) => {
    const eq = equipment(c.code);
    const before = counts();
    const { status, json } = await post(
      ROUTES.inspections,
      inspection(c.code, {
        answers: c.answers,
        ...(c.severity ? { severity: c.severity } : {}),
        ...(c.notes ? { notes: c.notes } : {}),
      }),
    );
    expect(status).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);

    // Le résultat et le statut viennent de l'API (Q40, section 4, RM-30).
    expect(recorded.result).toBe(c.result);
    expect(recorded.kind).toBe(c.kind);
    expect(recorded.safetyStatusBefore).toBe(c.before);
    expect(recorded.safetyStatusAfter).toBe(c.after);
    expect(recorded.nextDueOn).toBe(c.nextDueOn);
    expect(recorded.inspection.inspectedOn).toBe(today);
    expect(recorded.inspection.physicalCondition).toBe('good');
    expect(recorded.inspection.points).toHaveLength(5);
    expect(recorded.events.map((e) => e.eventType)).toEqual(c.events);
    // Le verdict de la fiche est celui d'evaluateVerdict, après le contrôle.
    expect(recorded.equipment.safetyStatus).toBe(c.after);
    expect(recorded.equipment.verdict.title).toBe(c.verdict);

    // L'état courant et le journal.
    expect(eq.safetyStatus).toBe(c.after);
    expect(eq.physicalCondition).toBe('good');
    if (c.nextDueOn) expect(eq.nextInspectionDueOn).toBe(c.nextDueOn);
    const after = counts();
    expect(after.inspections).toBe(before.inspections + 1);
    expect(after.events).toBe(before.events + c.events.length);
    const inspected = recorded.events[0];
    expect(inspected?.inspectionId).toBe(recorded.inspection.id);
    expect(inspected?.accessMode).toBe('scan');

    if (c.anomaly) {
      expect(recorded.anomaly).toMatchObject({ ...c.anomaly, immobilizing: true });
      expect(after.anomalies).toBe(before.anomalies + 1);
      const row = store.dataset.anomalies.at(-1);
      expect(row).toMatchObject({ equipmentId: eq.id, status: 'open', immobilizing: true });
      expect(recorded.equipment.openAnomalies.map((a) => a.id)).toContain(recorded.anomaly?.id);
    } else {
      expect(recorded.anomaly).toBeUndefined();
      expect(after.anomalies).toBe(before.anomalies);
    }
  });

  it('Q40 : le point « à surveiller » et son commentaire sont notés dans l’historique', async () => {
    const { json } = await post(
      ROUTES.inspections,
      inspection(S1, {
        answers: [
          { order: 1, result: 'compliant' },
          { order: 2, result: 'watch', comment: 'Fil un peu pelucheux, à revoir.' },
          ...answers().slice(2),
        ],
      }),
    );
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.watch).toEqual([
      { order: 2, label: 'Coutures', result: 'watch', comment: 'Fil un peu pelucheux, à revoir.' },
    ]);
    expect(recorded.events[0]?.payload).toMatchObject({
      result: 'compliant',
      kind: 'periodic',
      nextDueOn: '2027-12-02',
      watch: [{ label: 'Coutures', comment: 'Fil un peu pelucheux, à revoir.' }],
    });
  });

  it('RM-26 : un équipement jamais contrôlé passe son contrôle de mise en service', async () => {
    // BAU-00011 sans échéance, comme un baudrier neuf « à contrôler ».
    const eq = equipment(S1);
    eq.safetyStatus = 'to_inspect';
    delete eq.nextInspectionDueOn;
    const { json } = await post(ROUTES.inspections, inspection(S1));
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.kind).toBe('commissioning');
    expect(recorded.safetyStatusBefore).toBe('to_inspect');
    expect(recorded.safetyStatusAfter).toBe('authorized');
    expect(recorded.nextDueOn).toBe('2027-12-02');
  });

  it.each([
    [NEW_HELMET, 422, 'inspection.no_checklist'],
    [SNOWSHOES, 422, 'inspection.no_template'],
    [S5_BOLT, 422, 'inspection.component'],
    [DISPOSED, 422, 'inspection.disposed'],
  ])('%s : refusé (%i %s), sans rien écrire', async (code, expected, problemCode) => {
    const eq = equipment(code);
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1),
      equipmentId: eq.id,
    });
    expect(status).toBe(expected);
    expect(ProblemSchema.parse(json).code).toBe(problemCode);
    expect(counts()).toEqual(before);
  });

  it('[H20] un équipement immobilisé passe par le traitement de l’anomalie (P8)', async () => {
    await post(
      ROUTES.inspections,
      inspection(S1, { answers: answers({ 1: 'non_compliant' }), severity: 'major' }),
    );
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, inspection(S1));
    expect(status).toBe(422);
    const problem = ProblemSchema.parse(json);
    expect(problem.code).toBe('inspection.immobilized');
    expect(problem.detail).toMatch(/P8/);
    expect(counts()).toEqual(before);
  });

  it.each([
    [
      'un point sans réponse',
      { answers: answers().slice(1) },
      422,
      'inspection.answers_incomplete',
    ],
    [
      'un point hors de la liste',
      { answers: [...answers(), { order: 9, result: 'compliant' as const }] },
      422,
      'inspection.answers_incomplete',
    ],
    [
      'une autre version de la liste',
      { templateId: '01938aaa-0000-7000-8000-00000000ffff' },
      409,
      'inspection.template_changed',
    ],
  ])('refuse %s, sans rien écrire', async (_, over, expected, problemCode) => {
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, inspection(S1, over));
    expect(status).toBe(expected);
    expect(ProblemSchema.parse(json).code).toBe(problemCode);
    expect(counts()).toEqual(before);
  });

  it('refuse un corps invalide : non conforme sans gravité (Q39)', async () => {
    const before = counts();
    const { status, json } = await post(
      ROUTES.inspections,
      inspection(S1, { answers: answers({ 1: 'non_compliant' }) }),
    );
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
    expect(counts()).toEqual(before);
  });

  it('un contrôle conforme retire l’équipement de la file des contrôles à faire', async () => {
    await post(ROUTES.inspections, inspection(S1));
    const { json } = await get(ROUTES.inspectionsDue);
    expect(InspectionsDueSchema.parse(json).items.map((i) => i.code)).not.toContain(S1);
  });
});

describe('RM-10 : pour un ensemble, le statut le plus restrictif de ses composants s’applique', () => {
  it('V8 : la dégaine contrôlée conforme reste immobilisée par son mousqueton', async () => {
    giveQuickdrawTestChecklist();
    const set = equipment(V8_SET);
    const bolt = equipment(V8_BOLT);
    expect(bolt.safetyStatus).toBe('immobilized');
    const body = {
      equipmentId: set.id,
      templateId: templateOf(V8_SET).id,
      accessMode: 'scan',
      answers: [
        { order: 1, result: 'compliant' },
        { order: 2, result: 'compliant' },
      ],
      physicalCondition: 'good',
    };

    const preview = InspectionPreviewSchema.parse(
      (await post(ROUTES.inspectionPreview, body, null)).json,
    );
    expect(preview.result).toBe('compliant');
    expect(preview.safetyStatusAfter).toBe('immobilized');
    expect(preview.restrictingComponents).toEqual([
      { code: V8_BOLT, typeName: 'Mousqueton', safetyStatus: 'immobilized' },
    ]);

    const { status, json } = await post(ROUTES.inspections, body);
    expect(status).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.safetyStatusAfter).toBe('immobilized');
    // RM-30 : le contrôle est conforme, son échéance est calculée.
    expect(recorded.nextDueOn).toBe('2027-12-02');
    expect(recorded.events.map((e) => e.eventType)).toEqual(['inspected', 'immobilized']);
    expect(recorded.events[1]?.reason).toMatch(/RM-10.*MOU-00064/);
    // RM-04 : le contrôle de l'ensemble ne lève pas la restriction du composant.
    expect(bolt.safetyStatus).toBe('immobilized');
    expect(set.safetyStatus).toBe('immobilized');
  });

  it('S5 : une dégaine immobilisée est refusée, même avec une liste de points (H20)', async () => {
    giveQuickdrawTestChecklist();
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(S5_SET).id }),
    );
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('inspection.immobilized');
  });
});

// --- Envoi répété ----------------------------------------------------------------------------------

describe('Envoi répété : clé d’idempotence (phase D)', () => {
  it.each([
    ['conforme', inspection(S1)],
    [
      'non conforme',
      inspection(S1, { answers: answers({ 1: 'non_compliant' }), severity: 'major' }),
    ],
  ])('%s, même clé, même contrôle : même réponse, rien d’écrit deux fois', async (_, body) => {
    const key = newKey();
    const first = await post(ROUTES.inspections, body, key);
    expect(first.status).toBe(201);
    const after = counts();
    const again = await post(ROUTES.inspections, body, key);
    expect(again.status).toBe(201);
    expect(again.json).toEqual(first.json);
    expect(counts()).toEqual(after);
  });

  it('même clé pour un autre contrôle : refusé', async () => {
    const key = newKey();
    await post(ROUTES.inspections, inspection(S1), key);
    const { status, json } = await post(ROUTES.inspections, inspection('BAU-00012'), key);
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('idempotency.key_reused');
  });

  it.each([
    [null, 'idempotency.key_missing'],
    ['pas-un-uuid', 'idempotency.key_invalid'],
  ])('clé %s : refusé', async (key, problemCode) => {
    const { status, json } = await post(ROUTES.inspections, inspection(S1), key);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe(problemCode);
  });

  it('un refus n’est pas gardé : corrigé, il passe avec la même clé', async () => {
    const key = newKey();
    const refused = await post(
      ROUTES.inspections,
      inspection(S1, { answers: answers().slice(1) }),
      key,
    );
    expect(refused.status).toBe(422);
    const accepted = await post(ROUTES.inspections, inspection(S1), key);
    expect(accepted.status).toBe(201);
  });
});

// --- File de travail ---------------------------------------------------------------------------------

describe('Contrôles à faire : GET /v1/inspections/due (OPS-11)', () => {
  it('les plus anciennes échéances d’abord, puis les mises en service', async () => {
    const { status, json } = await get(ROUTES.inspectionsDue);
    expect(status).toBe(200);
    const { items } = InspectionsDueSchema.parse(json);
    const dated = items.filter((i) => i.dueOn !== undefined).map((i) => i.dueOn ?? '');
    expect(dated).toEqual([...dated].sort());
    expect(items.findIndex((i) => i.dueOn === undefined)).toBeGreaterThan(dated.length - 1);

    // S1 : échéance dépassée, liste de points disponible.
    const s1 = items.find((i) => i.code === S1);
    expect(s1).toMatchObject({
      cause: 'inspection_overdue',
      dueOn: equipment(S1).nextInspectionDueOn,
      checklistAvailable: true,
      typeName: 'Baudrier',
    });
    // S13 : contrôle de mise en service, sans liste de points (Q22).
    expect(items.find((i) => i.code === NEW_HELMET)).toMatchObject({
      cause: 'commissioning',
      checklistAvailable: false,
    });
  });

  it('ni rebutés, ni immobilisés, ni composants, ni équipements à jour', async () => {
    const { json } = await get(ROUTES.inspectionsDue);
    const codes = InspectionsDueSchema.parse(json).items.map((i) => i.code);
    for (const code of [DISPOSED, S5_SET, S5_BOLT, V8_BOLT, V2, SNOWSHOES]) {
      expect(codes).not.toContain(code);
    }
  });

  it('un lecteur voit la file : elle se lit avec equipment.read', async () => {
    asUser('J. Durand');
    expect((await get(ROUTES.inspectionsDue)).status).toBe(200);
  });
});
