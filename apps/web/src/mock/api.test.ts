import {
  AlertsResponseSchema,
  BorrowerSearchResultSchema,
  DashboardSummarySchema,
  DemoProfileListSchema,
  EquipmentDetailSchema,
  EquipmentPageSchema,
  EventPageSchema,
  InspectionDetailSchema,
  MeSchema,
  NeighborsResponseSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  SiteListSchema,
  ClubSchema,
  route,
  type DashboardSummary,
} from '@app/contracts';
import {
  EVENT_TYPES,
  OBSOLESCENCE_GROUPS,
  isoDate,
  type AlertType,
  type ObsolescenceGroup,
} from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { createHandlers } from './handlers';
import { MockStore } from './store';
import { localToday } from '../today';

const today = isoDate('2026-12-02');
const store = new MockStore(today);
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

async function get<S extends z.ZodType>(
  schema: S,
  path: string,
  params: Record<string, string> = {},
) {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = await fetch(url);
  expect(response.status).toBe(200);
  return schema.parse(await response.json());
}

async function failure(path: string) {
  const response = await fetch(`${BASE}${path}`);
  expect(response.headers.get('content-type')).toContain('application/problem+json');
  return { status: response.status, body: ProblemSchema.parse(await response.json()) };
}

const scenarioCode = (id: keyof typeof store.dataset.scenarios, index = 0) => {
  const code = store.dataset.scenarios[id].equipmentCodes[index];
  if (!code) throw new Error(id);
  return code;
};
const scan = (code: string) => get(ScanResponseSchema, route(ROUTES.scan, { code }));
const asUser = (displayName: string) => {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
};

describe('Scan (OPS-01)', () => {
  it('rend la fiche, le verdict et les actions permises', async () => {
    const res = await scan(scenarioCode('V2'));
    expect(res.equipment.verdict).toMatchObject({
      title: 'end_of_life_near',
      endOfLifeNear: { daysLeft: 12 },
    });
    expect(res.actions).toEqual(
      expect.arrayContaining(['loan', 'inspect', 'report_anomaly', 'move']),
    );
  });

  it('accepte une saisie manuelle approximative', async () => {
    const code = scenarioCode('S11');
    const res = await scan(code.toLowerCase().replace('-0', ' '));
    expect(res.equipment.code).toBe(code);
    expect(res.equipment.verdict.title).toBe('to_complete');
  });

  it('répond en problem+json à un code inconnu ou invalide', async () => {
    expect(await failure(route(ROUTES.scan, { code: 'BAU-99999' }))).toMatchObject({
      status: 404,
      body: { code: 'scan.unknown_code' },
    });
    expect(await failure(route(ROUTES.scan, { code: 'bonjour' }))).toMatchObject({
      status: 400,
      body: { code: 'scan.invalid_code' },
    });
  });

  it('la trace dit qui a décidé : immobilisation, anomalie et rebut proposé (S12)', async () => {
    const res = await scan(scenarioCode('S12'));
    expect(res.equipment.verdict.title).toBe('immobilized');
    expect(res.equipment.trace.map((t) => [t.eventType, t.actor.displayName])).toEqual([
      ['disposal_proposed', 'C. Martin'],
      ['immobilized', 'C. Martin'],
      ['anomaly_reported', 'J. Durand'],
    ]);
    expect(res.equipment.trace[2]?.note).toBe('Fêlure sur la coque, côté gauche');
    // L'anomalie est traitée : la décision a été de proposer le rebut.
    expect(res.equipment.openAnomalies).toEqual([]);
  });

  it('une anomalie ouverte apparaît sur la fiche, avec sa gravité (S5)', async () => {
    const res = await scan(scenarioCode('S5'));
    expect(res.equipment.openAnomalies).toHaveLength(1);
    expect(res.equipment.openAnomalies[0]).toMatchObject({
      severity: 'major',
      reportedBy: { displayName: 'C. Martin' },
    });
    expect(res.actions).toContain('decide_anomaly');
  });

  it('un équipement emprunté propose le retour, pas le prêt', async () => {
    const res = await scan(scenarioCode('S9'));
    expect(res.actions).toContain('return');
    expect(res.actions).not.toContain('loan');
    expect(res.equipment.currentLoan).toMatchObject({
      kind: 'official_outing',
      outingTitle: 'Sortie couenne',
    });
  });
});

