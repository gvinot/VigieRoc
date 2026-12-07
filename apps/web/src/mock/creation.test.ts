/**
 * INV-03 · Créer un équipement sur l'API simulée : un modèle du catalogue, l'identifiant (D-24),
 * le n° de série (RM-11), la date de fabrication au mois près (RM-32) ou inconnue (RM-08), le
 * statut de départ (RM-26), l'événement « création », les droits et la clé d'idempotence. Tests
 * par tables de cas.
 */
import {
  EquipmentCreatedSchema,
  EquipmentPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  ModelListSchema,
  ProblemSchema,
  ROUTES,
  SerialDuplicateProblemSchema,
} from '@app/contracts';
import { isoDate, nextInternalCode } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-03');
const now = new Date('2026-12-03T10:15:00.000Z');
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

/** Le premier modèle du catalogue pour ce code de type. */
function modelOf(typeCode: string) {
  const type = store.dataset.types.find((t) => t.code === typeCode);
  const model = store.dataset.models.find((m) => m.typeId === type?.id);
  if (!model) throw new Error(typeCode);
  return model;
}
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s;
};
const locationOf = (siteName: string) =>
  store.dataset.locations.find((l) => l.siteId === site(siteName).id);

/** Un baudrier d'Aplemont, fabriqué en mars 2026, n° de série fourni. */
function body(over: Record<string, unknown> = {}) {
  return {
    modelId: modelOf('BAU').id,
    serialNumber: 'NOUVEAU-0001',
    manufacturedOn: '2026-03-01',
    manufacturedOnPrecision: 'month',
    siteId: site('Aplemont').id,
    locationId: locationOf('Aplemont')?.id,
    ...over,
  };
}

let keyCounter = 0;
const newKey = () => `01938bbb-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(input: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${ROUTES.equipmentList}`, {
    method: 'POST',
    body: JSON.stringify(input),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}

async function create(input: unknown = body()) {
  const { status, json } = await post(input);
  expect(status).toBe(201);
  return EquipmentCreatedSchema.parse(json);
}

const codes = () => store.dataset.equipment.map((e) => e.internalCode);
const written = () => ({
  equipment: store.dataset.equipment.length,
  events: store.dataset.events.length,
});

describe('Le catalogue : GET /v1/models', () => {
  it('chaque modèle, avec son fabricant et son type ; les ensembles sont signalés', async () => {
    const response = await fetch(`${BASE}${ROUTES.models}`);
    const models = ModelListSchema.parse(await response.json());
    expect(models).toHaveLength(store.dataset.models.length);
    const harness = models.find((m) => m.id === modelOf('BAU').id);
    expect(harness).toMatchObject({
      typeName: 'Baudrier',
      manufacturerName: 'Fabricant A',
      isSet: false,
    });
    expect(models.find((m) => m.id === modelOf('DEG').id)?.isSet).toBe(true);
  });
});

describe('Création : POST /v1/equipment', () => {
  it('D-24 : le numéro suit le plus grand du parc ; le code ne prend que celui du type', async () => {
    const expected = nextInternalCode('BAU', codes());
    const { equipment } = await create();
    expect(equipment.code).toBe(expected);
    const next = nextInternalCode('DVA', codes());
    const again = await create(body({ modelId: modelOf('DVA').id, serialNumber: 'NOUVEAU-0002' }));
    expect(again.equipment.code).toBe(next);
  });

  it.each([
    ['BAU', 'to_inspect', 'to_inspect'],
    // H6 : un type sans modèle de contrôle démarre autorisé.
    ['DVA', 'authorized', 'loanable'],
  ] as const)('RM-26 : un %s démarre %s, verdict %s', async (typeCode, status, verdict) => {
    const { equipment } = await create(body({ modelId: modelOf(typeCode).id }));
    expect(equipment.safetyStatus).toEqual({ status });
    expect(equipment.verdict.title).toBe(verdict);
    expect(equipment.availability).toBe('available');
  });

  it('l’événement « création », par la personne connectée ; rien d’autre sans mise en service', async () => {
    const { equipment, events } = await create();
    expect(events.map((e) => e.eventType)).toEqual(['created']);
    expect(events[0]).toMatchObject({
      equipmentId: equipment.id,
      actor: { displayName: 'A. Roux' },
    });
    expect(store.dataset.events.at(-1)?.eventType).toBe('created');
  });

  it.each([
    [{}, 'never_used', undefined, ['created']],
    [{ firstUsedOn: '2026-11-15' }, 'in_service', '2026-11-15', ['created', 'put_into_service']],
  ] as const)('mise en service %o → %s', async (over, status, on, types) => {
    const { equipment, events } = await create(body(over));
    expect(equipment.firstUseStatus).toBe(status);
    expect(equipment.firstUsedOn).toBe(on);
    expect(events.map((e) => e.eventType)).toEqual(types);
  });

  it('mise en service au mois près (05/12) : le 1er du mois, avec sa précision ; le mois en cours est accepté', async () => {
    const { equipment, events } = await create(
      body({ firstUsedOn: '2026-12-01', firstUsedOnPrecision: 'month' }),
    );
    expect(equipment.firstUseStatus).toBe('in_service');
    expect(equipment.firstUsedOn).toBe('2026-12-01');
    expect(equipment.firstUsedOnPrecision).toBe('month');
    expect(events.map((e) => e.eventType)).toEqual(['created', 'put_into_service']);
  });

  it('RM-32 : fabrication au mois près, gardée avec sa précision', async () => {
    const { equipment } = await create();
    expect(equipment.manufacturedOn).toBe('2026-03-01');
    expect(equipment.manufacturedOnPrecision).toBe('month');
    expect(equipment.endOfLife.kind).toBe('known');
  });

  it('RM-08 : fabrication inconnue, date limite indéterminée et fiche à compléter', async () => {
    const { equipment } = await create(
      body({ manufacturedOn: undefined, manufacturedOnPrecision: undefined }),
    );
    expect(equipment.endOfLife.kind).toBe('undetermined');
    expect(equipment.alerts).toContain('record_incomplete');
  });

  it('RM-11 : n° non fourni, accepté avec son motif', async () => {
    const { equipment } = await create(
      body({ serialNumber: undefined, serialMissingReason: 'not_provided' }),
    );
    expect(equipment.serialNumber).toBeUndefined();
    expect(equipment.serialMissingReason).toBe('not_provided');
  });

  it('RM-11 : un n° déjà porté chez le même fabricant est refusé, et rien n’est écrit', async () => {
    const existing = store.dataset.equipment.find(
      (e) => e.serialNumber !== undefined && e.manufacturerId === modelOf('BAU').manufacturerId,
    );
    if (!existing?.serialNumber) throw new Error('aucun n° de série chez ce fabricant');
    const before = written();
    const { status, json } = await post(body({ serialNumber: ` ${existing.serialNumber} ` }));
    expect(status).toBe(409);
    const problem = SerialDuplicateProblemSchema.parse(json);
    expect(problem).toMatchObject({
      code: 'equipment.serial_duplicate',
      existingCode: existing.internalCode,
    });
    expect(written()).toEqual(before);
  });

  it('RM-11 : le même n° chez un autre fabricant est accepté', async () => {
    const other = store.dataset.equipment.find(
      (e) => e.serialNumber !== undefined && e.manufacturerId !== modelOf('BAU').manufacturerId,
    );
    if (!other?.serialNumber) throw new Error('aucun n° chez un autre fabricant');
    await create(body({ serialNumber: other.serialNumber }));
  });

  it('l’équipement créé entre dans l’inventaire et l’accueil', async () => {
    const before = store.dashboardSummary({}).inService;
    const { equipment } = await create();
    const response = await fetch(`${BASE}${ROUTES.equipmentList}?q=${equipment.code}`);
    const page = EquipmentPageSchema.parse(await response.json());
    expect(page.items.map((i) => i.code)).toEqual([equipment.code]);
    expect(store.dashboardSummary({}).inService).toBe(before + 1);
  });
});

