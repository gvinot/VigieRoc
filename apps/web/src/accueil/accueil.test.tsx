// @vitest-environment jsdom
/**
 * TDB-01 · Accueil sur téléphone (P1), sur l'API simulée, d'après AccueilMobile et
 * AccueilAlertesMobile : deux onglets, Indicateurs d'abord, les filtres Site et Catégorie communs
 * aux deux, et chaque alerte qui ouvre l'inventaire déjà filtré. Chaque nombre affiché est celui de
 * l'API.
 */
import { ROUTES, type DashboardSummary } from '@app/contracts';
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import { listeInventaire } from '../test/inventaire';
import { countText, readFilters } from '../inventaire/filtres';
import { alertLabel, formatCount } from './texte';

const today = isoDate('2026-12-02');
const store = new MockStore(today);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Les espaces des nombres, normalisées comme le fait testing-library. */
const plain = (text: string) => text.replace(/\s/g, ' ');

const aplemont = () => store.dataset.sites.find((s) => s.name === 'Aplemont')?.id ?? '';

/** La carte Empruntés et ses deux parties (décision du 15/12). */
async function carteEmpruntes(): Promise<HTMLElement> {
  const box = (await screen.findByText('Empruntés')).closest<HTMLElement>('[role="group"]');
  if (!box) throw new Error('La carte Empruntés n’est pas un groupe');
  return box;
}

/** La tuile qui porte ce libellé : le lien qui l'entoure. */
async function tile(label: string): Promise<HTMLElement> {
  const link = (await screen.findByText(label)).closest('a');
  if (!link) throw new Error(`« ${label} » n'est pas dans un lien`);
  return link;
}

/** Chaque tuile et le nombre de l'API qu'elle affiche. */
const TILES: [string, (s: DashboardSummary) => number][] = [
  ['Parc en service', (s) => s.inService],
  ['Prêtables', (s) => s.loanable],
  ['Empruntés', (s) => s.onLoan.total],
  ['Réservés', (s) => s.reservedNext30Days],
  ['Contrôles à venir', (s) => s.inspectionsSoon],
  ['Anomalies ouvertes', (s) => s.openAnomalies],
  ['Obsolescence', (s) => s.obsolescence.total],
  ['Fiches à compléter', (s) => s.recordsIncomplete],
];

describe('Onglet Indicateurs', () => {
  it('s’ouvre en premier, avec la rubrique Accueil dans la barre du bas', async () => {
    renderAt('/accueil');
    expect(await screen.findByRole('heading', { name: 'Accueil' })).toBeTruthy();
    // Décision du 15/12 : les vues des emprunts ne sont plus des onglets, mais la carte Empruntés.
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Indicateurs', 'Alertes']);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getByRole('link', { name: 'Accueil' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it.each(TILES)('%s : le nombre de l’API', async (name, value) => {
    renderAt('/accueil');
    const box = (await screen.findByText(name)).closest<HTMLElement>('a, [role="group"]');
    if (!box) throw new Error(`« ${name} » n'est pas une tuile`);
    expect(
      within(box).getByText(plain(formatCount(value(store.dashboardSummary({}))))),
    ).toBeTruthy();
  });

  it('les sous-titres viennent aussi de l’API', async () => {
    renderAt('/accueil');
    const s = store.dashboardSummary({});
    const park = await tile('Parc en service');
    expect(park.textContent).toContain(plain(formatCount(s.inService)));
    const legend = await screen.findAllByRole('link', { name: /utilisables$/ });
    expect(legend.map((l) => plain(l.textContent))).toEqual([
      `${plain(formatCount(s.usable))} utilisables`,
      `${plain(formatCount(s.notUsable.total))} non utilisables`,
    ]);
    const loans = await carteEmpruntes();
    expect(within(loans).getByText(`${String(s.onLoan.overdue)} en retard`)).toBeTruthy();
    const anomalies = await tile('Anomalies ouvertes');
    expect(within(anomalies).getByText('2 majeures, 1 mineure')).toBeTruthy();
    const obsolescence = await tile('Obsolescence');
    const { n1, n2, passed } = s.obsolescence;
    expect(
      within(obsolescence).getByText(
        `N-1 : ${String(n1)} · N-2 : ${String(n2)} · obsolète : ${String(passed)}`,
      ),
    ).toBeTruthy();
  });

  it('le filtre Site change les nombres et vaut aussi pour les alertes', async () => {
    const user = userEvent.setup();
    renderAt('/accueil');
    await tile('Parc en service');
    await user.selectOptions(screen.getByLabelText('Site'), 'Aplemont');
    const scoped = store.dashboardSummary({ siteId: aplemont() });
    const park = await tile('Parc en service');
    expect(await within(park).findByText(plain(formatCount(scoped.inService)))).toBeTruthy();
    expect(park.getAttribute('href')).toBe(`/inventaire?siteId=${aplemont()}`);

    await user.click(screen.getByRole('tab', { name: 'Alertes' }));
    expect(screen.getByLabelText<HTMLSelectElement>('Site').value).toBe(aplemont());
    const expected = store.alerts({ siteId: aplemont() }).items;
    const rows = await screen.findAllByRole('link', { name: /Critique|Haute|Moyenne|Basse/ });
    expect(rows).toHaveLength(expected.length);
  });

  it('Contrôles à venir : l’horizon est le paramètre du club donné par l’API', async () => {
    server.use(
      http.get(`*${ROUTES.dashboardSummary}`, () =>
        HttpResponse.json({ ...store.dashboardSummary({}), inspectionSoonDays: 45 }),
      ),
    );
    renderAt('/accueil');
    const soon = await tile('Contrôles à venir');
    expect(within(soon).getByText('dans les 45 jours')).toBeTruthy();
    expect(soon.textContent).not.toContain('30 jours');
  });

  it('le filtre Catégorie propose les catégories des types du parc', async () => {
    renderAt('/accueil');
    const names = [...new Set(store.equipmentTypes().map((t) => t.categoryName))];
    await screen.findByRole('option', { name: names[0] ?? '' });
    const select = screen.getByLabelText<HTMLSelectElement>('Catégorie');
    expect([...select.options].map((o) => o.text)).toEqual(['Toutes', ...names]);
  });
});

