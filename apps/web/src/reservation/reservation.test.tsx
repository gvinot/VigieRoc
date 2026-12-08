// @vitest-environment jsdom
/**
 * Phase B, section 11 (validée le 07/12), à l'écran : la barre de l'adhérent, Réserver (P11,
 * étapes 1 à 4), la décision du responsable du matériel, Mon compte, et la licence notée par le
 * trésorier. L'écran affiche ce que l'API simulée décide.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import type { QueryClient } from '@tanstack/react-query';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

function renderAt(path: string, client: QueryClient = createQueryClient()) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Étapes 1 à 3 : le 19 et le 20/12, Louis Blanc, les Calanques, deux casques. */
async function fill(user: UserEvent) {
  await user.type(await screen.findByLabelText('Du'), '2026-12-19');
  await user.type(screen.getByLabelText('Au'), '2026-12-20');
  await user.click(await screen.findByRole('button', { name: 'Louis Blanc' }));
  await user.type(screen.getByLabelText('Lieu de la sortie'), 'Calanques');
  const list = await screen.findByRole('list', { name: 'Quantités à réserver' });
  const add = within(list).getByRole('button', { name: /^Casques\s: ajouter$/ });
  await user.click(add);
  await user.click(add);
}

describe('La barre de l’adhérent (section 11, H156)', () => {
  it.each([
    ['N. Girard', ['Inventaire', 'Réserver', 'Mon compte']],
    ['A. Roux', ['Accueil', 'Inventaire', 'Opérations', 'Plus']],
  ])('%s : %o, et Scanner', async (name, links) => {
    asUser(name);
    renderAt('/inventaire');
    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
    await within(nav).findByRole('link', { name: links[1] ?? '' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(links);
    expect(within(nav).getByRole('button', { name: 'Scanner' })).toBeTruthy();
  });

  it('l’adresse de départ mène l’adhérent à l’Inventaire', async () => {
    asUser('N. Girard');
    const router = renderAt('/');
    await screen.findByRole('navigation', { name: 'Navigation principale' });
    expect(router.state.location.pathname).toBe('/inventaire');
  });
});

describe('Le scanner d’un adhérent (correction du 08/12, H168)', () => {
  it.each([
    ['N. Girard', 'Inventaire'],
    ['J. Durand', 'Inventaire'],
    ['M. Garnier', 'Accueil'],
    ['A. Roux', 'Accueil'],
  ])('%s, scanner ouvert directement : Retour mène à l’%s', async (name, parent) => {
    asUser(name);
    const user = userEvent.setup();
    const client = createQueryClient();
    renderAt('/scanner', client);
    await waitFor(() => {
      expect(client.getQueryData(['me'])).toBeDefined();
    });
    await user.click(await screen.findByRole('button', { name: 'Retour' }));
    expect(await screen.findByRole('heading', { level: 1, name: parent })).toBeTruthy();
  });

  it.each([
    // « En rafale » ouvre le retour : seulement avec loan.write.
    ['N. Girard', false],
    ['M. Garnier', false],
    ['A. Roux', true],
    ['C. Martin', true],
  ])('%s : sélecteur « Unitaire / En rafale » affiché %s', async (name, shown) => {
    asUser(name);
    const client = createQueryClient();
    renderAt('/scanner', client);
    await waitFor(() => {
      expect(client.getQueryData(['me'])).toBeDefined();
    });
    expect(screen.queryByRole('group', { name: 'Mode de scan' }) !== null).toBe(shown);
    expect(screen.queryByRole('button', { name: 'En rafale' }) !== null).toBe(shown);
  });
});

describe('Réserver (P11, étapes 1 à 4)', () => {
  it('adhérent à jour : « En attente d’acceptation », sans rappel', async () => {
    asUser('N. Girard');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    expect(await screen.findByRole('heading', { name: 'En attente d’acceptation' })).toBeTruthy();
    expect(screen.getByText('2 casques')).toBeTruthy();
    expect(screen.queryByText(/pensez à payer votre cotisation/)).toBeNull();
  });

  it('adhérent sans cotisation : le rappel de la cotisation', async () => {
    asUser('S. Vidal');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    expect(
      await screen.findByText(
        'Si votre réservation est acceptée, pensez à payer votre cotisation.',
      ),
    ).toBeTruthy();
  });

  it.each([
    ['P. Dumas', /votre licence n’est pas enregistrée/],
    ['L. Henry', /votre majorité n’est pas confirmée/],
  ])('%s : refusée, avec la raison de l’API', async (name, reason) => {
    asUser(name);
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
  });
});

describe('Accepter, puis Mon compte (P11, étape 5, Q68)', () => {
  it('le responsable accepte ; l’adhérent voit le lieu d’emprunt', async () => {
    asUser('N. Girard');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    await screen.findByRole('heading', { name: 'En attente d’acceptation' });
    cleanup();

    asUser('A. Roux');
    renderAt('/operations/reservations');
    await user.click(await screen.findByRole('button', { name: /Nina Girard/ }));
    const lieu = await screen.findByRole('group', { name: "Lieu d'emprunt" });
    await user.click(within(lieu).getByRole('button', { name: 'Aplemont' }));
    await user.click(screen.getByRole('button', { name: "Accepter, lieu d'emprunt Aplemont" }));
    const email = await screen.findByRole('region', { name: "Email à l'adhérent" });
    expect(email.textContent).toMatch(/Lieu d'emprunt\s: Aplemont\./);
    cleanup();

    asUser('N. Girard');
    renderAt('/compte');
    const list = await screen.findByRole('list', { name: 'Mes réservations' });
    expect(list.textContent).toContain('Acceptée');
    expect(list.textContent).toMatch(/Lieu d'emprunt\s: Aplemont\./);
  });
});

describe('Licence notée par le trésorier (H160)', () => {
  it('B. Morel note la licence de Pierre Dumas', async () => {
    asUser('B. Morel');
    const user = userEvent.setup();
    renderAt('/adherents');
    await user.click(await screen.findByRole('button', { name: /Pierre Dumas/ }));
    await user.click(await screen.findByRole('button', { name: 'Noter la licence payée' }));
    expect(await screen.findByText('Payée le 02/12/2026.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Envoyer l’invitation' })).toBeNull();
  });
});
