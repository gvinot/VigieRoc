// @vitest-environment jsdom
/**
 * TDB-01 · Accueil sur téléphone (P1), sur l'API simulée, d'après AccueilMobile et
 * AccueilAlertesMobile : deux onglets, Indicateurs d'abord, les filtres Site et Catégorie communs
 * aux deux, et chaque alerte qui ouvre l'inventaire déjà filtré. Chaque nombre affiché est celui de
 * l'API.
 */
import type { DashboardSummary } from '@app/contracts';
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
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
    const tile = await screen.findByRole('group', { name });
    expect(
      within(tile).getByText(plain(formatCount(value(store.dashboardSummary({}))))),
    ).toBeTruthy();
  });

  it('les sous-titres viennent aussi de l’API', async () => {
    renderAt('/accueil');
    const s = store.dashboardSummary({});
    const park = await screen.findByRole('group', { name: 'Parc en service' });
    expect(within(park).getByText(plain(formatCount(s.usable)))).toBeTruthy();
    expect(within(park).getByText(plain(formatCount(s.notUsable.total)))).toBeTruthy();
    const loans = screen.getByRole('group', { name: 'Empruntés' });
    expect(within(loans).getByText(`${String(s.onLoan.overdue)} en retard`)).toBeTruthy();
    const anomalies = screen.getByRole('group', { name: 'Anomalies ouvertes' });
    expect(within(anomalies).getByText('2 majeures, 1 mineure')).toBeTruthy();
    const obsolescence = screen.getByRole('group', { name: 'Obsolescence' });
    const { n1, n2, passed } = s.obsolescence;
    expect(
      within(obsolescence).getByText(
        `N-1 : ${String(n1)} · N-2 : ${String(n2)} · dépassée : ${String(passed)}`,
      ),
    ).toBeTruthy();
  });

  it('le filtre Site change les nombres et vaut aussi pour les alertes', async () => {
    const user = userEvent.setup();
    renderAt('/accueil');
    await screen.findByRole('group', { name: 'Parc en service' });
    await user.selectOptions(screen.getByLabelText('Site'), 'Aplemont');
    const scoped = store.dashboardSummary({ siteId: aplemont() });
    const park = screen.getByRole('group', { name: 'Parc en service' });
    expect(await within(park).findByText(plain(formatCount(scoped.inService)))).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Alertes' }));
    expect(screen.getByLabelText<HTMLSelectElement>('Site').value).toBe(aplemont());
    const expected = store.alerts({ siteId: aplemont() }).items;
    const rows = await screen.findAllByRole('link', { name: /Critique|Haute|Moyenne|Basse/ });
    expect(rows).toHaveLength(expected.length);
  });

  it('le filtre Catégorie propose les catégories des types du parc', async () => {
    renderAt('/accueil');
    const names = [...new Set(store.equipmentTypes().map((t) => t.categoryName))];
    await screen.findByRole('option', { name: names[0] ?? '' });
    const select = screen.getByLabelText<HTMLSelectElement>('Catégorie');
    expect([...select.options].map((o) => o.text)).toEqual(['Toutes', ...names]);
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