describe('Droits (phase B section 7)', () => {
  it('un lecteur voit « emprunté jusqu’au … » sans le nom de l’emprunteur, et ne voit pas les prix', async () => {
    asUser('J. Durand');
    const { equipment, actions } = await scan(scenarioCode('S6'));
    expect(equipment.currentLoan?.dueOn).toBeDefined();
    expect(equipment.currentLoan?.borrowerName).toBeUndefined();
    expect(equipment.purchasePriceCents).toBeUndefined();
    expect(actions).toEqual(['report_anomaly']);
  });

  it('un éditeur voit l’emprunteur', async () => {
    asUser('A. Roux');
    expect((await scan(scenarioCode('S6'))).equipment.currentLoan?.borrowerName).toBe(
      'Hugo Lambert',
    );
  });

  it('S15 : trésorier et éditeur sans habilitation ne peut pas contrôler', async () => {
    asUser('B. Morel');
    const me = await get(MeSchema, ROUTES.me);
    expect(me).toMatchObject({ ppeQualified: false });
    expect(me.permissions).toContain('finance.read');
    expect(me.permissions).not.toContain('inspection.record');
    const { actions } = await scan(scenarioCode('S1'));
    expect(actions).not.toContain('inspect');
  });

  it('seul un administrateur peut valider le rebut proposé (S12)', async () => {
    expect((await scan(scenarioCode('S12'))).actions).not.toContain('approve_disposal');
    asUser('A. Leroy');
    expect((await scan(scenarioCode('S12'))).actions).toContain('approve_disposal');
  });

  it('change de profil par la route de démonstration', async () => {
    const profiles = await get(DemoProfileListSchema, ROUTES.demoProfiles);
    // Les six profils de la section 9, puis les quatre adhérents de la section 11 (H158).
    expect(profiles).toHaveLength(10);
    const reader = profiles.find((p) => p.roles.includes('member'));
    const response = await fetch(`${BASE}${ROUTES.demoProfile}`, {
      method: 'PUT',
      body: JSON.stringify({ userId: reader?.id }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(MeSchema.parse(await response.json()).displayName).toBe('J. Durand');
  });
});

describe('Fiche et journal (INV-02, OPS-12)', () => {
  it('la fiche d’un ensemble liste ses composants et leur verdict (V8)', async () => {
    const [setCode, boltCode] = store.dataset.scenarios.V8.equipmentCodes;
    const set = (await scan(setCode ?? '')).equipment;
    const detail = await get(EquipmentDetailSchema, route(ROUTES.equipment, { id: set.id }));
    expect(detail.verdict.title).toBe('not_usable');
    expect(detail.components.find((c) => c.code === boltCode)?.verdictTitle).toBe('immobilized');
  });

  it('le journal se lit du plus récent au plus ancien, par pages', async () => {
    const { equipment } = await scan(scenarioCode('S4'));
    const page = await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
      limit: '3',
    });
    expect(page.items).toHaveLength(3);
    expect(page.nextCursor).toBe('3');
    const all = await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
      limit: '200',
    });
    const types = all.items.map((e) => e.eventType);
    expect(types).toEqual(
      expect.arrayContaining([
        'component_replaced',
        'end_of_life_recalculated',
        'returned_to_service',
      ]),
    );
    expect(
      all.items.find((e) => e.eventType === 'end_of_life_recalculated')?.actor,
    ).toBeUndefined();
    // H106 : par le moment réel ; la mise en service précède son import dans le journal.
    const times = all.items.map((e) => e.occurredAt);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('H106 : les puces de l’historique filtrent par type, plusieurs types séparés par des virgules', async () => {
    const { equipment } = await scan(scenarioCode('S4'));
    const page = await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
      eventType: 'loaned,returned,inspected',
    });
    expect(page.items.length).toBeGreaterThan(0);
    expect(new Set(page.items.map((e) => e.eventType))).toEqual(new Set(['inspected']));
    expect(page.total).toBe(page.items.length);
    // H110 : les types présents dans tout le journal, quel que soit le filtre, dans l'ordre des types.
    const all = await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
      limit: '200',
    });
    const present = new Set(all.items.map((e) => e.eventType));
    expect(page.eventTypes).toEqual(EVENT_TYPES.filter((t) => present.has(t)));
    expect(all.eventTypes).toEqual(page.eventTypes);
    expect(page.eventTypes).not.toContain('loaned');
    expect(
      await failure(`${route(ROUTES.equipmentEvents, { id: equipment.id })}?eventType=inconnu`),
    ).toMatchObject({ status: 400 });
  });

  it('H106 : chaque ligne dit ce qui s’est passé (S4, S5, S12)', async () => {
    const journal = async (code: string) => {
      const { equipment } = await scan(code);
      return (
        await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
          limit: '200',
        })
      ).items;
    };
    const s4 = await journal(scenarioCode('S4'));
    const [, removed, added] = store.dataset.scenarios.S4.equipmentCodes;
    expect(s4.find((e) => e.eventType === 'component_replaced')?.summary).toBe(
      `${removed ?? ''} remplacé par ${added ?? ''}.`,
    );
    expect(s4.find((e) => e.eventType === 'end_of_life_recalculated')?.summary).toMatch(
      /^Date limite : .+ → .+\.$/,
    );
    expect(s4.find((e) => e.eventType === 'returned_to_service')).toMatchObject({
      summary: 'Immobilisé → Autorisé.',
      reason: 'Contrôle conforme',
    });
    const inspected = s4.find((e) => e.eventType === 'inspected');
    // Le dernier contrôle de S4 suit le remplacement de la sangle.
    // Demande du 06/12 (H110) : le résultat et la prochaine échéance quittent la phrase, sans le
    // nombre de points conformes ; ils viennent à part, lus sur le contrôle.
    expect(inspected?.summary).toBe('Contrôle après réparation.');
    expect(inspected?.inspectionOutcome).toEqual({
      result: 'compliant',
      nextDueOn: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) as unknown,
    });

    const s5 = await journal(scenarioCode('S5'));
    const s5Inspected = s5.find((e) => e.eventType === 'inspected');
    expect(s5Inspected?.summary).toBeUndefined();
    expect(s5Inspected?.inspectionOutcome).toEqual({ result: 'non_compliant' });
    expect(s5.find((e) => e.eventType === 'moved')?.inspectionOutcome).toBeUndefined();
    expect(s5.find((e) => e.eventType === 'anomaly_reported')?.summary).toBe(
      'Mousqueton côté corde : le doigt ne se referme plus. Gravité majeure.',
    );

    const s12 = await journal(scenarioCode('S12'));
    expect(s12[0]).toMatchObject({
      eventType: 'disposal_proposed',
      summary: 'Un administrateur doit valider le rebut.',
      reason: 'Coque fêlée : casque non réparable',
    });
  });

  it('H106 : l’emprunt nomme l’emprunteur avec borrower.read seulement (section 7)', async () => {
    const code = scenarioCode('S6');
    const { equipment } = await scan(code);
    const loaned = async () =>
      (
        await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
          eventType: 'loaned',
        })
      ).items[0]?.summary;
    expect(await loaned()).toMatch(
      /^Hugo Lambert, sortie perso, retour prévu le \d\d\/\d\d\/\d{4}\.$/,
    );
    asUser('J. Durand');
    expect(await loaned()).toMatch(/^Sortie perso, retour prévu le /);
  });

  it('RM-07 : la correction dit ce qu’elle annule, l’événement annulé reste, marqué (S1)', async () => {
    const { equipment } = await scan(scenarioCode('S1', 1));
    const all = (
      await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
        limit: '200',
      })
    ).items;
    const moved = all.find((e) => e.eventType === 'moved');
    const correction = all.find((e) => e.eventType === 'corrected');
    expect(moved).toMatchObject({
      accessMode: 'swipe',
      summary: 'Aplemont · Local matériel → Aplemont · Coffre.',
      correctedByEventId: correction?.id,
    });
    expect(correction?.correctsEventId).toBe(moved?.id);
    expect(correction?.summary).toMatch(/^Annule « Mouvement » du \d\d\/\d\d\/\d{4}\.$/);
    expect(correction?.reason).toMatch(/^Saisi sur le mauvais équipement/);
    const corrections = await get(
      EventPageSchema,
      route(ROUTES.equipmentEvents, { id: equipment.id }),
      { eventType: 'corrected' },
    );
    expect(corrections.items.map((e) => e.id)).toEqual([correction?.id]);
  });

  it('H107 : un contrôle enregistré se lit, avec ses points et son contrôleur', async () => {
    const { equipment } = await scan(scenarioCode('S5'));
    const events = await get(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipment.id }), {
      eventType: 'inspected',
    });
    const id = events.items[0]?.inspectionId ?? '';
    const detail = await get(InspectionDetailSchema, route(ROUTES.inspection, { id }));
    expect(detail).toMatchObject({
      equipment: { code: equipment.code },
      result: 'non_compliant',
      inspector: { displayName: 'C. Martin' },
      corrected: false,
    });
    expect(detail.anomalyId).toBeDefined();
    expect(detail.points.filter((p) => p.result === 'non_compliant')).toHaveLength(1);
    expect(detail.points.find((p) => p.result === 'non_compliant')?.component).toBeDefined();
    expect(
      await failure(route(ROUTES.inspection, { id: '01938aaa-0000-7000-8000-000000000000' })),
    ).toMatchObject({ status: 404, body: { code: 'inspection.not_found' } });
  });

  it('404 sur un identifiant inconnu', async () => {
    expect(
      await failure(route(ROUTES.equipment, { id: '01938aaa-0000-7000-8000-000000000000' })),
    ).toMatchObject({
      status: 404,
      body: { code: 'equipment.not_found' },
    });
  });
});

