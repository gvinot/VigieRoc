// @vitest-environment jsdom
/**
 * L'espace « Plus » sur téléphone, sur l'API simulée : Mon profil (PAR-10), le profil de
 * démonstration et ce que chaque profil peut faire, la réinitialisation, le thème. Ni Finance ni
 * Paramètres ([HYPOTHÈSE H60]).
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import { rolesText } from './PlusScreen';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
  Element.prototype.scrollIntoView = () => undefined;
  // jsdom ne connaît pas le réglage du téléphone : il est clair.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

/** V2 : un baudrier prêtable. */
const V2 = 'BAU-00001';
/** S1 : un baudrier au contrôle échu. */
const S1 = 'BAU-00011';

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** La carte de Mon profil (ListeInfos). */
const profileCard = () => screen.findByLabelText('Mon profil', { selector: 'dl' });
const profileRadio = (name: string) =>
  screen.findByRole('radio', { name: new RegExp(`^${escape(name)}`) });

/** Le profil choisi depuis l'espace « Plus » : Mon profil le montre une fois l'API relue. */
async function chooseProfile(user: UserEvent, name: string) {
  await user.click(await profileRadio(name));
  await within(await profileCard()).findByText(name);
  expect(store.user.displayName).toBe(name);
}

const ACTIONS = ['Prêter', 'Contrôler', 'Signaler une anomalie'] as const;

/** Les actions de la fiche, une fois chargée. */
async function ficheActions(router: ReturnType<typeof renderAt>, code: string) {
  await router.navigate(`/fiche/${code}`);
  await screen.findByRole('heading', { name: code });
  await screen.findByRole('button', { name: 'Signaler une anomalie' });
  return ACTIONS.filter((name) => screen.queryByRole('button', { name }) !== null);
}

