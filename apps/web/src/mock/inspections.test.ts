/**
 * P7 · Contrôler un équipement : la liste de points (Q22), le résultat avant l'enregistrement
 * (Q40), le contrôle enregistré par l'API simulée (RM-04, RM-05, RM-10, RM-30, section 4),
 * l'anomalie d'un contrôle non conforme (Q39), l'habilitation (D-11) et la clé d'idempotence.
 * Tests par tables de cas.
 */
import {
  AnomalyDetailSchema,
  EquipmentDetailSchema,
  IDEMPOTENCY_KEY_HEADER,
  InspectionAnswersProblemSchema,
  InspectionPreviewSchema,
  InspectionRecordedSchema,
  InspectionTemplateSchema,
  InspectionsDueSchema,
  PhotoUploadSchema,
  ProblemSchema,
  ROUTES,
  route,
  type InspectionAnswer,
} from '@app/contracts';
import {
  isoDate,
  type AnomalyNature,
  type AnomalySeverity,
  type EventType,
  type SafetyStatus,
} from '@app/domain';
import {
  CARABINER_POINTS,
  FFME_SOURCE,
  HARNESS_POINTS,
  type InspectionTemplateRow,
} from '@app/fixtures';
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
/** S13 : casque neuf, à contrôler avant mise en service (RM-26). */
const NEW_HELMET = 'CAS-00232';
/** S6 : raquettes, sans modèle de contrôle (H6). */
const SNOWSHOES = 'RAQ-00213';
/** S5 : mousqueton de la dégaine DEG-00059. */
const S5_BOLT = 'MOU-00061';
const S5_SET = 'DEG-00059';
/** V8 : dégaine dont un mousqueton est immobilisé. */
const V8_SET = 'DEG-00063';
const V8_BOLT = 'MOU-00064';
/** Une dégaine autorisée d'Aplemont, et ses trois composants. */
const QUICKDRAW = 'DEG-00067';
const QD_BOLT = 'MOU-00068';
const QD_ROPE = 'MOU-00069';
const QD_SLING = 'SAN-00070';

/** Les sept points du baudrier (FFME, « Harnais »). */
const [ANCHOR, LOAD_STRAPS, SEAMS, BUCKLES, , MISSING_PART, TEXTILE] = HARNESS_POINTS;

/**
 * Une réponse par point, dans l'ordre : conforme partout, sauf ce que le cas change. Sept points
 * pour le baudrier ; onze pour une dégaine (P7, étape 5).
 */
function answers(over: Readonly<Record<number, InspectionAnswer['result']>> = {}, size = 7) {
  return Array.from({ length: size }, (_, i): InspectionAnswer => ({
    order: i + 1,
    result: over[i + 1] ?? 'compliant',
  }));
}

const conditionFor = (list: readonly InspectionAnswer[]) =>
  list.some((a) => a.result === 'non_compliant') ? 'damaged' : 'good';