/**
 * TDB-01 (phase B) : chaque indicateur ouvre la liste filtrée, et le nombre de la tuile est le
 * total de cette liste. La tuile, ou l'entrée de légende, mène à l'inventaire au site et à la
 * catégorie de l'accueil.
 */
const TILE_LINKS: [string, string][] = [
  ['Parc en service', '/inventaire'],
  ['utilisables', '/inventaire?verdictFilter=usable'],
  ['non utilisables', '/inventaire?verdictFilter=not_usable'],
  ['Prêtables', '/inventaire?verdictFilter=loanable'],
  ['Contrôles à venir', '/inventaire?alert=inspection_soon'],
  ['Anomalies ouvertes', '/inventaire?alert=open_anomaly'],
  [
    'Obsolescence',
    '/inventaire?alert=obsolescence_n1%2Cobsolescence_n2%2Cend_of_life_passed&sort=end_of_life',
  ],
  ['Fiches à compléter', '/inventaire?alert=record_incomplete'],
];

/** Le nombre affiché par la tuile ou l'entrée de légende. */
function shownNumber(link: HTMLElement): number {
  const number = link.querySelector('.titre-ecran, .tuile-parc__nombre, strong')?.textContent;
  return Number((number ?? '').replace(/\s/g, ''));
}

const baudriers = () => store.equipmentTypes().find((t) => t.name === 'Baudrier')?.categoryId ?? '';

