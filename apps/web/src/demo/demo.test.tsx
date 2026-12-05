// @vitest-environment jsdom
/**
 * Phase B, section 9 : le bandeau « Démonstration », visible en permanence avec l'API simulée,
 * ouvre « À propos de la démonstration » (Q56), qui s'ouvre aussi depuis Plus. Dessous, les avis
 * de la démonstration gardée dans le navigateur (Q57), fermés d'un appui.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import { dismissNotice, showNotice } from './avis';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
});
beforeEach(() => {
  store.reset(today);
  vi.stubEnv('VITE_API', 'simulee');
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  dismissNotice('replaced');
  dismissNotice('memory');
});
afterAll(() => {
  vi.useRealTimers();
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

const bandeau = () => screen.queryByRole('link', { name: 'À propos de la démonstration' });

describe('Le bandeau « Démonstration »', () => {
  it.each(['/scanner', '/accueil', '/inventaire', '/operations', '/plus'])(
    'surmonte %s, et ouvre « À propos de la démonstration »',
    async (path) => {
      const user = userEvent.setup();
      const router = renderAt(path);
      await screen.findAllByRole('heading', { level: 1 });
      const link = bandeau();
      expect(link?.textContent).toBe('Démonstration');
      if (!link) throw new Error('bandeau absent');
      await user.click(link);
      expect(router.state.location.pathname).toBe('/demonstration');
      expect(
        await screen.findByRole('heading', { name: 'À propos de la démonstration' }),
      ).toBeTruthy();
    },
  );

  it('absent sans l’API simulée', async () => {
    vi.stubEnv('VITE_API', '');
    renderAt('/plus');
    await screen.findByRole('heading', { name: 'Plus' });
    expect(bandeau()).toBeNull();
  });
});

describe('À propos de la démonstration (Q56)', () => {
  it('le tableau de la section 9 : réel, simulé, pas encore construit', async () => {
    renderAt('/demonstration');
    await screen.findByRole('heading', { name: 'À propos de la démonstration' });
    const groups = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(groups).toEqual([
      'Ce qui est réel',
      'Ce qui est simulé',
      'Pas encore dans le prototype',
    ]);
    const simulated = screen.getByRole('region', { name: 'Ce qui est simulé' });
    expect(within(simulated).getByText(/Vos saisies restent dans ce navigateur/)).toBeTruthy();
    expect(within(simulated).getByText(/effacées par la réinitialisation/)).toBeTruthy();
    expect(within(simulated).getByText(/Fictives/)).toBeTruthy();
  });

  it('[H67] aucun numéro de règle, de question ou d’hypothèse à l’écran', async () => {
    renderAt('/demonstration');
    await screen.findByRole('heading', { name: 'À propos de la démonstration' });
    const text = document.body.textContent;
    expect(text).not.toMatch(/\b(RM-\d+|[QHD]-?\d+|INV-\d+|OPS-\d+|P\d+)\b/);
  });

  it('s’ouvre aussi depuis Plus, et Retour y revient', async () => {
    const user = userEvent.setup();
    const router = renderAt('/plus');
    const section = await screen.findByRole('region', { name: 'À propos de la démonstration' });
    await user.click(within(section).getByRole('link', { name: /Ce qui est réel/ }));
    expect(router.state.location.pathname).toBe('/demonstration');
    await user.click(await screen.findByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe('/plus');
  });
});

describe('Les avis de la démonstration gardée (Q57)', () => {
  it.each([
    ['replaced', 'Démonstration repartie de zéro', /données fictives du jour/],
    ['memory', 'Démonstration non gardée', /perdues au prochain chargement/],
  ] as const)('%s : dit sous le bandeau, fermé d’un appui', async (notice, title, text) => {
    const user = userEvent.setup();
    renderAt('/scanner');
    await screen.findByRole('heading', { name: 'Scanner' });
    act(() => {
      showNotice(notice);
      showNotice(notice);
    });
    expect(screen.getAllByText(title)).toHaveLength(1);
    expect(screen.getByText(text)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByText(title)).toBeNull();
  });
});