function inspection(
  code: string,
  over: {
    answers?: InspectionAnswer[];
    severity?: AnomalySeverity;
    nature?: AnomalyNature;
    notes?: string;
    templateId?: string;
  } = {},
) {
  return {
    equipmentId: equipment(code).id,
    templateId: over.templateId ?? templateOf(code).id,
    accessMode: 'scan',
    answers: over.answers ?? answers(),
    // Non conforme, « Endommagé » vaut pour toute nature, dégât constaté compris (Q69, 07/12).
    physicalCondition: conditionFor(over.answers ?? answers()),
    // [VALIDÉ le 07/12] La gravité d'une anomalie ouverte par le contrôle vient avec sa nature.
    ...(over.severity ? { severity: over.severity, nature: over.nature ?? 'damage' } : {}),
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

/** Q22 : toutes les listes sont fournies ; ce test en vide une pour vérifier le refus. */
function emptyChecklist(code: string) {
  const template = templateOf(code) as { items: InspectionTemplateRow['items'] };
  template.items = [];
}

// --- Liste de points ---------------------------------------------------------------------------

describe('La liste de points d’un équipement : GET /v1/equipment/{id}/inspection-template', () => {
  it('un baudrier : les sept points de la FFME, avec leur source', async () => {
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(S1).id }),
    );
    expect(status).toBe(200);
    const template = InspectionTemplateSchema.parse(json);
    expect(template.items).toEqual(HARNESS_POINTS.map((label, i) => ({ order: i + 1, label })));
    expect(template.sourceLabel).toBe('Recommandations EPI FFME 2009');
    expect(template.periodMonths).toBe(12);
  });

  it('P7, étape 5 : une dégaine, les points de chacun de ses trois composants', async () => {
    const { json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(QUICKDRAW).id }),
    );
    const template = InspectionTemplateSchema.parse(json);
    expect(template.name).toBe('Dégaine et ses trois composants');
    expect(template.sourceLabel).toBe(FFME_SOURCE);
    expect(template.items.map((i) => [i.order, i.component?.code, i.label])).toEqual([
      ...CARABINER_POINTS.map((label, i) => [i + 1, QD_BOLT, label]),
      ...CARABINER_POINTS.map((label, i) => [i + 5, QD_ROPE, label]),
      [9, QD_SLING, 'Sangle : ni coupure ni brûlure'],
      [10, QD_SLING, 'Coutures : ni coupure ni brûlure'],
      [11, QD_SLING, 'Ni produit chimique ni chaleur anormale connus'],
    ]);
    expect(template.items[0]?.component).toEqual({
      code: QD_BOLT,
      typeName: 'Mousqueton',
      modelName: 'Mousqueton côté point',
    });
  });

  it.each([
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

  it('Q22 : un type sans liste de points est refusé, et n’en reçoit aucune', async () => {
    emptyChecklist(NEW_HELMET);
    const { status, json } = await get(
      route(ROUTES.equipmentInspectionTemplate, { id: equipment(NEW_HELMET).id }),
    );
    expect(status).toBe(422);
    const problem = ProblemSchema.parse(json);
    expect(problem.code).toBe('inspection.no_checklist');
    expect(problem.detail).toMatch(/Casque.*attendue et l'application.*aucun critère/);
    expect(templateOf(NEW_HELMET).items).toEqual([]);
  });
});

// --- Habilitation ------------------------------------------------------------------------------

describe('D-11 : seule une personne habilitée EPI contrôle (isQualifiedOn)', () => {
  it.each([
    // profil, statut, code du refus
    ['A. Roux', 201, undefined],
    ['C. Martin', 201, undefined],
    // S15 : trésorier et encadrant, sans habilitation.
    ['B. Morel', 403, 'inspection.not_qualified'],
    // L'administrateur n'est pas habilité dans le jeu fictif.
    ['A. Leroy', 403, 'inspection.not_qualified'],
    // Un adhérent ou le président n'a pas la permission, habilitation ou non.
    ['J. Durand', 403, 'auth.forbidden'],
    ['M. Garnier', 403, 'auth.forbidden'],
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
      answers: answers({ 3: 'watch' }),
      result: 'compliant',
      after: 'authorized',
      nextDueOn: '2027-12-02',
      watch: [SEAMS],
      nonCompliant: [],
    },
    {
      name: 'un point non conforme : Immobilisé, pas de prochaine échéance',
      answers: answers({ 2: 'non_compliant', 3: 'watch' }),
      result: 'non_compliant',
      after: 'immobilized',
      nextDueOn: undefined,
      watch: [SEAMS],
      nonCompliant: [LOAD_STRAPS],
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
        answers: answers().slice(0, 5),
      },
      null,
    );
    expect(status).toBe(422);
    const problem = InspectionAnswersProblemSchema.parse(json);
    expect(problem.code).toBe('inspection.answers_incomplete');
    expect(problem.missing.map((m) => m.label)).toEqual([MISSING_PART, TEXTILE]);
  });

  it('S13 : un casque neuf passe son contrôle de mise en service, sur ses six points', async () => {
    const { status, json } = await post(
      ROUTES.inspectionPreview,
      {
        equipmentId: equipment(NEW_HELMET).id,
        templateId: templateOf(NEW_HELMET).id,
        answers: answers({}, 6),
      },
      null,
    );
    expect(status).toBe(200);
    const preview = InspectionPreviewSchema.parse(json);
    expect(preview).toMatchObject({
      kind: 'commissioning',
      result: 'compliant',
      safetyStatusBefore: 'to_inspect',
      safetyStatusAfter: 'authorized',
      nextDueOn: '2027-12-02',
    });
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
    answers: answers({ 3: 'watch' }),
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
    answers: answers({ 2: 'non_compliant' }),
    severity: 'major',
    notes: 'Sangle de cuisse entaillée sur 1 cm.',
    result: 'non_compliant',
    before: 'authorized',
    after: 'immobilized',
    kind: 'periodic',
    events: ['inspected', 'anomaly_reported', 'immobilized'],
    anomaly: {
      severity: 'major',
      description: `Contrôle non conforme : « ${LOAD_STRAPS} ». Sangle de cuisse entaillée sur 1 cm.`,
    },
    verdict: 'immobilized',
  },
  {
    name: 'non conforme, gravité critique, sans observation : l’anomalie nomme les points',
    code: S1,
    answers: [
      { order: 1, result: 'non_compliant', comment: 'Entaille de 1 cm' },
      ...answers({ 4: 'non_compliant', 5: 'watch' }).slice(1),
    ],
    severity: 'critical',
    result: 'non_compliant',
    before: 'authorized',
    after: 'immobilized',
    kind: 'periodic',
    events: ['inspected', 'anomaly_reported', 'immobilized'],
    anomaly: {
      severity: 'critical',
      description: `Contrôle non conforme : « ${ANCHOR} » (Entaille de 1 cm), « ${BUCKLES} ».`,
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
    expect(recorded.inspection.physicalCondition).toBe(conditionFor(c.answers));
    expect(recorded.inspection.points).toHaveLength(7);
    expect(recorded.events.map((e) => e.eventType)).toEqual(c.events);
    // Le verdict de la fiche est celui d'evaluateVerdict, après le contrôle.
    expect(recorded.equipment.safetyStatus).toEqual({ status: c.after });
    expect(recorded.equipment.verdict.title).toBe(c.verdict);

    // L'état courant et le journal.
    expect(eq.safetyStatus).toBe(c.after);
    expect(eq.physicalCondition).toBe(conditionFor(c.answers));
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
          ...answers().slice(0, 2),
          { order: 3, result: 'watch', comment: 'Fil un peu pelucheux, à revoir.' },
          ...answers().slice(3),
        ],
      }),
    );
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.watch).toEqual([
      { order: 3, label: SEAMS, result: 'watch', comment: 'Fil un peu pelucheux, à revoir.' },
    ]);
    expect(recorded.events[0]?.payload).toMatchObject({
      result: 'compliant',
      kind: 'periodic',
      nextDueOn: '2027-12-02',
      watch: [{ label: SEAMS, comment: 'Fil un peu pelucheux, à revoir.' }],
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

  it('Q22 : un type sans liste de points est refusé, sans rien écrire', async () => {
    emptyChecklist(NEW_HELMET);
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(NEW_HELMET, { answers: answers({}, 6) }),
    });
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('inspection.no_checklist');
    expect(counts()).toEqual(before);
  });

  it('[H20] un équipement immobilisé passe par le traitement de l’anomalie (P8)', async () => {
    await post(
      ROUTES.inspections,
      inspection(S1, { answers: answers({ 2: 'non_compliant' }), severity: 'major' }),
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
      inspection(S1, { answers: answers({ 2: 'non_compliant' }) }),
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

describe('P7, étape 5 : le contrôle d’une dégaine couvre ses trois composants', () => {
  /** Le statut des trois composants de la dégaine, dans l'ordre de leurs codes. */
  const parts = () => [QD_BOLT, QD_ROPE, QD_SLING].map((c) => equipment(c).safetyStatus);
  const quickdraw = (over: Parameters<typeof answers>[0] = {}, severity?: AnomalySeverity) =>
    inspection(QUICKDRAW, {
      answers: answers(over, 11),
      ...(severity ? { severity } : {}),
    });

  it('conforme : la dégaine est autorisée, chaque point garde son composant', async () => {
    expect(equipment(QUICKDRAW).safetyStatus).toBe('authorized');
    const { status, json } = await post(ROUTES.inspections, quickdraw({ 10: 'watch' }));
    expect(status).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.safetyStatusAfter).toBe('authorized');
    expect(recorded.nextDueOn).toBe('2027-12-02');
    expect(recorded.watch.map((p) => [p.order, p.component?.code])).toEqual([[10, QD_SLING]]);
    expect(parts()).toEqual(['authorized', 'authorized', 'authorized']);
    const row = store.dataset.inspections.at(-1);
    expect(row?.results).toHaveLength(11);
    expect(row?.results.map((r) => r.componentId)).toEqual([
      ...Array<string>(4).fill(equipment(QD_BOLT).id),
      ...Array<string>(4).fill(equipment(QD_ROPE).id),
      ...Array<string>(3).fill(equipment(QD_SLING).id),
    ]);
  });

  it('un point du mousqueton côté corde non conforme : lui et la dégaine sont immobilisés', async () => {
    // Point 5 : le doigt du deuxième mousqueton.
    const preview = InspectionPreviewSchema.parse(
      (await post(ROUTES.inspectionPreview, quickdraw({ 5: 'non_compliant' }), null)).json,
    );
    expect(preview.safetyStatusAfter).toBe('immobilized');
    expect(preview.nonCompliant.map((p) => [p.component?.code, p.label])).toEqual([
      [QD_ROPE, CARABINER_POINTS[0]],
    ]);
    expect(preview.restrictingComponents).toEqual([
      { code: QD_ROPE, typeName: 'Mousqueton', safetyStatus: 'immobilized' },
    ]);

    const { status, json } = await post(
      ROUTES.inspections,
      quickdraw({ 5: 'non_compliant' }, 'major'),
    );
    expect(status).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.anomaly?.description).toBe(
      `Contrôle non conforme : « ${CARABINER_POINTS[0]} » sur ${QD_ROPE}.`,
    );
    // L'anomalie, le composant immobilisé, puis l'ensemble (RM-10).
    expect(recorded.events.map((e) => [e.eventType, e.equipmentId])).toEqual([
      ['inspected', equipment(QUICKDRAW).id],
      ['anomaly_reported', equipment(QUICKDRAW).id],
      ['immobilized', equipment(QD_ROPE).id],
      ['immobilized', equipment(QUICKDRAW).id],
    ]);
    expect(parts()).toEqual(['authorized', 'immobilized', 'authorized']);
    expect(equipment(QUICKDRAW).safetyStatus).toBe('immobilized');
    expect(recorded.equipment.verdict.title).toBe('immobilized');
  });

  it('un point de la sangle non conforme : seule la sangle et la dégaine changent', async () => {
    await post(ROUTES.inspections, quickdraw({ 9: 'non_compliant' }, 'critical'));
    expect(parts()).toEqual(['authorized', 'authorized', 'immobilized']);
    expect(equipment(QUICKDRAW).safetyStatus).toBe('immobilized');
  });

  it('un point oublié sur un composant est nommé avec ce composant', async () => {
    const { json } = await post(
      ROUTES.inspectionPreview,
      { ...quickdraw(), answers: answers({}, 11).filter((a) => a.order !== 7) },
      null,
    );
    const problem = InspectionAnswersProblemSchema.parse(json);
    expect(problem.missing).toEqual([
      {
        order: 7,
        label: CARABINER_POINTS[2],
        component: { code: QD_ROPE, typeName: 'Mousqueton', modelName: 'Mousqueton côté corde' },
      },
    ]);
  });
});

describe('RM-10 : pour un ensemble, le statut le plus restrictif de ses composants s’applique', () => {
  it('V8 : la dégaine contrôlée conforme reste immobilisée par son mousqueton', async () => {
    const set = equipment(V8_SET);
    const bolt = equipment(V8_BOLT);
    expect(bolt.safetyStatus).toBe('immobilized');
    const body = inspection(V8_SET, { answers: answers({}, 11) });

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
    expect(recorded.events[1]?.reason).toBe("L'ensemble suit son composant MOU-00064");
    // RM-04 : le contrôle de l'ensemble ne lève pas la restriction du composant.
    expect(bolt.safetyStatus).toBe('immobilized');
    expect(set.safetyStatus).toBe('immobilized');
  });

  it('S5 : une dégaine immobilisée est refusée (H20)', async () => {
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
      inspection(S1, { answers: answers({ 2: 'non_compliant' }), severity: 'major' }),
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
    // S13 : contrôle de mise en service, avec la liste du casque.
    expect(items.find((i) => i.code === NEW_HELMET)).toMatchObject({
      cause: 'commissioning',
      checklistAvailable: true,
    });
    // Un frein d'assurage, type ajouté le 03/12, au contrôle échu.
    expect(items.find((i) => i.typeName === "Frein d'assurage")).toMatchObject({
      cause: 'inspection_overdue',
      checklistAvailable: true,
    });
  });

  it('ni rebutés, ni immobilisés, ni composants, ni équipements à jour', async () => {
    const { json } = await get(ROUTES.inspectionsDue);
    const codes = InspectionsDueSchema.parse(json).items.map((i) => i.code);
    for (const code of [DISPOSED, S5_SET, S5_BOLT, V8_BOLT, V2, SNOWSHOES]) {
      expect(codes).not.toContain(code);
    }
  });

  it('correction du 08/12 : un lecteur ne voit pas la file, faute d’habilitation EPI', async () => {
    asUser('J. Durand');
    expect((await get(ROUTES.inspectionsDue)).status).toBe(403);
  });
});

// --- Photos (P7, étape 3 ; D-23) ---------------------------------------------------------------

describe('P7, étape 3 : les photos jointes au contrôle (D-23, [HYPOTHÈSE H57])', () => {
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

  it.each([
    // cas, réponses, gravité, photos
    ['conforme, une photo', answers(), undefined, ['sangles.jpg']],
    ['non conforme, deux photos', answers({ 2: 'non_compliant' }), 'major', ['a.jpg', 'b.jpg']],
    ['non conforme, sans photo', answers({ 2: 'non_compliant' }), 'major', []],
  ] as const)('%s', async (_label, given, severity, names) => {
    const keys = await Promise.all(names.map(upload));
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1, { answers: [...given], ...(severity ? { severity } : {}) }),
      ...(keys.length > 0 ? { photos: keys.map((storageKey) => ({ storageKey })) } : {}),
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.inspection.photos.map((p) => p.name)).toEqual(names);
    if (!recorded.anomaly) {
      expect(severity).toBeUndefined();
      return;
    }
    // P8, étape 1 : l'anomalie ouverte par le contrôle montre ses photos, les mêmes.
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: recorded.anomaly.id }))).json,
    );
    expect(detail.photos.map((p) => p.id)).toEqual(recorded.inspection.photos.map((p) => p.id));
  });

  it('une photo déjà jointe à un contrôle ne se joint pas à un autre', async () => {
    const photos = [{ storageKey: await upload('sangles.jpg') }];
    expect((await post(ROUTES.inspections, { ...inspection(S1), photos })).status).toBe(201);
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, { ...inspection(V2), photos });
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe('photo.already_attached');
    expect(counts()).toEqual(before);
  });
});