describe('Chaque tuile mène au bon filtre', () => {
  it.each(TILE_LINKS)('%s → %s', async (label, href) => {
    const user = userEvent.setup();
    const router = renderAt('/accueil');
    const link = await tile(label);
    expect(link.getAttribute('href')).toBe(href);
    await user.click(link);
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(href);
  });

  it('Obsolescence ouvre l’inventaire trié par obsolescence, ses groupes séparés (demande du 05/12)', async () => {
    const user = userEvent.setup();
    renderAt('/accueil');
    await user.click(await tile('Obsolescence'));
    const list = await listeInventaire();
    expect(
      screen.getByRole('button', {
        name: /^Trier, actuellement\s:\sobsolescence la plus proche$/,
      }),
    ).toBeTruthy();
    const headings = [...list.querySelectorAll('.ligne-groupe')].map((li) => li.textContent);
    // La liste filtrée n'a que les échéances d'obsolescence : pas de groupe « Autres ».
    expect(headings[0]).toBe('Obsolète');
    expect(headings).not.toContain('Autres équipements');
  });

  const scopes: [string, () => string][] = [
    ['tout le parc', () => ''],
    ['Aplemont, catégorie des baudriers', () => `?siteId=${aplemont()}&categoryId=${baudriers()}`],
  ];
  it.each<[string, string, () => string]>(
    TILE_LINKS.flatMap(([label]) =>
      scopes.map(([name, search]): [string, string, () => string] => [label, name, search]),
    ),
  )('%s, %s : le total de la liste est le nombre de la tuile', async (label, _scope, search) => {
    const user = userEvent.setup();
    const router = renderAt(`/accueil${search()}`);
    const link = await tile(label);
    // Attendre les nombres du site et de la catégorie choisis.
    const scope = new URLSearchParams(search());
    await within(document.querySelector('.tuile-parc') as HTMLElement).findByText(
      plain(
        formatCount(
          store.dashboardSummary({
            siteId: scope.get('siteId') ?? undefined,
            categoryId: scope.get('categoryId') ?? undefined,
          }).inService,
        ),
      ),
    );
    const shown = shownNumber(link);
    await user.click(link);
    expect(router.state.location.pathname).toBe('/inventaire');
    // Obsolescence ouvre la liste triée (demande du 05/12) : le nombre le rappelle.
    const { sort } = readFilters(new URLSearchParams(router.state.location.search));
    expect(await screen.findByText(plain(countText(shown, false, sort)))).toBeTruthy();
  });

  it.each<[string, () => string]>([
    ['tout le parc', () => ''],
    ['Aplemont, catégorie des baudriers', () => `?siteId=${aplemont()}&categoryId=${baudriers()}`],
  ])(
    'demande du 06/12 (H111) : Réservés ouvre l’inventaire « Réservé » sous les quantités réservées, dont le total est le nombre de la tuile (%s)',
    async (_, search) => {
      const user = userEvent.setup();
      const router = renderAt(`/accueil${search()}`);
      const scope = new URLSearchParams(search());
      const summary = store.dashboardSummary({
        siteId: scope.get('siteId') ?? undefined,
        categoryId: scope.get('categoryId') ?? undefined,
      });
      const link = await tile('Réservés');
      await within(link).findByText(plain(formatCount(summary.reservedNext30Days)));
      await user.click(link);
      expect(router.state.location.pathname).toBe('/inventaire');
      expect(readFilters(new URLSearchParams(router.state.location.search)).availability).toEqual([
        'reserved',
      ]);
      const bloc = await screen.findByRole('region', { name: 'Quantités réservées' });
      const lignes = await within(bloc).findAllByRole('listitem');
      const total = lignes.reduce(
        (sum, li) => sum + Number(/ · (\d+) /.exec(li.textContent)?.[1] ?? 'NaN'),
        0,
      );
      expect(total).toBe(summary.reservedNext30Days);
      expect(
        within(bloc).getByText(
          `${String(total)} sur les 30 prochains jours, par sortie, type et site`,
        ),
      ).toBeTruthy();
      // S8 : la sortie falaise, du 06/12 au 07/12, à Aplemont ; un type, jamais un modèle (RM-27).
      expect(lignes.map((li) => li.textContent)).toEqual(
        expect.arrayContaining([
          'Sortie falaise, 06/12 au 07/12/2026 · 6 cordes à simple · Aplemont',
          'Sortie falaise, 06/12 au 07/12/2026 · 24 dégaines · Aplemont',
        ]),
      );
      // Demande du 06/12 : chaque ligne mène à la fiche de sa sortie (OPS-05).
      const falaise = store.dataset.outings.find((o) => o.title === 'Sortie falaise');
      const lien = within(bloc).getByRole('link', {
        name: 'Sortie falaise, 06/12 au 07/12/2026 · 24 dégaines · Aplemont',
      });
      expect(lien.getAttribute('href')).toBe(`/sorties/${falaise?.id ?? ''}`);
      expect(within(bloc).getAllByRole('link')).toHaveLength(lignes.length);
      await user.click(lien);
      expect(router.state.location.pathname).toBe(`/sorties/${falaise?.id ?? ''}`);
      expect(await screen.findByRole('heading', { name: 'Sortie falaise' })).toBeTruthy();
    },
  );

  it('les parts de la barre du parc mènent aux mêmes filtres que la légende, hors du clavier', async () => {
    renderAt('/accueil');
    await tile('Parc en service');
    const parts = [...document.querySelectorAll<HTMLAnchorElement>('.tuile-parc .barre a')];
    expect(parts.map((a) => a.getAttribute('href'))).toEqual([
      '/inventaire?verdictFilter=usable',
      '/inventaire?verdictFilter=not_usable',
    ]);
    expect(parts.every((a) => a.tabIndex === -1)).toBe(true);
  });
});