describe('Refus : rien n’est écrit', () => {
  it.each([
    [
      'fabrication dans le futur',
      body({ manufacturedOn: '2027-01-01' }),
      422,
      'equipment.manufactured_in_future',
    ],
    [
      'mise en service dans le futur',
      body({ firstUsedOn: '2026-12-04' }),
      422,
      'equipment.first_use_in_future',
    ],
    [
      'mise en service au mois près, le mois prochain',
      body({ firstUsedOn: '2027-01-01', firstUsedOnPrecision: 'month' }),
      422,
      'equipment.first_use_in_future',
    ],
    [
      'précision de mise en service sans date',
      body({ firstUsedOnPrecision: 'month' }),
      400,
      'request.invalid',
    ],
    [
      'achat dans le futur',
      body({ purchasedOn: '2026-12-04' }),
      422,
      'equipment.purchased_in_future',
    ],
    [
      'modèle inconnu',
      body({ modelId: '01938bbb-0000-7000-8000-ffffffffffff' }),
      404,
      'model.not_found',
    ],
    [
      'site inconnu',
      body({ siteId: '01938bbb-0000-7000-8000-ffffffffffff', locationId: undefined }),
      404,
      'site.not_found',
    ],
    [
      'emplacement d’un autre site',
      body({ locationId: locationOf('Louis Blanc')?.id }),
      422,
      'equipment.location_not_in_site',
    ],
    [
      'un ensemble, comme la dégaine',
      body({ modelId: modelOf('DEG').id }),
      422,
      'equipment.model_is_set',
    ],
    ['ni n° ni motif', body({ serialNumber: undefined }), 400, 'request.invalid'],
  ])('%s', async (_case, input, status, code) => {
    const before = written();
    const result = await post(input);
    expect(result.status).toBe(status);
    expect(ProblemSchema.parse(result.json).code).toBe(code);
    expect(written()).toEqual(before);
  });

  it.each([
    ['J. Durand', 403],
    ['A. Leroy', 201],
    ['A. Roux', 201],
    // Validé le 07/12 : l'encadrant ne crée pas d'équipement, le président non plus.
    ['C. Martin', 403],
    ['M. Garnier', 403],
    ['B. Morel', 403],
  ] as const)('equipment.write : %s → %i', async (name, status) => {
    asUser(name);
    expect((await post(body())).status).toBe(status);
  });
});

describe('Envoi répété : clé d’idempotence (phase D)', () => {
  it('même clé, même corps : même réponse, un seul équipement', async () => {
    const key = newKey();
    const first = await post(body(), key);
    const before = written();
    const second = await post(body(), key);
    expect(second).toEqual(first);
    expect(written()).toEqual(before);
  });

  it('« Créer un autre, identique » : nouvelle clé, autre n° de série, autre équipement', async () => {
    const a = await create(body({ serialNumber: 'NOUVEAU-0010' }));
    const b = await create(body({ serialNumber: 'NOUVEAU-0011' }));
    expect(b.equipment.code).not.toBe(a.equipment.code);
  });

  it.each([
    [null, 'idempotency.key_missing'],
    ['pas-un-uuid', 'idempotency.key_invalid'],
  ])('clé %s : refusé', async (key, code) => {
    const { status, json } = await post(body(), key);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe(code);
  });
});