// --- Décisions du 05/12 : date du contrôle, état physique, « Tout conforme », photo par point -----

describe('La date du contrôle : aujourd’hui par défaut, antidatée, jamais future (décision du 05/12)', () => {
  // S1 : mis en service le 02/05/2022, dernier contrôle le 14/11/2025.
  it.each([
    { inspectedOn: '2026-12-03', code: 'inspection.date_in_future' },
    { inspectedOn: '2022-05-01', code: 'inspection.date_before_first_use' },
    { inspectedOn: '2025-11-13', code: 'inspection.date_before_last_inspection' },
  ])('$inspectedOn est refusée : $code', async ({ inspectedOn, code }) => {
    const before = counts();
    const preview = await post(
      ROUTES.inspectionPreview,
      {
        equipmentId: equipment(S1).id,
        templateId: templateOf(S1).id,
        answers: answers(),
        inspectedOn,
      },
      null,
    );
    expect(preview.status).toBe(422);
    expect(ProblemSchema.parse(preview.json).code).toBe(code);
    const { status, json } = await post(ROUTES.inspections, { ...inspection(S1), inspectedOn });
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });

  it('Q60 : le contrôle de mise en service s’antidate, jamais avant la fabrication ([HYPOTHÈSE H91])', async () => {
    // S13 : un casque neuf, fabriqué il y a cinq mois, jamais utilisé.
    const helmet = equipment(NEW_HELMET);
    const madeOn = helmet.manufacturedOn ?? '';
    expect(helmet.manufacturedOnPrecision).toBe('day');
    const body = (inspectedOn: string) => ({
      ...inspection(NEW_HELMET, { answers: answers({}, 6) }),
      inspectedOn,
    });
    const before = counts();
    const refused = await post(ROUTES.inspections, body('2026-07-01'));
    expect(madeOn).toBe('2026-07-02');
    expect(refused.status).toBe(422);
    expect(ProblemSchema.parse(refused.json)).toMatchObject({
      code: 'inspection.date_before_manufacture',
      detail: `La date du contrôle ne peut pas précéder la fabrication de ${NEW_HELMET}, le 02/07/2026`,
    });
    expect(counts()).toEqual(before);
    const { status, json } = await post(ROUTES.inspections, body(madeOn));
    expect(status, JSON.stringify(json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.kind).toBe('commissioning');
    expect(recorded.inspection.inspectedOn).toBe(madeOn);
  });

  it.each([
    { inspectedOn: undefined, expected: '2026-12-02', nextDueOn: '2027-12-02' },
    { inspectedOn: '2026-11-20', expected: '2026-11-20', nextDueOn: '2027-11-20' },
    // Le jour du dernier contrôle est accepté.
    { inspectedOn: '2025-11-14', expected: '2025-11-14', nextDueOn: '2026-11-14' },
  ])('$expected : l’échéance suivante part de la date du contrôle', async (c) => {
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1),
      ...(c.inspectedOn ? { inspectedOn: c.inspectedOn } : {}),
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.inspection.inspectedOn).toBe(c.expected);
    expect(recorded.nextDueOn).toBe(c.nextDueOn);
    // Le moment réel de la saisie reste dans l'événement (recorded_at).
    const event = store.dataset.events.find((e) => e.id === recorded.events[0]?.id);
    expect(event?.recordedAt).toBe(now.toISOString());
    expect(event?.occurredAt.slice(0, 10)).toBe(c.inspectedOn ?? now.toISOString().slice(0, 10));
    expect(event?.payload['inspectedOn']).toBe(c.expected);
  });
});