describe('Unité voisine (OPS-02)', () => {
  it('reste sur le site, saute les numéros absents, propose les autres sites', async () => {
    const { equipment } = await scan(scenarioCode('S1'));
    const n = await get(
      NeighborsResponseSchema,
      route(ROUTES.equipmentNeighbors, { id: equipment.id }),
    );
    expect(n.previous?.siteName ?? n.next?.siteName).toBe('Aplemont');
    expect(n.otherSitesAvailable).toBe(true);
  });

  // Louis Blanc : Placard sortie BAU-00001, BAU-00002, BAU-00005 (rebuté), BAU-00007 ; sans
  // emplacement BAU-00003, BAU-00004, BAU-00006. Aplemont commence par BAU-00008, sans emplacement
  // (Q59).
  const idOf = (code: string) => store.dataset.equipment.find((e) => e.internalCode === code)?.id;
  const siteId = (name: string) => store.dataset.sites.find((s) => s.name === name)?.id ?? '';
  const placard = () => store.dataset.locations.find((l) => l.name === 'Placard sortie')?.id ?? '';
  const neighbors = (code: string, params: Record<string, string> = {}) =>
    get(
      NeighborsResponseSchema,
      route(ROUTES.equipmentNeighbors, { id: idOf(code) ?? '' }),
      params,
    );

  /** Les voisins, leur lieu et les suites possibles, en une ligne de table. */
  const view = async (code: string, params: Record<string, string>) => {
    const n = await neighbors(code, params);
    const place = (r: typeof n.next) =>
      r && [r.code, r.siteName, r.locationName].filter(Boolean).join(' · ');
    return {
      previous: place(n.previous),
      next: place(n.next),
      locations: n.otherLocationsAvailable,
      sites: n.otherSitesAvailable,
    };
  };
  const fromPlacard = () => ({
    originSiteId: siteId('Louis Blanc'),
    originLocationId: placard(),
    includeOtherLocations: 'true',
  });

  it.each<[string, string, () => Record<string, string>, Awaited<ReturnType<typeof view>>]>([
    // cas, équipement scanné, options, voisins et suites possibles
    [
      'par défaut, le même emplacement, sans le rebuté',
      'BAU-00002',
      () => ({}),
      {
        previous: 'BAU-00001 · Louis Blanc · Placard sortie',
        next: 'BAU-00007 · Louis Blanc · Placard sortie',
        locations: true,
        sites: true,
      },
    ],
    [
      'fin du Placard sortie : le glissement s’arrête',
      'BAU-00007',
      () => ({}),
      {
        previous: 'BAU-00002 · Louis Blanc · Placard sortie',
        next: undefined,
        locations: true,
        sites: true,
      },
    ],
    [
      'autres emplacements : le reste de Louis Blanc, sans emplacement compris',
      'BAU-00007',
      () => ({ includeOtherLocations: 'true' }),
      {
        previous: 'BAU-00002 · Louis Blanc · Placard sortie',
        next: 'BAU-00003 · Louis Blanc',
        locations: false,
        sites: true,
      },
    ],
    [
      'fin de Louis Blanc, la série partie du Placard : il reste Aplemont',
      'BAU-00006',
      fromPlacard,
      { previous: 'BAU-00004 · Louis Blanc', next: undefined, locations: false, sites: true },
    ],
    [
      'autres sites : après Louis Blanc, Aplemont',
      'BAU-00006',
      () => ({ ...fromPlacard(), includeOtherSites: 'true' }),
      {
        previous: 'BAU-00004 · Louis Blanc',
        next: 'BAU-00008 · Aplemont',
        locations: false,
        sites: false,
      },
    ],
    [
      'sans emplacement : le site entier, par numéro',
      'BAU-00003',
      () => ({}),
      {
        previous: 'BAU-00002 · Louis Blanc · Placard sortie',
        next: 'BAU-00004 · Louis Blanc',
        locations: false,
        sites: true,
      },
    ],
  ])('après un scan, %s', async (_label, code, params, expected) => {
    expect(await view(code, params())).toEqual(expected);
  });

  it('depuis l’inventaire : la liste filtrée, dans son ordre, tous types confondus', async () => {
    const filters = { siteId: siteId('Louis Blanc') };
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, { ...filters, limit: '200' });
    const codes = page.items.map((i) => i.code);
    // Le dernier baudrier de la liste : la suivante est d'un autre type.
    const last = codes.filter((c) => c.startsWith('BAU-')).at(-1) ?? '';
    const at = codes.indexOf(last);
    expect(at).toBeGreaterThan(0);
    const n = await neighbors(last, { ...filters, series: 'list' });
    expect(n).toMatchObject({
      previous: { code: codes[at - 1] },
      next: { code: codes[at + 1] },
      list: { position: at + 1, total: page.total },
      otherSitesAvailable: false,
    });
    // L'unité suivante de la liste n'est pas un baudrier.
    expect(codes[at + 1]?.startsWith('BAU-')).toBe(false);
    // Hors de la liste : ni place, ni voisin.
    const outside = await neighbors('BAU-00011', { ...filters, series: 'list' });
    expect(outside).toEqual({
      otherLocationsAvailable: false,
      otherSitesAvailable: false,
      list: { total: page.total },
    });
  });
});

