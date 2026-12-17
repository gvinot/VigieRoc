/**
 * Décisions du 12/12 et du 16/12, sur l'API simulée (branche `f1/modifier-equipement`) :
 * « Modifier l'équipement » et RM-34 ([VALIDÉ le 07/12], H129), la durée de vie d'un type créé sur
 * téléphone ([HYPOTHÈSE H217]), la quantité à la création (décision du 12/12), le mouvement depuis
 * la fiche (OPS-10) et les équipements à rendre d'une sortie (Q94, [HYPOTHÈSE H219]).
 */
import {
  EquipmentBatchCreatedSchema,
  EquipmentCreatedSchema,
  EquipmentPageSchema,
  EquipmentTypeCreatedSchema,
  EquipmentTypeListSchema,
  EquipmentUpdatedSchema,
  EventPageSchema,
  HandoverPreviewSchema,
  InspectionsDueSchema,
  ReturnPreviewSchema,
  IDEMPOTENCY_KEY_HEADER,
  ModelCreatedSchema,
  MovementRecordedSchema,
  OutingSchema,
  PersonalReservationSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  TypeLifespanCreatedSchema,
  route,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-16');
const now = new Date('2026-12-16T10:15:00.000Z');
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
const newKey = () => `01938ddd-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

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
const code = (json: unknown) => ProblemSchema.parse(json).code;

const row = (internalCode: string) => {
  const eq = store.dataset.equipment.find((e) => e.internalCode === internalCode);
  if (!eq) throw new Error(internalCode);
  return eq;
};
const fiche = async (internalCode: string) =>
  ScanResponseSchema.parse((await get(route(ROUTES.scan, { code: internalCode }))).json);
const patch = (internalCode: string, body: Record<string, unknown>) => {
  const eq = row(internalCode);
  return send('PATCH', route(ROUTES.equipment, { id: eq.id }), { version: eq.version, ...body });
};
/** Le journal, phrases aux espaces ordinaires : l'API met une espace insécable avant « : ». */
const history = async (internalCode: string) =>
  EventPageSchema.parse(
    (await get(route(ROUTES.equipmentEvents, { id: row(internalCode).id }))).json,
  ).items.map((e) => ({ ...e, summary: e.summary?.replace(/[\u00a0\u202f]/g, ' ') }));
const written = () => ({
  equipment: store.dataset.equipment.length,
  events: store.dataset.events.length,
  rules: store.dataset.lifespanRules.length,
});
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s;
};
const model = (name: string) => {
  const m = store.dataset.models.find((x) => x.name === name);
  if (!m) throw new Error(name);
  return m;
};

describe('Modifier l’équipement : chaque champ, avant et après, au journal', () => {
  it('l’action « edit » avec equipment.write seulement, jamais sur un rebuté', async () => {
    expect((await fiche('BAU-00001')).actions).toContain('edit');
    const disposed = store.dataset.equipment.find((e) => e.safetyStatus === 'disposed');
    if (!disposed) throw new Error('rebuté');
    expect((await fiche(disposed.internalCode)).actions).not.toContain('edit');
    asUser('C. Martin');
    expect((await fiche('BAU-00001')).actions).not.toContain('edit');
  });

  it('nom interne, n° de série, modèle, dates et modalité : un événement « Modification »', async () => {
    const before = row('BAU-00001');
    const { status, json } = await patch('BAU-00001', {
      internalName: 'Baudrier rouge du mur',
      serialNumber: 'ZZ-0001',
      modelId: model('Baudrier réglable, taille L').id,
      purchasedOn: '2024-05-10',
      loanMode: 'official_outing',
    });
    expect(status).toBe(200);
    const { equipment, events } = EquipmentUpdatedSchema.parse(json);
    expect(equipment).toMatchObject({
      internalName: 'Baudrier rouge du mur',
      serialNumber: 'ZZ-0001',
      modelName: 'Baudrier réglable, taille L',
      purchasedOn: '2024-05-10',
      loanModeOverride: 'official_outing',
      version: before.version + 1,
    });
    expect(events.map((e) => e.eventType)).toEqual(['updated']);
    const [line] = await history('BAU-00001');
    expect(line?.eventType).toBe('updated');
    expect(line?.summary).toContain('Nom interne : Baudrier rouge du mur.');
    expect(line?.summary).toContain(`N° de série : ${before.serialNumber ?? ''} → ZZ-0001.`);
    expect(line?.summary).toContain(
      'Modèle : Baudrier réglable, taille M → Baudrier réglable, taille L.',
    );
    expect(line?.summary).toContain("Modalité d'emprunt");
  });

  it('une seconde modification garde la première : l’historique ne s’écrase pas', async () => {
    await patch('BAU-00001', { internalName: 'Premier nom' });
    await patch('BAU-00001', { internalName: 'Second nom' });
    const summaries = (await history('BAU-00001'))
      .filter((e) => e.eventType === 'updated')
      .map((e) => e.summary);
    expect(summaries.slice(0, 2)).toEqual([
      'Nom interne : Premier nom → Second nom.',
      'Nom interne : Premier nom.',
    ]);
  });

  it('une date au mois ou à l’année, avec sa précision', async () => {
    const { json } = await patch('BAU-00001', {
      manufacturedOn: '2020-01-01',
      manufacturedOnPrecision: 'year',
    });
    const { equipment } = EquipmentUpdatedSchema.parse(json);
    expect(equipment).toMatchObject({
      manufacturedOn: '2020-01-01',
      manufacturedOnPrecision: 'year',
      endOfLife: { kind: 'known', date: '2030-01-01', earliestAssumed: 'year' },
    });
    expect((await history('BAU-00001'))[0]?.summary).toMatch(/^Date de fabrication : .+ → 2020\./);
  });

  it.each<[string, Record<string, unknown>, number, string]>([
    ['une version périmée', { version: 99, internalName: 'X' }, 409, 'equipment.version_conflict'],
    [
      'une date dans le futur',
      { manufacturedOn: '2027-01-01', manufacturedOnPrecision: 'day' },
      422,
      'equipment.manufactured_in_future',
    ],
    [
      'un modèle d’un autre type : l’identifiant garde son type',
      { modelId: 'casque' },
      422,
      'equipment.model_other_type',
    ],
    ['rien ne change', { purchasedOn: 'même' }, 422, 'equipment.no_change'],
    ['rien à modifier', {}, 400, 'request.invalid'],
    [
      'un n° de série et son motif ensemble',
      { serialNumber: 'A', serialMissingReason: 'to_enter' },
      400,
      'request.invalid',
    ],
  ])('refus : %s, rien n’est écrit', async (_label, over, status, problem) => {
    const eq = row('BAU-00001');
    const body = { ...over };
    if (body['modelId'] === 'casque')
      body['modelId'] = model("Casque d'escalade, taille unique").id;
    if (body['purchasedOn'] === 'même') body['purchasedOn'] = eq.purchasedOn ?? '2020-01-01';
    if (eq.purchasedOn === undefined && over['purchasedOn'] === 'même') {
      await patch('BAU-00001', { purchasedOn: '2020-01-01' });
    }
    const before = written();
    const { status: got, json } = await patch('BAU-00001', body);
    expect(got).toBe(status);
    expect(code(json)).toBe(problem);
    expect(written()).toEqual(before);
  });

  it('RM-11 : un n° de série en double chez le même fabricant est refusé, comme à la création', async () => {
    const other = store.dataset.equipment.find(
      (e) =>
        e.internalCode !== 'BAU-00001' &&
        e.manufacturerId === row('BAU-00001').manufacturerId &&
        e.serialNumber !== undefined,
    );
    if (!other?.serialNumber) throw new Error('n° de série');
    const before = written();
    const { status, json } = await patch('BAU-00001', { serialNumber: ` ${other.serialNumber} ` });
    expect(status).toBe(409);
    expect(ProblemSchema.loose().parse(json)).toMatchObject({
      code: 'equipment.serial_duplicate',
      existingCode: other.internalCode,
    });
    expect(written()).toEqual(before);
    // Son propre n° ne compte pas comme un doublon.
    const own = row('BAU-00001').serialNumber;
    if (own) expect((await patch('BAU-00001', { serialNumber: own })).status).toBe(422);
  });

  it('une mise en service déclarée sur un équipement jamais utilisé : « Mise en service » au journal', async () => {
    const never = store.dataset.equipment.find(
      (e) =>
        e.firstUseStatus === 'never_used' &&
        e.safetyStatus !== 'disposed' &&
        e.parentEquipmentId === undefined,
    );
    if (!never) throw new Error('jamais utilisé');
    const { json } = await patch(never.internalCode, {
      firstUsedOn: '2026-11-01',
      firstUsedOnPrecision: 'month',
    });
    const { equipment, events } = EquipmentUpdatedSchema.parse(json);
    expect(equipment.firstUseStatus).toBe('in_service');
    expect(events.map((e) => e.eventType)).toEqual(['updated', 'put_into_service']);
  });
});

describe('[VALIDÉ le 16/12, Q97] Le nom interne : dans la ligne et dans la recherche', () => {
  const search = async (q: string) =>
    EquipmentPageSchema.parse(
      (await get(`${ROUTES.equipmentList}?${new URLSearchParams({ q, limit: '200' }).toString()}`))
        .json,
    ).items;

  it('la recherche le trouve, sans tenir compte des majuscules, et la ligne le porte', async () => {
    const target = store.dataset.equipment.find(
      (e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId,
    );
    if (!target) throw new Error('équipement');
    expect(await search('corde rouge du mur')).toEqual([]);
    expect((await patch(target.internalCode, { internalName: 'Corde rouge du mur' })).status).toBe(
      200,
    );
    const found = await search('rouge du MUR');
    expect(found.map((e) => e.code)).toEqual([target.internalCode]);
    expect(found[0]?.internalName).toBe('Corde rouge du mur');
  });

  it('pas unique : deux équipements du même nom sortent tous les deux', async () => {
    const [a, b] = store.dataset.equipment.filter(
      (e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId,
    );
    if (!a || !b) throw new Error('équipements');
    await patch(a.internalCode, { internalName: 'Sac du mur' });
    await patch(b.internalCode, { internalName: 'Sac du mur' });
    expect((await search('Sac du mur')).map((e) => e.code).sort()).toEqual(
      [a.internalCode, b.internalCode].sort(),
    );
  });
});

describe('[VALIDÉ le 16/12, Q104] Le nom interne ailleurs, et la recherche sans accents', () => {
  const search = async (q: string) =>
    EquipmentPageSchema.parse(
      (await get(`${ROUTES.equipmentList}?${new URLSearchParams({ q, limit: '200' }).toString()}`))
        .json,
    ).items.map((e) => e.code);
  const browsable = () =>
    store.dataset.equipment.filter((e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId);

  it('la recherche ignore les accents et la casse, pour le nom interne comme pour le reste', async () => {
    const [target] = browsable();
    if (!target) throw new Error('équipement');
    await patch(target.internalCode, { internalName: 'Corde de sécurité' });
    for (const q of ['securite', 'SÉCURITÉ', 'Securité', 'corde de secu']) {
      expect(await search(q)).toContain(target.internalCode);
    }
    // Le reste aussi : un type accentué se trouve sans accent.
    const typeNameOf = (e: { modelId: string }) => {
      const typeId = store.dataset.models.find((m) => m.id === e.modelId)?.typeId;
      return store.dataset.types.find((t) => t.id === typeId)?.name ?? '';
    };
    const accented = browsable().find((e) => /[à-ÿ]/i.test(typeNameOf(e)));
    if (!accented) throw new Error('type accentué');
    const typeName = typeNameOf(accented);
    const plain = typeName
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toUpperCase();
    expect(plain).not.toBe(typeName);
    expect(await search(plain)).toContain(accented.internalCode);
  });

  it('la file des contrôles porte le nom interne', async () => {
    asUser('A. Roux');
    const [first] = InspectionsDueSchema.parse((await get(ROUTES.inspectionsDue)).json).items;
    if (!first) throw new Error('contrôle à faire');
    await patch(first.code, { internalName: 'Baudrier du mur' });
    const due = InspectionsDueSchema.parse((await get(ROUTES.inspectionsDue)).json).items;
    expect(due.find((i) => i.code === first.code)?.internalName).toBe('Baudrier du mur');
    expect(due.filter((i) => i.code !== first.code).every((i) => !i.internalName)).toBe(true);
  });

  it('le retour et la remise portent le nom interne', async () => {
    const lent = store.dataset.loans
      .find((l) => l.status === 'open')
      ?.lines.find((l) => l.returnedOn === undefined);
    const lentCode =
      store.dataset.equipment.find((e) => e.id === lent?.equipmentId)?.internalCode ?? '';
    await patch(lentCode, { internalName: 'Corde rouge' });
    const returned = ReturnPreviewSchema.parse(
      (await send('POST', ROUTES.returnPreview, { codes: [lentCode] }, null)).json,
    );
    expect(returned.loans[0]?.returned[0]).toMatchObject({
      code: lentCode,
      internalName: 'Corde rouge',
    });

    const falaise = store.dataset.outings.find((o) => o.title === 'Sortie falaise');
    const free = browsable().find((e) => e.availability === 'available');
    if (!falaise || !free) throw new Error('sortie falaise');
    await patch(free.internalCode, { internalName: 'Dégaine verte' });
    const handover = HandoverPreviewSchema.parse(
      (
        await send(
          'POST',
          route(ROUTES.outingHandoverPreview, { id: falaise.id }),
          { codes: [free.internalCode] },
          null,
        )
      ).json,
    );
    expect(handover.items[0]).toMatchObject({
      code: free.internalCode,
      internalName: 'Dégaine verte',
    });
  });
});

describe('[VALIDÉ le 07/12] RM-34 : une date modifiée qui lève une fin de vie', () => {
  it('V7 : la fabrication corrigée, « à contrôler » et son motif dans la même opération', async () => {
    // V7 : BAU-00002, en Fin de vie, seule l'année de fabrication connue ; statut enregistré
    // autorisé.
    const eq = row('BAU-00002');
    expect(eq.safetyStatus).toBe('authorized');
    expect((await fiche('BAU-00002')).equipment.verdict.title).toBe('end_of_life');
    const { status, json } = await patch('BAU-00002', {
      manufacturedOn: '2024-03-01',
      manufacturedOnPrecision: 'month',
    });
    expect(status).toBe(200);
    const { equipment, events } = EquipmentUpdatedSchema.parse(json);
    expect(events.map((e) => [e.eventType, e.reason])).toEqual([
      ['updated', undefined],
      ['end_of_life_recalculated', 'Fin de vie levée par une modification de date'],
    ]);
    // Jamais « autorisé » directement (RM-04) : le statut enregistré passe « à contrôler ».
    expect(row('BAU-00002').safetyStatus).toBe('to_inspect');
    expect(equipment.safetyStatus).toEqual({ status: 'to_inspect' });
    expect(equipment.verdict.title).toBe('to_inspect');
    const [lifted] = await history('BAU-00002');
    expect(lifted?.summary).toMatch(/Autorisé → À contrôler\.$/);
  });

  it('une date qui laisse la fin de vie : le statut enregistré ne bouge pas', async () => {
    const { json } = await patch('BAU-00002', {
      manufacturedOn: '2014-06-01',
      manufacturedOnPrecision: 'month',
    });
    expect(EquipmentUpdatedSchema.parse(json).events.map((e) => e.eventType)).toEqual(['updated']);
    expect(row('BAU-00002').safetyStatus).toBe('authorized');
  });
});

describe('[HYPOTHÈSE H217] La durée de vie d’un type EPI créé sur téléphone', () => {
  /** Un type EPI créé sur téléphone, avec sa liste, un modèle et un équipement fabriqué en 2025. */
  const phoneType = async (typeExtra: Record<string, unknown> = {}) => {
    const checklist = store.dataset.inspectionTemplates[0];
    if (!checklist) throw new Error('liste');
    const category = store.dataset.categories[0];
    if (!category) throw new Error('catégorie');
    const { type } = EquipmentTypeCreatedSchema.parse(
      (
        await send('POST', ROUTES.equipmentTypes, {
          name: 'Piolet traction',
          categoryId: category.id,
          code: 'PTR',
          isPpe: true,
          loanMode: 'personal_allowed',
          inspectionTemplateId: checklist.id,
          ...typeExtra,
        })
      ).json,
    );
    const { model: created } = ModelCreatedSchema.parse(
      (
        await send('POST', ROUTES.models, {
          manufacturerName: 'Fabricant E',
          reference: 'PT-1',
          name: 'Piolet traction PT-1',
          typeId: type.id,
        })
      ).json,
    );
    const { equipment } = EquipmentCreatedSchema.parse(
      (
        await send('POST', ROUTES.equipmentList, {
          modelId: created.id,
          serialMissingReason: 'not_provided',
          manufacturedOn: '2025-03-01',
          manufacturedOnPrecision: 'month',
          siteId: site('Aplemont').id,
        })
      ).json,
    );
    return { type, equipment };
  };
  const types = async () => EquipmentTypeListSchema.parse((await get(ROUTES.equipmentTypes)).json);

  it('sans règle : « Non autorisé », date limite inconnue, et l’action sur la fiche', async () => {
    const { equipment } = await phoneType();
    expect(equipment.safetyStatus).toEqual({
      status: 'not_authorized',
      reason: 'end_of_life_unknown',
    });
    expect((await fiche(equipment.code)).actions).toContain('set_lifespan');
    // Sans equipment.write, pas d'action.
    asUser('C. Martin');
    expect((await fiche(equipment.code)).actions).not.toContain('set_lifespan');
    // Un type du jeu, qui a ses règles, ne la propose jamais.
    asUser('A. Roux');
    expect((await fiche('BAU-00001')).actions).not.toContain('set_lifespan');
  });

  it('les types qui prêtent leur durée de vie : les EPI aux règles unanimes', async () => {
    const list = await types();
    const byCode = (c: string) => list.find((t) => t.code === c);
    expect(byCode('BAU')?.referenceLifespan).toEqual({
      source: 'manufacturer',
      durations: { fromManufactureMonths: 120 },
    });
    expect(byCode('MOU')?.referenceLifespan).toEqual({
      source: 'manufacturer',
      durations: 'unlimited',
    });
    // Pas un EPI : rien à prêter.
    expect(byCode('DVA')?.referenceLifespan).toBeUndefined();
  });

  it('comme un type existant : la date limite de ses équipements recalculée, au journal', async () => {
    const { type, equipment } = await phoneType();
    const bau = (await types()).find((t) => t.code === 'BAU');
    if (!bau) throw new Error('BAU');
    const { status, json } = await send(
      'POST',
      route(ROUTES.equipmentTypeLifespan, { id: type.id }),
      { likeTypeId: bau.id },
    );
    expect(status).toBe(201);
    const created = TypeLifespanCreatedSchema.parse(json);
    expect(created.recalculated).toBe(1);
    expect(created.type.referenceLifespan).toEqual(bau.referenceLifespan);
    const after = await fiche(equipment.code);
    expect(after.equipment.endOfLife).toMatchObject({ kind: 'known', date: '2035-03-01' });
    // Le statut de départ (RM-26) reste : à contrôler jusqu'au contrôle de mise en service.
    expect(after.equipment.safetyStatus).toEqual({ status: 'to_inspect' });
    expect(after.actions).not.toContain('set_lifespan');
    const [line] = await history(equipment.code);
    expect(line).toMatchObject({
      eventType: 'end_of_life_recalculated',
      reason: 'Durée de vie donnée au type Piolet traction',
    });
    expect(line?.summary).toBe('Date limite : indéterminée → 01/03/2035.');
  });

  it('un nombre d’années d’après la notice du fabricant', async () => {
    const { type, equipment } = await phoneType();
    const { status } = await send('POST', route(ROUTES.equipmentTypeLifespan, { id: type.id }), {
      fromManufactureYears: 7,
      source: 'manufacturer_notice',
    });
    expect(status).toBe(201);
    expect((await fiche(equipment.code)).equipment.endOfLife).toMatchObject({
      kind: 'known',
      date: '2032-03-01',
    });
    const rule = store.dataset.lifespanRules.at(-1);
    expect(rule).toMatchObject({
      source: 'manufacturer',
      sourceLabel: 'Notice du fabricant, saisie sur téléphone',
      scope: { level: 'type', typeId: type.id },
      durations: { fromManufactureMonths: 84 },
      validFrom: today,
    });
  });

  it.each<[string, (typeId: string, bauId: string) => unknown, number, string]>([
    [
      'un type qui a déjà sa règle : sur ordinateur',
      (_t, bau) => ({ fromManufactureYears: 5, source: 'manufacturer_notice', typeId: bau }),
      409,
      'type.lifespan_present',
    ],
    [
      '0 an',
      () => ({ fromManufactureYears: 0, source: 'manufacturer_notice' }),
      400,
      'request.invalid',
    ],
    ['comme lui-même', (t) => ({ likeTypeId: t }), 422, 'type.lifespan_reference_missing'],
  ])('refus : %s, rien n’est écrit', async (_label, body, status, problem) => {
    const { type } = await phoneType();
    const bau = (await types()).find((t) => t.code === 'BAU');
    if (!bau) throw new Error('BAU');
    const { typeId, ...rest } = body(type.id, bau.id) as { typeId?: string };
    const before = written();
    const { status: got, json } = await send(
      'POST',
      route(ROUTES.equipmentTypeLifespan, { id: typeId ?? type.id }),
      rest,
    );
    expect(got).toBe(status);
    expect(code(json)).toBe(problem);
    expect(written()).toEqual(before);
  });

  it('sans equipment.write : 403', async () => {
    const { type } = await phoneType();
    asUser('C. Martin');
    const { status } = await send('POST', route(ROUTES.equipmentTypeLifespan, { id: type.id }), {
      fromManufactureYears: 5,
      source: 'manufacturer_notice',
    });
    expect(status).toBe(403);
  });
  // [VALIDÉ le 16/12, Q99] La notice : depuis la fabrication, la première utilisation, ou les deux.
  const both = { fromManufactureYears: 15, fromFirstUseYears: 10, source: 'manufacturer_notice' };

  it('les deux durées : la plus proche, recalculée quand la première utilisation est saisie', async () => {
    const { type, equipment } = await phoneType();
    const { status } = await send(
      'POST',
      route(ROUTES.equipmentTypeLifespan, { id: type.id }),
      both,
    );
    expect(status).toBe(201);
    expect(store.dataset.lifespanRules.at(-1)).toMatchObject({
      source: 'manufacturer',
      sourceLabel: 'Notice du fabricant, saisie sur téléphone',
      durations: { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
    });
    // Jamais utilisé : seule la fabrication compte, 03/2025 + 15 ans.
    expect((await fiche(equipment.code)).equipment.endOfLife).toMatchObject({
      kind: 'known',
      date: '2040-03-01',
    });
    // La première utilisation saisie : 06/2026 + 10 ans, plus proche.
    const { status: patched } = await patch(equipment.code, {
      firstUsedOn: '2026-06-01',
      firstUsedOnPrecision: 'month',
    });
    expect(patched).toBe(200);
    expect((await fiche(equipment.code)).equipment.endOfLife).toMatchObject({
      kind: 'known',
      date: '2036-06-01',
    });
  });

  it('depuis la première utilisation seulement : pas de date limite avant elle', async () => {
    const { type, equipment } = await phoneType();
    await send('POST', route(ROUTES.equipmentTypeLifespan, { id: type.id }), {
      fromFirstUseYears: 10,
      source: 'manufacturer_notice',
    });
    const after = await fiche(equipment.code);
    expect(after.equipment.endOfLife).toMatchObject({ kind: 'none', reason: 'not_in_service' });
    expect(after.actions).not.toContain('set_lifespan');
  });

  it('à la création du type : la règle est écrite avec lui, la fiche n’a rien à donner', async () => {
    const { type, equipment } = await phoneType({ lifespan: both });
    expect(store.dataset.lifespanRules.at(-1)).toMatchObject({
      scope: { level: 'type', typeId: type.id },
      durations: { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
      validFrom: today,
    });
    const after = await fiche(equipment.code);
    expect(after.equipment.endOfLife).toMatchObject({ kind: 'known', date: '2040-03-01' });
    expect(after.actions).not.toContain('set_lifespan');
    // Le type prête maintenant sa durée de vie, « comme un type existant ».
    expect((await types()).find((t) => t.id === type.id)?.referenceLifespan).toEqual({
      source: 'manufacturer',
      durations: { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
    });
  });

  it.each<[string, Record<string, unknown>, number, string]>([
    [
      'un type qui n’est pas un EPI',
      { isPpe: false, lifespan: { fromManufactureYears: 10, source: 'manufacturer_notice' } },
      422,
      'type.not_ppe',
    ],
    ['aucune durée', { lifespan: { source: 'manufacturer_notice' } }, 400, 'request.invalid'],
  ])('refus à la création du type : %s, rien n’est écrit', async (_l, extra, status, problem) => {
    const category = store.dataset.categories[0];
    if (!category) throw new Error('catégorie');
    const types = store.dataset.types.length;
    const before = written();
    const { status: got, json } = await send('POST', ROUTES.equipmentTypes, {
      name: 'Piolet traction',
      categoryId: category.id,
      code: 'PTR',
      isPpe: true,
      ...extra,
    });
    expect(got).toBe(status);
    expect(code(json)).toBe(problem);
    expect(store.dataset.types.length).toBe(types);
    expect(written()).toEqual(before);
  });
});

describe('Décision du 12/12 : la quantité à la création', () => {
  const body = (over: Record<string, unknown> = {}) => ({
    modelId: model('Baudrier réglable, taille M').id,
    quantity: 3,
    manufacturedOn: '2026-10-01',
    manufacturedOnPrecision: 'month',
    siteId: site('Aplemont').id,
    ...over,
  });

  it('3 unités : chacune son code, à la suite, n° de série « à saisir », sans étiquette', async () => {
    const before = written();
    const { status, json } = await send('POST', ROUTES.equipmentBatch, body());
    expect(status).toBe(201);
    const { equipment, events } = EquipmentBatchCreatedSchema.parse(json);
    const numbers = equipment.map((e) => Number(e.code.slice(4)));
    expect(numbers).toEqual([numbers[0], (numbers[0] ?? 0) + 1, (numbers[0] ?? 0) + 2]);
    expect(equipment.every((e) => e.code.startsWith('BAU-'))).toBe(true);
    expect(equipment.every((e) => e.serialMissingReason === 'to_enter')).toBe(true);
    expect(equipment.every((e) => e.labelState === 'unlabeled')).toBe(true);
    expect(equipment.every((e) => e.safetyStatus.status === 'to_inspect')).toBe(true);
    expect(events.map((e) => e.eventType)).toEqual(['created', 'created', 'created']);
    expect(written().equipment).toBe(before.equipment + 3);
    const [created] = await history(equipment[0]?.code ?? '');
    expect(created?.summary).toBe('Création en quantité, n° de série à saisir.');
  });

  it('le n° de série se saisit ensuite, unité par unité', async () => {
    const { json } = await send('POST', ROUTES.equipmentBatch, body({ quantity: 2 }));
    const [first] = EquipmentBatchCreatedSchema.parse(json).equipment;
    if (!first) throw new Error('unité');
    const { json: updated } = await patch(first.code, { serialNumber: 'QX-778' });
    expect(EquipmentUpdatedSchema.parse(updated).equipment.serialNumber).toBe('QX-778');
    expect((await history(first.code))[0]?.summary).toBe('N° de série : à saisir → QX-778.');
  });

  it.each<[string, Record<string, unknown>, number, string]>([
    ['51 unités', { quantity: 51 }, 400, 'request.invalid'],
    ['une seule : c’est la création à l’unité', { quantity: 1 }, 400, 'request.invalid'],
    ['un ensemble', { modelId: model('Dégaine 12 cm').id }, 422, 'equipment.model_is_set'],
    [
      'une fabrication dans le futur',
      { manufacturedOn: '2027-01-01' },
      422,
      'equipment.manufactured_in_future',
    ],
  ])('refus : %s, rien n’est écrit', async (_label, over, status, problem) => {
    const before = written();
    const { status: got, json } = await send('POST', ROUTES.equipmentBatch, body(over));
    expect(got).toBe(status);
    expect(code(json)).toBe(problem);
    expect(written()).toEqual(before);
  });

  it('sans equipment.write : 403', async () => {
    asUser('C. Martin');
    expect((await send('POST', ROUTES.equipmentBatch, body())).status).toBe(403);
  });
});

describe('OPS-10 : déplacer depuis la fiche', () => {
  it('l’action « move » avec movement.write ; un ensemble emmène ses composants (H202)', async () => {
    const set = store.dataset.equipment.find(
      (e) =>
        e.internalCode.startsWith('DEG-') &&
        e.availability === 'available' &&
        e.safetyStatus !== 'disposed',
    );
    if (!set) throw new Error('dégaine');
    expect((await fiche(set.internalCode)).actions).toContain('move');
    const to = site('Louis Blanc');
    const { status, json } = await send('POST', ROUTES.movements, {
      codes: [set.internalCode],
      to: { siteId: to.id },
    });
    expect(status).toBe(200);
    expect(MovementRecordedSchema.parse(json).moved.map((m) => m.code)).toEqual([set.internalCode]);
    const components = store.dataset.equipment.filter((e) => e.parentEquipmentId === set.id);
    expect(components.length).toBeGreaterThan(0);
    expect(components.every((c) => c.siteId === to.id)).toBe(true);
  });
});

describe('Q94 : les équipements à rendre d’une sortie « En cours » ou « À récupérer »', () => {
  const couenne = () => {
    const o = store.dataset.outings.find((x) => x.title === 'Sortie couenne');
    if (!o) throw new Error('couenne');
    return o;
  };

  it('la sortie couenne, à récupérer : ses 14 équipements pas rendus, avec loan.write', async () => {
    const outing = OutingSchema.parse((await get(route(ROUTES.outing, { id: couenne().id }))).json);
    expect(outing.state).toBe('to_collect');
    expect(outing.toReturn).toHaveLength(14);
    expect(outing.toReturn).toEqual(outing.toReturn?.toSorted());
    asUser('J. Durand');
    const seen = OutingSchema.parse((await get(route(ROUTES.outing, { id: couenne().id }))).json);
    expect(seen.toReturn).toBeUndefined();
  });

  it('la sortie perso de H. Lambert, à récupérer ; une sortie à venir n’a rien à rendre', async () => {
    const lambert = store.dataset.reservations.find(
      (r) =>
        r.borrowerId !== undefined && store.dataset.loans.some((l) => l.reservationId === r.id),
    );
    if (!lambert) throw new Error('sortie perso');
    const perso = PersonalReservationSchema.parse(
      (await get(route(ROUTES.personalReservation, { id: lambert.id }))).json,
    );
    expect(['in_progress', 'to_collect']).toContain(perso.state);
    expect(perso.toReturn?.length).toBeGreaterThan(0);
    const falaise = store.dataset.outings.find((x) => x.title !== 'Sortie couenne');
    if (!falaise) throw new Error('falaise');
    const later = OutingSchema.parse((await get(route(ROUTES.outing, { id: falaise.id }))).json);
    expect(later.toReturn).toBeUndefined();
  });

  it('un retour enregistré retire l’équipement de la liste', async () => {
    const outing = OutingSchema.parse((await get(route(ROUTES.outing, { id: couenne().id }))).json);
    const first = outing.toReturn?.[0];
    if (!first) throw new Error('à rendre');
    expect((await send('POST', ROUTES.returns, { lines: [{ code: first }] })).status).toBe(201);
    const after = OutingSchema.parse((await get(route(ROUTES.outing, { id: couenne().id }))).json);
    expect(after.toReturn).toHaveLength(13);
    expect(after.toReturn).not.toContain(first);
  });
});