describe('L’état physique d’un contrôle non conforme (05/12 ; Q69, répondue le 07/12)', () => {
  it.each([
    {
      // Audit du club du 12/12 : conforme, Neuf, Bon ou Usé seulement.
      name: 'conforme',
      code: S1,
      over: {},
      size: 7,
      conditions: ['new', 'good', 'worn'],
    },
    {
      name: 'non conforme, nature pas encore choisie',
      code: S1,
      over: { 2: 'non_compliant' },
      size: 7,
      conditions: ['good', 'worn', 'damaged', 'unusable'],
    },
    {
      name: 'non conforme, dégât constaté',
      code: S1,
      over: { 2: 'non_compliant' },
      nature: 'damage',
      size: 7,
      conditions: ['worn', 'damaged', 'unusable'],
    },
    {
      name: 'non conforme, événement subi',
      code: S1,
      over: { 2: 'non_compliant' },
      nature: 'event',
      size: 7,
      conditions: ['good', 'worn', 'damaged', 'unusable'],
    },
    {
      name: 'non conforme à la mise en service, autre',
      code: NEW_HELMET,
      over: { 2: 'non_compliant' },
      nature: 'other',
      size: 6,
      conditions: ['new', 'good', 'worn', 'damaged', 'unusable'],
    },
    {
      // « Neuf » reste proposé : un produit neuf défectueux à la sortie d'usine (05/12, H154).
      name: 'non conforme à la mise en service, dégât constaté',
      code: NEW_HELMET,
      over: { 2: 'non_compliant' },
      nature: 'damage',
      size: 6,
      conditions: ['new', 'worn', 'damaged', 'unusable'],
    },
  ] as const)('$name : l’API donne les états possibles', async (c) => {
    const { status, json } = await post(
      ROUTES.inspectionPreview,
      {
        equipmentId: equipment(c.code).id,
        templateId: templateOf(c.code).id,
        answers: answers(c.over, c.size),
        ...('nature' in c ? { nature: c.nature } : {}),
      },
      null,
    );
    expect(status).toBe(200);
    expect(InspectionPreviewSchema.parse(json).physicalConditions).toEqual(c.conditions);
  });

  it.each([
    { code: S1, size: 7, nature: 'damage', condition: 'good', status: 422 },
    { code: S1, size: 7, nature: 'damage', condition: 'new', status: 422 },
    { code: S1, size: 7, nature: 'damage', condition: 'worn', status: 201 },
    // « Bon » reste possible quand le contrôle n'ouvre pas un dégât constaté.
    { code: S1, size: 7, nature: 'event', condition: 'good', status: 201 },
    { code: S1, size: 7, nature: 'other', condition: 'good', status: 201 },
    { code: S1, size: 7, nature: 'other', condition: 'new', status: 422 },
    { code: NEW_HELMET, size: 6, nature: 'other', condition: 'new', status: 201 },
    { code: NEW_HELMET, size: 6, nature: 'damage', condition: 'new', status: 201 },
    { code: NEW_HELMET, size: 6, nature: 'damage', condition: 'good', status: 422 },
  ] as const)('non conforme, $code, $nature, état $condition : $status', async (c) => {
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(c.code, {
        answers: answers({ 2: 'non_compliant' }, c.size),
        severity: 'major',
        nature: c.nature,
      }),
      physicalCondition: c.condition,
    });
    expect(status, JSON.stringify(json)).toBe(c.status);
    if (c.status === 422) {
      expect(ProblemSchema.parse(json).code).toBe('inspection.condition_not_allowed');
      expect(counts()).toEqual(before);
    } else if (c.nature === 'damage') {
      // Un dégât constaté déclare l'état noté, « Neuf » compris à la mise en service.
      expect(store.dataset.anomalies.at(-1)?.declaredCondition).toBe(c.condition);
    }
  });
});