describe('L’espace « Plus »', () => {
  it('depuis la barre du bas : profil, à propos, démonstration, réinitialisation, thème ; ni Finance ni Paramètres', async () => {
    const user = userEvent.setup();
    const router = renderAt('/accueil');
    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
    await user.click(within(nav).getByRole('link', { name: 'Plus' }));
    expect(router.state.location.pathname).toBe('/plus');
    expect(
      within(screen.getByRole('navigation', { name: 'Navigation principale' }))
        .getByRole('link', { name: 'Plus' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Mon profil',
      'À propos de la démonstration',
      'Profil de démonstration',
      'Réinitialiser la démonstration',
      'Thème',
      'Diagnostic de la caméra',
    ]);
    expect(screen.queryByText(/Finance/)).toBeNull();
    expect(screen.queryByText(/Paramètres/)).toBeNull();
  });

  it('les dix profils, chacun avec une ligne sur ce que son rôle permet', async () => {
    renderAt('/plus');
    const group = await screen.findByRole('radiogroup', { name: 'Profil de démonstration' });
    await within(group).findByText('A. Roux');
    const radios = within(group).getAllByRole('radio');
    // Les six profils de la section 9 et les quatre adhérents de la section 11 (H158).
    expect(radios).toHaveLength(10);
    for (const u of store.dataset.users) {
      const label = within(group).getByText(u.displayName).closest('label');
      expect(label?.textContent).toBe(`${u.displayName}${u.demoDescription}`);
    }
    // Le profil par défaut est coché.
    expect(((await profileRadio('A. Roux')) as HTMLInputElement).checked).toBe(true);
  });
});

describe('Un écran rendu avec chaque profil montre les bonnes actions', () => {
  it.each([
    // profil, rôles, habilitation, fiche de V2 (prêtable), fiche de S1 (contrôle échu)
    [
      'A. Roux',
      'Responsable du matériel',
      'Habilité',
      ['Prêter', 'Signaler une anomalie'],
      ['Contrôler', 'Signaler une anomalie'],
    ],
    [
      'C. Martin',
      'Encadrant',
      'Habilité',
      ['Prêter', 'Signaler une anomalie'],
      ['Contrôler', 'Signaler une anomalie'],
    ],
    // Le président consulte tout, et signale comme chacun (validé le 07/12).
    [
      'M. Garnier',
      'Président',
      'Non habilité',
      ['Signaler une anomalie'],
      ['Signaler une anomalie'],
    ],
    // Sans habilitation EPI, pas de contrôle (D-11).
    [
      'A. Leroy',
      'Administrateur',
      'Non habilité',
      ['Prêter', 'Signaler une anomalie'],
      ['Signaler une anomalie'],
    ],
    // L'adhérent signale seulement (phase B section 7).
    ['J. Durand', 'Adhérent', 'Non habilité', ['Signaler une anomalie'], ['Signaler une anomalie']],
    // S15 : prête, ne contrôle pas.
    [
      'B. Morel',
      'Trésorier et encadrant',
      'Non habilité',
      ['Prêter', 'Signaler une anomalie'],
      ['Signaler une anomalie'],
    ],
  ])('%s : %s, %s', async (name, roles, qualification, onV2, onS1) => {
    const user = userEvent.setup();
    const router = renderAt('/plus');
    await chooseProfile(user, name);
    const card = await profileCard();
    expect(within(card).getByText(roles)).toBeTruthy();
    expect(within(card).getByText(qualification)).toBeTruthy();

    expect(await ficheActions(router, V2)).toEqual(onV2);
    expect(await ficheActions(router, S1)).toEqual(onS1);
  });

  it('les rôles cumulés se lisent en une phrase', () => {
    expect(rolesText(['member'])).toBe('Adhérent');
    expect(rolesText(['treasurer', 'instructor'])).toBe('Trésorier et encadrant');
    expect(rolesText(['president', 'treasurer', 'equipment_manager'])).toBe(
      'Président, trésorier et responsable du matériel',
    );
    expect(rolesText([])).toBe('Aucun rôle');
  });
});

describe('Réinitialiser la démonstration', () => {
  it('après confirmation : les données du jour et le profil par défaut reviennent', async () => {
    const user = userEvent.setup();
    renderAt('/plus');
    await chooseProfile(user, 'J. Durand');
    const v2 = store.dataset.equipment.find((e) => e.internalCode === V2);
    if (!v2) throw new Error(V2);
    v2.availability = 'missing';

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démonstration' }));
    const dialog = screen.getByRole('dialog', { name: 'Réinitialiser la démonstration ?' });
    // Garder les données ne touche à rien.
    await user.click(within(dialog).getByRole('button', { name: 'Garder les données' }));
    expect(store.user.displayName).toBe('J. Durand');

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démonstration' }));
    await user.click(screen.getByRole('button', { name: 'Réinitialiser' }));
    expect(await screen.findByText('Démonstration réinitialisée.')).toBeTruthy();
    expect(store.user.displayName).toBe('A. Roux');
    expect(store.dataset.equipment.find((e) => e.internalCode === V2)?.availability).toBe(
      'available',
    );
    // L'écran relit l'API : le profil par défaut est coché.
    await within(await profileCard()).findByText('A. Roux');
    expect(((await profileRadio('A. Roux')) as HTMLInputElement).checked).toBe(true);
  });
});

describe('Thème clair ou sombre ([HYPOTHÈSE H62])', () => {
  it('par défaut celui du téléphone ; un choix s’applique tout de suite et reste sur l’appareil', async () => {
    const user = userEvent.setup();
    renderAt('/plus');
    const group = await screen.findByRole('group', { name: 'Thème' });
    const pressed = () =>
      within(group)
        .getAllByRole('button')
        .filter((b) => b.getAttribute('aria-pressed') === 'true')
        .map((b) => b.textContent);
    expect(pressed()).toEqual(['Comme le téléphone']);

    await user.click(within(group).getByRole('button', { name: 'Sombre' }));
    expect(pressed()).toEqual(['Sombre']);
    expect(document.documentElement.dataset['theme']).toBe('sombre');
    expect(window.localStorage.getItem('vigieroc.theme')).toBe('sombre');

    await user.click(within(group).getByRole('button', { name: 'Clair' }));
    expect(document.documentElement.dataset['theme']).toBe('clair');

    // Revenir au téléphone : le choix est oublié, le réglage du téléphone (clair ici) s'applique.
    await user.click(within(group).getByRole('button', { name: 'Comme le téléphone' }));
    expect(document.documentElement.dataset['theme']).toBe('clair');
    expect(window.localStorage.getItem('vigieroc.theme')).toBeNull();
  });
});