describe('Onglet Alertes', () => {
  it('chaque alerte : gravité, nombre et libellé, dans l’ordre de l’API', async () => {
    const user = userEvent.setup();
    renderAt('/accueil');
    await user.click(await screen.findByRole('tab', { name: 'Alertes' }));
    const expected = store.alerts({}).items;
    const rows = await screen.findAllByRole('link', { name: /Critique|Haute|Moyenne|Basse/ });
    expect(rows.map((r) => r.textContent)).toEqual(
      expected.map(
        (a) =>
          `${{ critical: 'Critique', high: 'Haute', medium: 'Moyenne', low: 'Basse' }[a.severity]}${String(a.count)}${alertLabel(a.type, a.count)}`,
      ),
    );
    // Sur téléphone, la condition ne s'affiche pas (maquettes, 03/12).
    expect(document.querySelector('.ep-alerte__condition')).toBeNull();
  });

  it.each([
    ['inspection_overdue', '/inventaire?alert=inspection_overdue'],
    ['open_anomaly', '/inventaire?alert=open_anomaly'],
    ['record_incomplete', '/inventaire?alert=record_incomplete'],
  ] as const)('%s ouvre %s', async (type, href) => {
    renderAt('/accueil?onglet=alertes');
    const count = store.alerts({}).items.find((a) => a.type === type)?.count ?? 0;
    const row = await screen.findByRole('link', {
      name: new RegExp(`${String(count)}${alertLabel(type, count)}$`),
    });
    expect(row.getAttribute('href')).toBe(href);
  });

  it('P1 : l’alerte ouvre l’inventaire déjà filtré, avec le site choisi', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/accueil?onglet=alertes&siteId=${aplemont()}`);
    const count =
      store.alerts({ siteId: aplemont() }).items.find((a) => a.type === 'inspection_overdue')
        ?.count ?? 0;
    await user.click(
      await screen.findByRole('link', {
        name: new RegExp(alertLabel('inspection_overdue', count)),
      }),
    );
    expect(router.state.location.pathname).toBe('/inventaire');
    expect(
      await screen.findByRole('button', { name: 'Retirer le filtre Contrôle échu' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retirer le filtre Aplemont' })).toBeTruthy();
    expect(
      await screen.findByText(`${String(count)} équipement${count > 1 ? 's' : ''}, hors rebutés`),
    ).toBeTruthy();
  });
});

describe('La carte Empruntés, deux vues favorites de l’Inventaire (décision du 15/12)', () => {
  const asUser = (name: string) => {
    const u = store.dataset.users.find((x) => x.displayName === name);
    if (!u) throw new Error(name);
    store.setUser(u.id);
  };

  it('deux parties, chacune avec son nom ; « Par sortie » ouvre les empruntés triés par sortie', async () => {
    const user = userEvent.setup();
    const router = renderAt('/accueil');
    const total = store.dashboardSummary({}).onLoan.total;
    const card = await carteEmpruntes();
    const parts = within(card).getAllByRole('link');
    expect(parts.map((p) => p.getAttribute('aria-label'))).toEqual([
      `Empruntés, ${String(total)}, par sortie`,
      `Empruntés, ${String(total)}, par emprunteur`,
    ]);
    // Le texte visible est contenu dans le nom (WCAG 2.5.3).
    expect(parts.map((p) => p.textContent)).toEqual(['Par sortie', 'Par emprunteur']);
    await user.click(within(card).getByRole('link', { name: /par sortie$/ }));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      '/inventaire?availability=on_loan&sort=outing',
    );
    const list = await listeInventaire();
    const headings = [...list.querySelectorAll('.ligne-groupe')].map((li) => li.textContent);
    expect(headings).toContain('Sortie couenne');
    // Le total de la liste est le nombre de la carte.
    expect(
      await screen.findByText(new RegExp(`^${String(total)} équipements?, hors rebutés · tri`)),
    ).toBeTruthy();
  });

  it('« Par emprunteur » ouvre les empruntés triés par emprunteur', async () => {
    const user = userEvent.setup();
    const router = renderAt('/accueil');
    const card = await carteEmpruntes();
    await user.click(within(card).getByRole('link', { name: /par emprunteur$/ }));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      '/inventaire?availability=on_loan&sort=borrower',
    );
    const list = await listeInventaire();
    const headings = [...list.querySelectorAll('.ligne-groupe')].map((li) => li.textContent);
    expect(headings).toContain('Léa Bernard');
  });

  it('sans borrower.read, la carte n’a qu’une partie, par sortie', async () => {
    asUser('J. Durand');
    renderAt('/accueil');
    const total = store.dashboardSummary({}).onLoan.total;
    const link = await screen.findByRole('link', {
      name: `Empruntés, ${String(total)}, par sortie`,
    });
    expect(link.getAttribute('href')).toBe('/inventaire?availability=on_loan&sort=outing');
    expect(screen.queryByRole('link', { name: /par emprunteur$/ })).toBeNull();
  });

  it('l’ancienne adresse d’un onglet d’emprunts ouvre les indicateurs', async () => {
    renderAt('/accueil?onglet=sorties');
    expect(
      (await screen.findByRole('tab', { name: 'Indicateurs' })).getAttribute('aria-selected'),
    ).toBe('true');
  });
});
