// @vitest-environment jsdom
/**
 * Q104 (décision de Guillaume du 16/12) : le nom interne, quand il existe, s'affiche aussi sous le
 * modèle dans les lignes du sac et de la file des contrôles. L'écran affiche le nom que l'API
 * donne. Le prêt, le retour et la remise le lisent de la même façon (tests de l'API simulée).
 * Réponse du club du 18/12 (suite de Q104) : aussi sous le modèle de l'écran d'une anomalie, de
 * l'en-tête du contrôle et de l'historique de la fiche.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './api/queries';
import { createHandlers } from './mock/handlers';
import { MockStore } from './mock/store';
import { appRoutes } from './routes';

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
  const user = store.dataset.users.find((u) => u.displayName === 'A. Roux');
  if (!user) throw new Error('A. Roux');
  store.setUser(user.id);
});
afterEach(() => {
  cleanup();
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
}

/** Donne un nom interne à un équipement, comme « Modifier l'équipement ». */
function name(code: string, internalName: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  store.updateEquipment(eq.id, { version: eq.version, internalName }, `nom-${code}`);
}

const rowOf = (list: HTMLElement, code: string) =>
  within(list).getByText(code).closest('li') as HTMLElement;

describe('Q104 : le nom interne sous le modèle', () => {
  it('dans le sac, seulement pour l’équipement qui en a un', async () => {
    const [named, plain] = store.dataset.equipment
      .filter((e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId)
      .map((e) => e.internalCode);
    if (!named || !plain) throw new Error('équipements');
    name(named, 'Corde rouge du mur');
    store.addToBasket({ codes: [named, plain] }, 'nom-interne-sac');
    renderAt('/sac');
    const list = await screen.findByRole('list', { name: /2 équipements/i });
    expect(within(rowOf(list, named)).getByText('Corde rouge du mur')).toBeTruthy();
    expect(within(rowOf(list, plain)).queryByText('Corde rouge du mur')).toBeNull();
  });

  it('dans la file des contrôles', async () => {
    const due = store.inspectionsDue().items[0];
    if (!due) throw new Error('contrôle à faire');
    name(due.code, 'Baudrier du mur');
    renderAt('/operations');
    await screen.findByRole('heading', { name: 'Contrôles à faire' });
    const row = (await screen.findByText(due.code)).closest('li') as HTMLElement;
    expect(within(row).getByText('Baudrier du mur')).toBeTruthy();
  });
});

describe('Réponse du club du 18/12 : le nom interne sur l’anomalie, le contrôle et l’historique', () => {
  it('sous le modèle de l’écran d’une anomalie', async () => {
    const anomaly = store.dataset.anomalies.find((a) => a.status === 'open');
    const eq = store.dataset.equipment.find((e) => e.id === anomaly?.equipmentId);
    if (!anomaly || !eq) throw new Error('anomalie ouverte');
    name(eq.internalCode, 'Casque du mur');
    renderAt(`/anomalies/${anomaly.id}`);
    // Le titre de l'équipement : le code, le modèle, puis le nom interne.
    const code = await screen.findByText(eq.internalCode, { selector: 'p.code' });
    expect(within(code.parentElement as HTMLElement).getByText('Casque du mur')).toBeTruthy();
  });

  it('dans l’en-tête du contrôle', async () => {
    const due = store.inspectionsDue().items[0];
    if (!due) throw new Error('contrôle à faire');
    name(due.code, 'Baudrier du mur');
    renderAt(`/equipement/${due.code}/controle`);
    await screen.findByText(/^Étape 1 sur 2/);
    expect(screen.getByText('Baudrier du mur')).toBeTruthy();
  });

  it('sous le modèle de l’historique, et pas sans nom interne', async () => {
    const [named, plain] = store.dataset.equipment
      .filter((e) => e.safetyStatus !== 'disposed')
      .map((e) => e.internalCode);
    if (!named || !plain) throw new Error('équipements');
    name(named, 'Corde rouge du mur');
    renderAt(`/equipement/${named}/historique`);
    expect(await screen.findByText('Corde rouge du mur')).toBeTruthy();
    cleanup();
    renderAt(`/equipement/${plain}/historique`);
    await screen.findByRole('heading', { name: 'Historique' });
    expect(screen.queryByText('Corde rouge du mur')).toBeNull();
  });
});