describe('L’état physique d’un contrôle conforme (audit du club du 12/12)', () => {
  it.each([
    { condition: 'new', status: 201 },
    { condition: 'good', status: 201 },
    { condition: 'worn', status: 201 },
    // Endommagé et Hors d'usage imposent un contrôle non conforme.
    { condition: 'damaged', status: 422 },
    { condition: 'unusable', status: 422 },
  ] as const)('conforme, état $condition : $status', async (c) => {
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1),
      physicalCondition: c.condition,
    });
    expect(status, JSON.stringify(json)).toBe(c.status);
    if (c.status === 422) {
      expect(ProblemSchema.parse(json).code).toBe('inspection.condition_not_allowed');
      expect(counts()).toEqual(before);
    }
  });
});

describe('« Tout conforme » : les points cochés d’un coup se lisent au journal (décision du 05/12)', () => {
  it('l’événement et la trace de la fiche le disent', async () => {
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1),
      bulkCompliant: [1, 2, 3, 4, 5, 6],
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.inspection.bulkCompliant).toEqual([1, 2, 3, 4, 5, 6]);
    const event = store.dataset.events.find((e) => e.id === recorded.events[0]?.id);
    expect(event?.payload['bulkCompliant']).toEqual([1, 2, 3, 4, 5, 6]);
    const detail = EquipmentDetailSchema.parse(
      (await get(route(ROUTES.equipment, { id: equipment(S1).id }))).json,
    );
    expect(detail.trace[0]).toMatchObject({
      eventType: 'inspected',
      note: '6 points cochés d’un coup, « Tout conforme »',
    });
  });

  it('un point coché d’un coup puis changé n’est plus compté : la liste ne nomme que des points conformes', async () => {
    const before = counts();
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1, { answers: answers({ 2: 'non_compliant' }), severity: 'major' }),
      bulkCompliant: [1, 2],
    });
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
    expect(counts()).toEqual(before);
  });
});

