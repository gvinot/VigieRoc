import {
  AlertsResponseSchema,
  DashboardSummarySchema,
  DemoProfileListSchema,
  EquipmentDetailSchema,
  EquipmentPageSchema,
  EventPageSchema,
  MeSchema,
  NeighborsResponseSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  SiteListSchema,
  route,
  type DashboardSummary,
} from '@app/contracts';
import { isoDate } from '@app/domain';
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
      ['immobilized', 'L. Petit'],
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
    expect(profiles).toHaveLength(6);
    const reader = profiles.find((p) => p.roles.includes('reader'));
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
    const times = all.items.map((e) => e.recordedAt);
    expect([...times].sort().reverse()).toEqual(times);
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

  it('« Inclure les autres sites » continue après le dernier baudrier du site', async () => {
    const list = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      q: 'Baudrier',
      limit: '200',
    });
    const lbId = store.dataset.sites.find((s) => s.name === 'Louis Blanc')?.id;
    const last = list.items.filter((i) => i.siteId === lbId && i.typeCode === 'BAU').at(-1);
    if (!last) throw new Error('aucun baudrier');
    const id = last.id;
    const alone = await get(NeighborsResponseSchema, route(ROUTES.equipmentNeighbors, { id }));
    expect(alone.next).toBeUndefined();
    const extended = await get(NeighborsResponseSchema, route(ROUTES.equipmentNeighbors, { id }), {
      includeOtherSites: 'true',
    });
    expect(extended.next?.siteName).toBe('Aplemont');
  });
});

describe('Inventaire (INV-01)', () => {
  it('exclut les rebutés et les composants rattachés, sauf demande', async () => {
    const page = await get(EquipmentPageSchema, ROUTES.equipmentList, { limit: '200' });
    // 119 de la phase C, les 11 des types ajoutés le 03/12 et les 2 mousquetons libres (P8).
    expect(page.total).toBe(132);
    expect(page.items.every((i) => i.safetyStatus !== 'disposed')).toBe(true);
    const all = await get(EquipmentPageSchema, ROUTES.equipmentList, {
      includeDisposed: 'true',
      limit: '1',
    });
    expect(all.total).toBe(134);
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

describe('Tableau de bord (TDB-01, P1)', () => {
  it('les indicateurs se recoupent', async () => {
    const s = await get(DashboardSummarySchema, ROUTES.dashboardSummary);
    expect(s.inService).toBe(132);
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
    expect(s.reservedNext30Days).toBe(30);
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
  it('les six sites du registre et leurs emplacements, chacun avec sa couleur (Q48, H39)', async () => {
    const sites = await get(SiteListSchema, ROUTES.sites);
    expect(
      sites.map((s) => [s.name, s.color, s.locations.map((l) => `${l.name} (${l.color ?? ''})`)]),
    ).toEqual([
      ['Aplemont', 'ocre', ['Coffre (ocre)', 'Local matériel (ardoise)']],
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
    ['BAU-00226', 'Saint Jo', 'mousse'],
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
