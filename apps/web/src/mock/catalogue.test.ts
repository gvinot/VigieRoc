/**
 * Décisions du club du 06/12, sur l'API simulée : créer un modèle ou un type sur téléphone
 * (INV-03), un type EPI sans liste de contrôle « à compléter » ([PROPOSITION] H118), les sites
 * qui prêtent (RM-03 restreint, H119), la marge avant une sortie par modèle (H120), l'emprunteur
 * sur la ligne de l'inventaire (H121), la fiche complétée (H124), le statut de sécurité effectif
 * et RM-34 ([VALIDÉ le 07/12], H128 à H131) et le rebut proposé d'un équipement en Fin de vie
 * (H126), la modalité d'emprunt par équipement ([PROPOSITION du 07/12]). Tests par tables de cas.
 */
import {
  CategoryListSchema,
  DisposalDecidedSchema,
  EquipmentCompletedSchema,
  EquipmentCreatedSchema,
  EquipmentPageSchema,
  EquipmentTypeCreatedSchema,
  EquipmentTypeListSchema,
  EventPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  InspectionTemplateListSchema,
  LoanPreviewSchema,
  ModelCreatedSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  SiteListSchema,
  route,
} from '@app/contracts';
import { addDays, isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-07');
const now = new Date('2026-12-07T10:15:00.000Z');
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

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

let keyCounter = 0;
const newKey = () => `01938ccc-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function send(method: string, path: string, body?: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const get = (path: string) => send('GET', path, undefined, null);

const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s;
};
const category = (name: string) => {
  const c = store.dataset.categories.find((x) => x.name === name);
  if (!c) throw new Error(name);
  return c;
};
const template = (name: string) => {
  const t = store.dataset.inspectionTemplates.find((x) => x.name === name);
  if (!t) throw new Error(name);
  return t;
};
const byCode = (code: string) => {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
};
const written = () => ({
  types: store.dataset.types.length,
  models: store.dataset.models.length,
  manufacturers: store.dataset.manufacturers.length,
  equipment: store.dataset.equipment.length,
  events: store.dataset.events.length,
  disposals: store.dataset.disposals.length,
});

const typeBody = (over: Record<string, unknown> = {}) => ({
  name: 'Piolet',
  categoryId: category('Neige et avalanche').id,
  code: 'PIO',
  isPpe: true,
  loanMode: 'personal_allowed',
  ...over,
});

async function createType(over: Record<string, unknown> = {}) {
  const { status, json } = await send('POST', ROUTES.equipmentTypes, typeBody(over));
  expect(status).toBe(201);
  return EquipmentTypeCreatedSchema.parse(json).type;
}

async function createModel(over: Record<string, unknown>) {
  const { status, json } = await send('POST', ROUTES.models, {
    manufacturerName: 'Fabricant A',
    reference: 'NOUV-01',
    name: 'Nouveau modèle',
    ...over,
  });
  expect(status).toBe(201);
  return ModelCreatedSchema.parse(json).model;
}

async function createUnit(modelId: string, siteName = 'Aplemont') {
  const { status, json } = await send('POST', ROUTES.equipmentList, {
    modelId,
    serialMissingReason: 'not_provided',
    manufacturedOn: '2026-03-01',
    manufacturedOnPrecision: 'month',
    siteId: site(siteName).id,
  });
  expect(status).toBe(201);
  return EquipmentCreatedSchema.parse(json).equipment;
}

describe('Décision du 06/12 : créer un type sur téléphone (INV-03, H117)', () => {
  it('les catégories et les listes existantes, pour le choisir', async () => {
    const categories = CategoryListSchema.parse((await get(ROUTES.categories)).json);
    expect(categories.map((c) => c.name)).toEqual(['Escalade', 'Neige et avalanche']);
    const templates = InspectionTemplateListSchema.parse(
      (await get(ROUTES.inspectionTemplates)).json,
    );
    expect(templates.find((t) => t.name === 'Baudrier')).toMatchObject({
      version: 1,
      itemCount: 7,
    });
  });

  it('le type créé, avec sa liste, rejoint les types', async () => {
    const type = await createType({ inspectionTemplateId: template('Baudrier').id });
    expect(type).toMatchObject({
      code: 'PIO',
      name: 'Piolet',
      categoryName: 'Neige et avalanche',
      isPpe: true,
      loanMode: 'personal_allowed',
      inspectionRequired: true,
      checklistMissing: false,
    });
    const types = EquipmentTypeListSchema.parse((await get(ROUTES.equipmentTypes)).json);
    expect(types.at(-1)?.id).toBe(type.id);
  });

  it.each([
    ['un code en minuscules', { code: 'pio' }, 422, 'type.code_invalid'],
    ['un code de quatre lettres', { code: 'PIOL' }, 422, 'type.code_invalid'],
    ['un code qui existe', { code: 'BAU' }, 409, 'type.code_duplicate'],
    ['sans dire si c’est un EPI', { isPpe: undefined }, 400, 'request.invalid'],
    [
      'une catégorie inconnue',
      { categoryId: '01938aaa-0000-7000-8000-000000000000' },
      404,
      'category.not_found',
    ],
  ])('refus : %s, rien n’est écrit', async (_label, over, status, code) => {
    const before = written();
    const { status: got, json } = await send('POST', ROUTES.equipmentTypes, typeBody(over));
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(written()).toEqual(before);
  });

  it('un lecteur ne crée pas de type', async () => {
    asUser('J. Durand');
    expect((await send('POST', ROUTES.equipmentTypes, typeBody())).status).toBe(403);
  });
});

describe('Décision du 06/12 : créer un modèle sur téléphone (INV-03, H116)', () => {
  const harness = () => store.dataset.types.find((t) => t.code === 'BAU')?.id ?? '';

  it('un fabricant connu est repris, casse et espaces ignorés ; la marge est vide par défaut', async () => {
    const before = written();
    const model = await createModel({ manufacturerName: '  fabricant a ', typeId: harness() });
    expect(model).toMatchObject({ manufacturerName: 'Fabricant A', typeName: 'Baudrier' });
    expect(model.outingMarginDays).toBeUndefined();
    expect(written()).toMatchObject({
      models: before.models + 1,
      manufacturers: before.manufacturers,
    });
  });

  it('un fabricant inconnu est créé ; la marge du modèle est gardée', async () => {
    const before = written();
    const model = await createModel({
      manufacturerName: 'Fabricant E',
      typeId: harness(),
      outingMarginDays: 2,
    });
    expect(model).toMatchObject({ manufacturerName: 'Fabricant E', outingMarginDays: 2 });
    expect(written().manufacturers).toBe(before.manufacturers + 1);
  });

  it('le même modèle, chez le même fabricant, est refusé', async () => {
    const existing = store.dataset.models[0];
    const maker = store.dataset.manufacturers.find((m) => m.id === existing?.manufacturerId);
    const before = written();
    const { status, json } = await send('POST', ROUTES.models, {
      manufacturerName: maker?.name,
      reference: existing?.reference,
      name: 'Doublon',
      typeId: existing?.typeId,
    });
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe('model.duplicate');
    expect(written()).toEqual(before);
  });

  it('puis un équipement de ce modèle se crée, comme avec le catalogue', async () => {
    const model = await createModel({ typeId: harness() });
    const eq = await createUnit(model.id);
    expect(eq).toMatchObject({ typeCode: 'BAU', modelName: 'Nouveau modèle' });
    // RM-26 : à contrôler, enregistré et effectif.
    expect(byCode(eq.code).safetyStatus).toBe('to_inspect');
    expect(eq.safetyStatus).toEqual({ status: 'to_inspect' });
  });
});

describe('[PROPOSITION de Guillaume du 06/12, H118] un type EPI sans liste de contrôle', () => {
  it('ses équipements démarrent « à contrôler » et sont « À compléter », non utilisables', async () => {
    const type = await createType();
    expect(type).toMatchObject({ inspectionRequired: false, checklistMissing: true });
    const model = await createModel({ manufacturerName: 'Fabricant E', typeId: type.id });
    const eq = await createUnit(model.id);
    expect(eq.code).toMatch(/^PIO-\d{5}$/);
    expect(byCode(eq.code).safetyStatus).toBe('to_inspect');
    // Décision du 07/12 : « Non autorisé », la liste manquante d'abord (avant la date limite
    // inconnue), jamais « À contrôler », qui mènerait à un contrôle refusé.
    expect(eq.safetyStatus).toEqual({ status: 'not_authorized', reason: 'checklist_missing' });
    // Le type créé sur téléphone n'a pas non plus de règle de durée de vie (H117) : la date
    // limite reste indéterminée, deuxième raison, après la liste manquante.
    expect(eq.verdict).toMatchObject({
      title: 'to_complete',
      usable: false,
      restrictions: [
        { kind: 'checklist_missing' },
        { kind: 'end_of_life_undetermined', missing: ['lifespan_rule'] },
      ],
    });
  });

  it('H6 ne change pas : un type non EPI sans liste démarre autorisé', async () => {
    const type = await createType({ isPpe: false, code: 'LUG', name: 'Luge' });
    expect(type.checklistMissing).toBe(false);
    const model = await createModel({ typeId: type.id });
    const eq = await createUnit(model.id);
    expect(eq.safetyStatus).toEqual({ status: 'authorized' });
    expect(eq.verdict.usable).toBe(true);
  });

  it('les composants de la dégaine, contrôlés avec elle, ne sont pas concernés (H27)', async () => {
    const types = EquipmentTypeListSchema.parse((await get(ROUTES.equipmentTypes)).json);
    expect(types.filter((t) => t.checklistMissing)).toEqual([]);
  });
});

describe('Décision du club du 06/12 : les sites qui prêtent (RM-03 restreint, H119)', () => {
  it('chaque site dit s’il prête : Aplemont et Louis Blanc', async () => {
    const sites = SiteListSchema.parse((await get(ROUTES.sites)).json);
    expect(sites.filter((s) => s.lendsEquipment).map((s) => s.name)).toEqual([
      'Aplemont',
      'Louis Blanc',
    ]);
  });

  it.each([undefined, 'personal', 'official_outing'] as const)(
    'une corde de Gonneville-la-Mallet, prêt %s : utilisable, « Ce site ne prête pas »',
    async (loanKind) => {
      const query = loanKind ? `?loanKind=${loanKind}` : '';
      const { json } = await get(`${route(ROUTES.scan, { code: 'COR-00264' })}${query}`);
      const { equipment, actions } = ScanResponseSchema.parse(json);
      expect(equipment.verdict).toMatchObject({ usable: true, loanable: false });
      expect(equipment.verdict.loanBlockers).toContainEqual({ kind: 'site_not_lending' });
      expect(actions).not.toContain('loan');
    },
  );
});

describe('Décision du 06/12 : la marge avant une sortie par modèle (H120)', () => {
  // La sortie initiation (H114) réserve tous les baudriers prêtables d'Aplemont, du J+7 au J+8.
  const harness = () =>
    store.dataset.equipment.find(
      (e) =>
        e.siteId === site('Aplemont').id &&
        store.dataset.models.find((m) => m.id === e.modelId)?.typeId ===
          store.dataset.types.find((t) => t.code === 'BAU')?.id &&
        store.verdictOf(e, 'personal').loanable,
    );

  async function warnings(dueInDays: number) {
    const eq = harness();
    if (!eq) throw new Error('baudrier');
    const { json } = await send(
      'POST',
      ROUTES.loanPreview,
      { equipmentIds: [eq.id], dueOn: addDays(today, dueInDays) },
      null,
    );
    return LoanPreviewSchema.parse(json).reservationWarnings.length;
  }

  it.each([
    // marge du modèle, retour (jours), avertissement
    [undefined, 6, 0],
    [1, 6, 1],
    [0, 6, 0],
    [undefined, 7, 1],
  ])('modèle %s, retour dans %i jours : %i avertissement', async (margin, due, expected) => {
    const eq = harness();
    const models = store.dataset.models as unknown as { id: string; outingMarginDays?: number }[];
    const model = models.find((m) => m.id === eq?.modelId);
    if (!model) throw new Error('modèle');
    if (margin === undefined) delete model.outingMarginDays;
    else model.outingMarginDays = margin;
    expect(await warnings(due)).toBe(expected);
  });
});

describe('Demande du club du 06/12 : l’emprunteur sur la ligne de l’inventaire (H121)', () => {
  async function line(code: string) {
    const { json } = await get(`${ROUTES.equipmentList}?q=${code}`);
    return EquipmentPageSchema.parse(json).items.find((i) => i.code === code);
  }

  it('avec borrower.read : « P. Nom » de l’emprunt en cours (S6, Hugo Lambert)', async () => {
    expect(await line('RAQ-00213')).toMatchObject({
      availability: 'on_loan',
      loanBorrowerShortName: 'H. Lambert',
    });
  });

  it('sans borrower.read (section 7, minimisation) : rien', async () => {
    asUser('J. Durand');
    expect((await line('RAQ-00213'))?.loanBorrowerShortName).toBeUndefined();
  });

  it('un équipement disponible n’a pas d’emprunteur', async () => {
    expect((await line('BAU-00001'))?.loanBorrowerShortName).toBeUndefined();
  });
});

describe('Demande du club du 06/12 : compléter une fiche « À compléter » (H124)', () => {
  // S11 : BAU-00003, importé sans date de fabrication.
  const detail = async () =>
    ScanResponseSchema.parse((await get(route(ROUTES.scan, { code: 'BAU-00003' }))).json).equipment;

  it('avec equipment.write, la fiche dit ce qui se complète ; sans, rien', async () => {
    expect((await detail()).completion).toEqual({ fields: ['manufacture_date'] });
    asUser('J. Durand');
    expect((await detail()).completion).toBeUndefined();
  });

  it('la date au mois près, la date limite recalculée, une « Modification » au journal', async () => {
    const before = await detail();
    const { status, json } = await send('PATCH', route(ROUTES.equipment, { id: before.id }), {
      version: before.version,
      manufacturedOn: '2019-03-01',
      manufacturedOnPrecision: 'month',
    });
    expect(status).toBe(200);
    const { equipment, events } = EquipmentCompletedSchema.parse(json);
    expect(equipment).toMatchObject({
      manufacturedOn: '2019-03-01',
      manufacturedOnPrecision: 'month',
      version: before.version + 1,
      endOfLife: { kind: 'known', date: '2029-03-01', earliestAssumed: 'month' },
    });
    expect(equipment.completion).toBeUndefined();
    expect(equipment.verdict.title).not.toBe('to_complete');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ eventType: 'updated', reason: 'Fiche complétée' });
    // L'historique le dit, avec la date à sa précision et la date limite avant → après.
    const page = EventPageSchema.parse(
      (await get(route(ROUTES.equipmentEvents, { id: before.id }))).json,
    );
    expect(page.items[0]?.summary).toBe(
      'Date de fabrication : 03/2019. Date limite : indéterminée → 01/03/2029.',
    );
  });

  it.each([
    ['une version périmée', { version: 99 }, 409, 'equipment.version_conflict'],
    [
      'une date dans le futur',
      { manufacturedOn: '2027-01-01' },
      422,
      'equipment.manufactured_in_future',
    ],
    [
      'une date qui ne manque pas',
      { firstUsedOn: '2020-01-01', firstUsedOnPrecision: 'day' },
      422,
      'equipment.not_to_complete',
    ],
    ['sans précision', { manufacturedOnPrecision: undefined }, 400, 'request.invalid'],
  ])('refus : %s, rien n’est écrit', async (_label, over, status, code) => {
    const eq = await detail();
    const before = written();
    const { status: got, json } = await send('PATCH', route(ROUTES.equipment, { id: eq.id }), {
      version: eq.version,
      manufacturedOn: '2019-03-01',
      manufacturedOnPrecision: 'month',
      ...over,
    });
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(written()).toEqual(before);
  });
});

describe('[VALIDÉ le 07/12] RM-34 : une fin de vie levée par une modification de date', () => {
  const row = (code: string) => {
    const eq = store.dataset.equipment.find((e) => e.internalCode === code);
    if (!eq) throw new Error(code);
    return eq;
  };
  const complete = async (code: string, manufacturedOn: string) => {
    const eq = row(code);
    return send('PATCH', route(ROUTES.equipment, { id: eq.id }), {
      version: eq.version,
      manufacturedOn,
      manufacturedOnPrecision: 'month',
    });
  };

  it('compléter une fiche « À compléter » n’est pas concerné : le statut enregistré reste', async () => {
    // S11 : BAU-00003, date limite inconnue, jamais une fin de vie.
    const recorded = row('BAU-00003').safetyStatus;
    const { status, json } = await complete('BAU-00003', '2019-03-01');
    expect(status).toBe(200);
    const { events } = EquipmentCompletedSchema.parse(json);
    expect(events.map((e) => e.eventType)).toEqual(['updated']);
    expect(row('BAU-00003').safetyStatus).toBe(recorded);
  });

  it('une fin de vie levée : « à contrôler » et son motif, dans la même opération', async () => {
    // S4 : la dégaine DEG-00047, autorisée. Sa date limite gardée en cache est une fin de vie,
    // comme après une règle de durée de vie modifiée depuis ; un de ses composants est à compléter.
    const set = row('DEG-00047');
    expect(set.safetyStatus).toBe('authorized');
    const component = store.dataset.equipment.find((e) => e.parentEquipmentId === set.id);
    if (!component) throw new Error('composant');
    Reflect.deleteProperty(component, 'manufacturedOn');
    component.endOfLife = { kind: 'undetermined', missing: ['manufacture_date'] };
    set.endOfLife = { kind: 'known', date: isoDate('2026-01-01'), boundBy: 'component' };
    const before = written();

    const { status, json } = await complete(component.internalCode, '2025-06-01');
    expect(status).toBe(200);
    const { events } = EquipmentCompletedSchema.parse(json);
    // La « Modification » du composant, puis RM-34 sur l'ensemble.
    expect(events.map((e) => [e.eventType, e.reason])).toEqual([
      ['updated', 'Fiche complétée'],
      ['end_of_life_recalculated', 'Fin de vie levée par une modification de date'],
    ]);
    expect(written().events).toBe(before.events + 2);
    // Jamais « autorisé » directement : le statut enregistré est « à contrôler ».
    expect(set.safetyStatus).toBe('to_inspect');
    const fiche = ScanResponseSchema.parse(
      (await get(route(ROUTES.scan, { code: 'DEG-00047' }))).json,
    ).equipment;
    // La date limite recalculée n'est plus dépassée.
    expect(fiche.endOfLife.kind === 'known' && fiche.endOfLife.date > today).toBe(true);
    expect(fiche.safetyStatus).toEqual({ status: 'to_inspect' });
    expect(fiche.verdict.title).toBe('to_inspect');
    // L'historique de l'ensemble le dit, avec la date limite et le statut, avant et après.
    const page = EventPageSchema.parse(
      (await get(route(ROUTES.equipmentEvents, { id: set.id }))).json,
    );
    expect(page.items[0]).toMatchObject({
      eventType: 'end_of_life_recalculated',
      reason: 'Fin de vie levée par une modification de date',
    });
    expect(page.items[0]?.summary).toMatch(
      /^Date limite : 01\/01\/2026 → .+\. Autorisé → À contrôler\.$/,
    );
  });
});

describe('[VALIDÉ le 07/12] le statut de sécurité effectif, jamais plus permissif que le verdict', () => {
  it.each([
    // V7 : Fin de vie, statut enregistré Autorisé.
    ['BAU-00002', { status: 'not_authorized', reason: 'end_of_life' }],
    // S11 : date de fabrication inconnue.
    ['BAU-00003', { status: 'not_authorized', reason: 'end_of_life_unknown' }],
    // V8 : un mousqueton de la dégaine est immobilisé.
    ['DEG-00063', { status: 'not_authorized', reason: 'component_unusable' }],
    // S1 : échéance de contrôle dépassée.
    ['BAU-00011', { status: 'to_inspect' }],
    // V2 : Prêtable.
    ['BAU-00001', { status: 'authorized' }],
    // S5 : immobilisé par une personne.
    ['DEG-00059', { status: 'immobilized' }],
  ])('%s, sur la fiche et sur la ligne de l’inventaire', async (code, expected) => {
    const { json } = await get(route(ROUTES.scan, { code }));
    expect(ScanResponseSchema.parse(json).equipment.safetyStatus).toEqual(expected);
    const page = EquipmentPageSchema.parse((await get(`${ROUTES.equipmentList}?q=${code}`)).json);
    expect(page.items.find((i) => i.code === code)?.safetyStatus).toEqual(expected);
  });

  it('le filtre Statut suit le statut effectif, « Non autorisé » compris', async () => {
    const codes = async (query: string) =>
      EquipmentPageSchema.parse(
        (await get(`${ROUTES.equipmentList}?${query}&limit=200`)).json,
      ).items.map((i) => i.code);
    const notAuthorized = await codes('safetyStatus=not_authorized');
    expect(notAuthorized).toEqual(expect.arrayContaining(['BAU-00002', 'BAU-00003', 'DEG-00063']));
    // Le statut enregistré Autorisé ne suffit plus : un équipement en fin de vie n'y est pas.
    const authorized = await codes('safetyStatus=authorized');
    expect(authorized).toContain('BAU-00001');
    expect(authorized).not.toContain('BAU-00002');
    expect(authorized).not.toContain('BAU-00011');
    // Chaque ligne a le statut qu'on a demandé.
    const page = EquipmentPageSchema.parse(
      (await get(`${ROUTES.equipmentList}?safetyStatus=not_authorized,to_inspect&limit=200`)).json,
    );
    for (const item of page.items) {
      expect(['not_authorized', 'to_inspect'], item.code).toContain(item.safetyStatus.status);
    }
  });
});

describe('[PROPOSITION du 07/12, H126] proposer le rebut d’un équipement en Fin de vie', () => {
  const scan = async (code: string) =>
    ScanResponseSchema.parse((await get(route(ROUTES.scan, { code }))).json);

  it('l’action est proposée en Fin de vie, avec disposal.propose seulement', async () => {
    expect((await scan('BAU-00002')).actions).toContain('propose_disposal');
    expect((await scan('BAU-00001')).actions).not.toContain('propose_disposal');
    asUser('J. Durand');
    expect((await scan('BAU-00002')).actions).not.toContain('propose_disposal');
  });

  it('le rebut proposé, sans anomalie, attend un administrateur (RM-06)', async () => {
    const eq = byCode('BAU-00002');
    const { status, json } = await send('POST', ROUTES.disposals, {
      equipmentId: eq.id,
      reason: 'Date limite dépassée',
    });
    expect(status).toBe(201);
    const { disposal, equipment, events } = DisposalDecidedSchema.parse(json);
    expect(disposal).toMatchObject({
      status: 'proposed',
      code: 'BAU-00002',
      reason: 'Date limite dépassée',
    });
    expect(disposal.anomaly).toBeUndefined();
    expect(events.map((e) => e.eventType)).toEqual(['disposal_proposed']);
    // Le statut enregistré ne change pas jusqu'à la validation ; l'effectif reste « Non autorisé ».
    expect(byCode('BAU-00002').safetyStatus).toBe('authorized');
    expect(equipment.safetyStatus).toEqual({ status: 'not_authorized', reason: 'end_of_life' });
    expect((await scan('BAU-00002')).actions).not.toContain('propose_disposal');
  });

  it.each([
    ['un équipement qui n’est pas en fin de vie', 'BAU-00001', 422, 'disposal.not_end_of_life'],
    ['un motif vide', 'BAU-00002', 400, 'request.invalid'],
  ])('refus : %s', async (_label, code, status, problem) => {
    const before = written();
    const { status: got, json } = await send('POST', ROUTES.disposals, {
      equipmentId: byCode(code).id,
      reason: problem === 'request.invalid' ? ' ' : 'Motif',
    });
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(problem);
    expect(written()).toEqual(before);
  });
});

describe('[PROPOSITION du 07/12] la modalité d’emprunt : type, modèle, puis équipement', () => {
  const scan = async (code: string, loanKind?: 'personal' | 'official_outing') =>
    ScanResponseSchema.parse(
      (await get(`${route(ROUTES.scan, { code })}${loanKind ? `?loanKind=${loanKind}` : ''}`)).json,
    ).equipment;
  const patch = async (code: string, loanMode: string | null) => {
    const eq = await scan(code);
    const { status, json } = await send('PATCH', route(ROUTES.equipment, { id: eq.id }), {
      version: eq.version,
      loanMode,
    });
    expect(status, JSON.stringify(json)).toBe(200);
    return EquipmentCompletedSchema.parse(json).equipment;
  };

  it('un type sans modalité : ses modèles et ses équipements sont non empruntables', async () => {
    const type = await createType({ loanMode: undefined, isPpe: false });
    expect(type.loanMode).toBeUndefined();
    const model = await createModel({ typeId: type.id });
    expect(model.loanMode).toBe('not_loanable');
    const unit = await createUnit(model.id);
    expect(unit).toMatchObject({ loanMode: 'not_loanable', modelLoanMode: 'not_loanable' });
    expect(unit.loanModeOverride).toBeUndefined();
    expect(unit.verdict.loanable).toBe(false);
  });

  it.each([
    // modalité choisie à la création, prêt demandé, prêtable
    [undefined, 'personal', true],
    ['official_outing', 'personal', false],
    ['official_outing', 'official_outing', true],
    ['not_loanable', 'official_outing', false],
    ['personal_allowed', 'personal', true],
  ] as const)('création avec %s : prêt %s → prêtable %s', async (loanMode, loanKind, loanable) => {
    // Un baudrier : sortie perso autorisée par son type.
    const model = store.dataset.models.find(
      (m) =>
        m.typeId === store.dataset.types.find((t) => t.code === 'BAU')?.id && !m.loanModeOverride,
    );
    if (!model) throw new Error('modèle de baudrier');
    const { status, json } = await send('POST', ROUTES.equipmentList, {
      modelId: model.id,
      serialMissingReason: 'not_provided',
      manufacturedOn: '2026-03-01',
      manufacturedOnPrecision: 'month',
      siteId: site('Aplemont').id,
      ...(loanMode ? { loanMode } : {}),
    });
    expect(status).toBe(201);
    const created = EquipmentCreatedSchema.parse(json).equipment;
    expect(created.modelLoanMode).toBe('personal_allowed');
    expect(created.loanMode).toBe(loanMode ?? 'personal_allowed');
    expect(created.loanModeOverride).toBe(loanMode);
    // Un baudrier neuf est à contrôler : on le dit autorisé pour lire la seule modalité.
    byCode(created.code).safetyStatus = 'authorized';
    byCode(created.code).nextInspectionDueOn = addDays(today, 100);
    expect((await scan(created.code, loanKind)).verdict.loanable).toBe(loanable);
  });

  it('« Compléter la fiche » : la modalité de l’équipement, puis « comme le modèle »', async () => {
    // S11 : BAU-00003, baudrier, sortie perso autorisée par son type.
    const before = await scan('BAU-00003');
    expect(before).toMatchObject({
      loanMode: 'personal_allowed',
      modelLoanMode: 'personal_allowed',
    });
    const changed = await patch('BAU-00003', 'not_loanable');
    expect(changed).toMatchObject({ loanMode: 'not_loanable', loanModeOverride: 'not_loanable' });
    // La date manque toujours : la fiche reste à compléter.
    expect(changed.completion).toEqual({ fields: ['manufacture_date'] });
    const back = await patch('BAU-00003', null);
    expect(back.loanMode).toBe('personal_allowed');
    expect(back.loanModeOverride).toBeUndefined();
    const page = EventPageSchema.parse(
      (await get(route(ROUTES.equipmentEvents, { id: before.id }))).json,
    );
    // L'espace avant les deux-points est insécable (design system, Rédaction).
    expect(page.items.slice(0, 2).map((e) => e.summary?.replace(/\s/gu, ' '))).toEqual([
      "Modalité d'emprunt : Non empruntable → Sortie perso autorisée, comme le modèle.",
      "Modalité d'emprunt : Sortie perso autorisée → Non empruntable.",
    ]);
  });

  it('la disponibilité des sorties suit la modalité de l’équipement', async () => {
    const v2 = byCode('BAU-00001');
    const query = { startOn: addDays(today, 20), endOn: addDays(today, 21) };
    const loanable = () =>
      store
        .availability(query)
        .items.find((i) => i.siteId === v2.siteId && i.typeName === 'Baudrier')?.loanable ?? 0;
    const before = loanable();
    expect((await scan('BAU-00001', 'official_outing')).verdict.loanable).toBe(true);
    await patch('BAU-00001', 'not_loanable');
    expect(loanable()).toBe(before - 1);
    expect((await scan('BAU-00001', 'official_outing')).verdict.loanable).toBe(false);
    await patch('BAU-00001', null);
    expect(loanable()).toBe(before);
  });
});