describe('« Ajouter une photo » sur un point non conforme (décision du 05/12)', () => {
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

  it('la photo du point rejoint celles du contrôle, et l’anomalie la montre (P8)', async () => {
    const general = await upload('ensemble.jpg');
    const point = await upload('sangle.jpg');
    const given = answers({ 2: 'non_compliant' }).map((a) =>
      a.order === 2 ? { ...a, photos: [{ storageKey: point }] } : a,
    );
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1, { answers: given, severity: 'major' }),
      photos: [{ storageKey: general }],
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const recorded = InspectionRecordedSchema.parse(json);
    expect(recorded.inspection.photos.map((p) => p.name)).toEqual(['ensemble.jpg', 'sangle.jpg']);
    expect(
      store.snapshot().photoRows.find((p) => p.storageKey === point)?.inspectionPointOrder,
    ).toBe(2);
    const detail = AnomalyDetailSchema.parse(
      (await get(route(ROUTES.anomaly, { id: recorded.anomaly?.id ?? '' }))).json,
    );
    expect(detail.photos.map((p) => p.name)).toEqual(['ensemble.jpg', 'sangle.jpg']);
  });

  it('une photo sur un point conforme est refusée', async () => {
    const point = await upload('sangle.jpg');
    const given = answers().map((a) =>
      a.order === 2 ? { ...a, photos: [{ storageKey: point }] } : a,
    );
    const { status, json } = await post(ROUTES.inspections, inspection(S1, { answers: given }));
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
  });
});