describe('Inventaire (INV-01)', () => {
  it('un emprunt en retard donne sa date de retour prévue, passée ([HYPOTHÈSE H70])', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      alert: 'loan_overdue',
      limit: '200',
    });
    expect(page.total).toBeGreaterThan(0);
    for (const item of page.items) {
      expect(item.loanDueOn, item.code).toBeDefined();
      expect((item.loanDueOn ?? '') < today, item.code).toBe(true);
    }
  });

  it('exclut les rebutés et les composants rattachés, sauf demande', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, { limit: '200' });
    // 119 de la phase C, les 11 des types ajoutés le 03/12, les 2 mousquetons libres (P8) et les
    // 12 équipements des quatre autres sites (H95).
    expect(page.total).toBe(144);
    expect(page.items.every((i) => i.safetyStatus.status !== 'disposed')).toBe(true);
    const all = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      includeDisposed: 'true',
      limit: '1',
    });
    expect(all.total).toBe(146);
  });

  it('P1 : « contrôles échus » ouvre la liste déjà filtrée', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      alert: 'inspection_overdue',
    });
    const codes = page.items.map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining([...store.dataset.scenarios.S1.equipmentCodes]));
    expect(page.items.every((i) => i.alerts.includes('inspection_overdue'))).toBe(true);
  });

  it('filtre par verdict et cherche par code, numéro de série ou nom', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      verdict: 'to_inspect',
      limit: '200',
    });
    expect(page.items.every((i) => i.verdict.title === 'to_inspect')).toBe(true);
    const code = scenarioCode('S3');
    expect(
      (await get(EquipmentPageSchema, ROUTES.equipmentList, { q: code })).items.map((i) => i.code),
    ).toEqual([code]);
  });

  it.each([
    ['loanable', (s: DashboardSummary) => s.loanable],
    ['usable', (s: DashboardSummary) => s.usable],
    ['not_usable', (s: DashboardSummary) => s.notUsable.total],
  ] as const)(
    '[HYPOTHÈSE H33] filtre Verdict %s : le total est le nombre de l’accueil',
    async (verdictFilter, expected) => {
      const page = await get(EquipmentPageSchema, ROUTES.equipmentList, {
        verdictFilter,
        limit: '1',
      });
      const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
      expect(page.total).toBe(expected(s));
    },
  );

  it('plusieurs alertes : l’équipement en porte au moins une (Obsolescence de l’accueil)', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      alert: 'obsolescence_n1,obsolescence_n2,end_of_life_passed',
      limit: '200',
    });
    const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    expect(page.total).toBe(s.obsolescence.total);
    expect(page.total).toBeGreaterThan(s.obsolescence.n1);
    expect(
      page.items.every((i) =>
        i.alerts.some((a) =>
          ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'].includes(a),
        ),
      ),
    ).toBe(true);
  });

  it.each([['verdict=peut-etre'], ['alert=obsolescence_n1,peut-etre']])(
    'refuse un filtre invalide : %s',
    async (search) => {
      expect(await failure(`${ROUTES.equipmentList}?${search}`)).toMatchObject({
        status: 400,
        body: { code: 'request.invalid' },
      });
    },
  );
});

describe('Inventaire : tri et filtre Emprunteur (demandes du club du 05/12)', () => {
  const all = (params: Record<string, string> = {}) =>
    get(EquipmentPageSchema, ROUTES.equipmentList, { limit: '200', ...params });
  const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

  it('par défaut, l’ordre des identifiants', async () => {
    const codes = (await all()).items.map((i) => i.code);
    expect(codes).toEqual([...codes].sort(byCode));
  });

  it('tri par site : les sites dans l’ordre alphabétique, puis l’identifiant', async () => {
    const items = (await all({ sort: 'site' })).items;
    for (const [a, b] of items.slice(1).map((i, k) => [items[k], i] as const)) {
      if (!a) continue;
      const order = a.siteName.localeCompare(b.siteName, 'fr', { sensitivity: 'base' });
      expect(order < 0 || (order === 0 && a.code < b.code), `${a.code} puis ${b.code}`).toBe(true);
    }
  });

  it('tri par obsolescence : la date la plus proche d’abord, sans date à la fin', async () => {
    const items = (await all({ sort: 'end_of_life' })).items;
    const dated = items.filter((i) => i.endOfLifeOn !== undefined);
    expect(dated.length).toBeGreaterThan(0);
    expect(items.slice(0, dated.length)).toEqual(dated);
    const dates = dated.map((i) => i.endOfLifeOn ?? '');
    expect(dates).toEqual([...dates].sort(byCode));
  });

  it('tri par obsolescence : chaque ligne donne son groupe, dans l’ordre de la liste ([HYPOTHÈSE H93])', async () => {
    const items = (await all({ sort: 'end_of_life' })).items;
    const groups = items.map((i) => i.obsolescenceGroup ?? 'absent');
    expect(groups).not.toContain('absent');
    // Date limite dépassée, N-1, N-2, puis les autres : jamais un groupe avant le précédent.
    const ranks = groups.map((g) => OBSOLESCENCE_GROUPS.indexOf(g as ObsolescenceGroup));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(groups)).toEqual(new Set(OBSOLESCENCE_GROUPS));
    // Le groupe reprend l'alerte de la ligne (RM-22) ; sans alerte d'obsolescence, les autres.
    for (const item of items) {
      const expected =
        OBSOLESCENCE_GROUPS.find((g) => item.alerts.includes(g as AlertType)) ?? 'other';
      expect(item.obsolescenceGroup, item.code).toBe(expected);
    }
    // Les autres tris n'en donnent pas.
    expect((await all({ sort: 'site' })).items.some((i) => 'obsolescenceGroup' in i)).toBe(false);
  });

  it('tri par nom du matériel, combiné à un filtre', async () => {
    const items = (await all({ sort: 'name', availability: 'available' })).items;
    expect(items.every((i) => i.availability === 'available')).toBe(true);
    const names = items.map((i) => i.modelName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'fr')));
  });

  it('le glissement depuis l’inventaire suit la liste dans l’ordre du tri', async () => {
    const items = (await all({ sort: 'end_of_life' })).items;
    const [first, second, third] = items;
    if (!first || !second || !third) throw new Error('liste trop courte');
    const n = await get(
      NeighborsResponseSchema,
      route(ROUTES.equipmentNeighbors, { id: second.id }),
      { series: 'list', sort: 'end_of_life' },
    );
    expect([n.previous?.code, n.next?.code]).toEqual([first.code, third.code]);
  });

  it('refuse un tri inconnu', async () => {
    expect(await failure(`${ROUTES.equipmentList}?sort=couleur`)).toMatchObject({
      status: 400,
      body: { code: 'request.invalid' },
    });
  });

  it('le filtre Emprunteur ne propose que ceux qui ont un emprunt en cours', async () => {
    const { items } = await get(BorrowerSearchResultSchema, ROUTES.borrowers, {
      onLoan: 'true',
      limit: '50',
    });
    const open = new Set(
      store.dataset.loans.filter((l) => l.status === 'open').map((l) => l.borrowerId),
    );
    expect(items.length).toBe(open.size);
    expect(items.every((b) => open.has(b.id))).toBe(true);

    const borrower = items[0];
    if (!borrower) throw new Error('aucun emprunt en cours');
    const page = await all({ borrowerId: borrower.id });
    const lent = store.dataset.loans
      .filter((l) => l.status === 'open' && l.borrowerId === borrower.id)
      .flatMap((l) => l.lines.filter((line) => !line.returnedOn).map((line) => line.equipmentId));
    expect(page.total).toBeGreaterThan(0);
    expect(page.items.every((i) => i.availability === 'on_loan')).toBe(true);
    expect(page.items.map((i) => i.id).sort()).toEqual([...new Set(lent)].sort());
  });

  it('sans la permission de l’annuaire (section 7), le filtre Emprunteur est refusé', async () => {
    const borrower = store.dataset.loans.find((l) => l.status === 'open')?.borrowerId ?? '';
    asUser('J. Durand');
    expect(await failure(`${ROUTES.equipmentList}?borrowerId=${borrower}`)).toMatchObject({
      status: 403,
    });
  });
});