// --- Nature de l'anomalie ouverte par le contrôle ([VALIDÉ le 07/12]) ----------------------

describe('[VALIDÉ le 07/12] la nature de l’anomalie ouverte par un contrôle non conforme (H147)', () => {
  it.each([
    // corps envoyé en plus des réponses non conformes, réponse
    ['gravité sans nature', { severity: 'major' }, 400],
    ['nature sans gravité', { nature: 'damage' }, 400],
    ['dégât constaté et gravité', { severity: 'major', nature: 'damage' }, 201],
    ['événement subi et gravité', { severity: 'major', nature: 'event' }, 201],
  ] as const)('%s : %i', async (_label, extra, expected) => {
    const before = store.dataset.anomalies.length;
    const { status, json } = await post(ROUTES.inspections, {
      ...inspection(S1, { answers: answers({ 2: 'non_compliant' }) }),
      ...extra,
    });
    expect(status, JSON.stringify(json)).toBe(expected);
    expect(store.dataset.anomalies.length).toBe(before + (expected === 201 ? 1 : 0));
    if (expected !== 201) return;
    const anomaly = store.dataset.anomalies.at(-1);
    if (extra.nature === 'damage') {
      // Un dégât constaté : l'état noté par le contrôle est l'état déclaré, par qui contrôle.
      expect(anomaly).toMatchObject({
        nature: 'damage',
        declaredCondition: 'damaged',
        declaredBy: store.dataset.users.find((u) => u.displayName === 'A. Roux')?.id,
      });
    } else {
      // [HYPOTHÈSE H154] Un événement subi ne déclare pas d'état, comme au signalement.
      expect(anomaly?.nature).toBe('event');
      expect(anomaly?.declaredCondition).toBeUndefined();
    }
  });
});