describe('Tableau de bord (TDB-01, P1)', () => {
  it('les indicateurs se recoupent', async () => {
    const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    expect(s.inService).toBe(144);
    expect(s.usable + s.notUsable.total).toBe(s.inService);
    const n = s.notUsable;
    expect(
      n.immobilized +
        n.toInspect +
        n.inspectionOverdue +
        n.endOfLifePassed +
        n.endOfLifeUndetermined +
        n.componentNotUsable,
    ).toBe(n.total);
    expect(n.inspectionOverdue).toBeGreaterThanOrEqual(6);
    // S8 (6 cordes, 24 dégaines) et la sortie initiation, tous les baudriers prêtables d'Aplemont
    // (H114).
    const initiation = store.dataset.outings.find((o) => o.title === 'Sortie initiation');
    const harnesses = store.dataset.reservations.find((r) => r.outingId === initiation?.id)
      ?.lines[0]?.quantity;
    expect(harnesses).toBeGreaterThan(1);
    expect(s.reservedNext30Days).toBe(30 + (harnesses ?? 0));
    expect(s.missing).toBe(1);
    expect(s.onLoan.overdue).toBeGreaterThanOrEqual(1);
    expect(s.onLoan.long).toBe(1);
  });

  it('l’API donne les totaux que l’accueil affiche : l’écran n’en calcule aucun', async () => {
    const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    const { n1, n2, passed, total } = s.obsolescence;
    expect(total).toBe(n1 + n2 + passed);
    const { critical, major, minor } = s.openAnomaliesBySeverity;
    expect(critical + major + minor).toBe(s.openAnomalies);
  });

  it.each([
    ['critical', 0],
    ['major', 2],
    ['minor', 1],
  ] as const)(
    'anomalies ouvertes de gravité %s : %i (phase B, ventilées par gravité)',
    async (severity, n) => {
      const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
      expect(s.openAnomaliesBySeverity[severity]).toBe(n);
    },
  );

  it('l’horizon des contrôles à venir est le paramètre du club (PAR-09)', async () => {
    const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    expect(s.inspectionSoonDays).toBe(store.dataset.settings.inspectionSoonDays);
  });

  it('la valeur du parc n’apparaît qu’avec finance.read', async () => {
    expect(
      (await get(DashboardSummarySchema, ROUTES.dashboardSummary)).purchaseValueCents,
    ).toBeUndefined();
    asUser('B. Morel');
    expect(
      (await get(DashboardSummarySchema, ROUTES.dashboardSummary)).purchaseValueCents,
    ).toBeGreaterThan(0);
  });

  it('les alertes sont triées par gravité, la sécurité d’abord', async () => {
    const { items } = await get(AlertsResponseSchema, ROUTES.alerts);
    expect(items[0]).toMatchObject({ type: 'loaned_not_usable', severity: 'critical' });
    const order = ['critical', 'high', 'medium', 'low'];
    const ranks = items.map((i) => order.indexOf(i.severity));
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  it('filtre par site', async () => {
    const aplemont = store.dataset.sites.find((s) => s.name === 'Aplemont')?.id ?? '';
    const all = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    const ap = await get(DashboardSummarySchema, ROUTES.dashboardSummary, { siteId: aplemont });
    expect(ap.inService).toBeLessThan(all.inService);
    expect(ap.notUsable.inspectionOverdue).toBe(6);
  });
});

describe('Référentiels et démonstration', () => {
  it('le nom du club, depuis ses paramètres, pour les étiquettes (Q58)', async () => {
    expect(await get(ClubSchema, ROUTES.club)).toEqual({
      name: store.dataset.settings.clubName,
    });
    expect(store.dataset.settings.clubName).toBe('Club de démonstration');
  });

  it('les six sites du registre et leurs emplacements, chacun avec sa couleur (Q48, H39)', async () => {
    const sites = await get(SiteListSchema, ROUTES.sites);
    expect(
      sites.map((s) => [s.name, s.color, s.locations.map((l) => `${l.name} (${l.color ?? ''})`)]),
    ).toEqual([
      ['Aplemont', 'indigo', ['Coffre (ocre)', 'Local matériel (ardoise)']],
      ['Louis Blanc', 'sarcelle', ['Placard sortie (vieux-rose)']],
      ['Descartes', 'moutarde', ['Malle ouverture (prune)']],
      ['Gonneville-la-Mallet', 'lavande', []],
      ['Saint Jo', 'mousse', []],
      ['Simone Veil', 'framboise', []],
    ]);
  });

  it.each([
    // équipement, lieu, couleur reçue du lieu
    ['BAU-00001', 'Louis Blanc · Placard sortie', 'vieux-rose'],
    ['BAU-00003', 'Louis Blanc', 'sarcelle'],
    ['BAU-00011', 'Aplemont · Local matériel', 'ardoise'],
    ['BAU-00226', 'Aplemont', 'indigo'],
  ])('%s, %s : la couleur %s vient du lieu (H39)', async (code, place, color) => {
    const { equipment } = await get(ScanResponseSchema, route(ROUTES.scan, { code }));
    expect([equipment.siteName, equipment.locationName].filter(Boolean).join(' · ')).toBe(place);
    expect(equipment.placeColor).toBe(color);
  });

  it('la réinitialisation rend les données de départ et le profil par défaut', async () => {
    asUser('J. Durand');
    const response = await fetch(`${BASE}${ROUTES.demoReset}`, { method: 'POST' });
    expect(response.status).toBe(204);
    expect((await get(MeSchema, ROUTES.me)).displayName).toBe('A. Roux');
  });

  it('la date du jour vient du fuseau local', () => {
    expect(localToday(new Date(2026, 11, 2, 23, 30))).toBe('2026-12-02');
  });
});
