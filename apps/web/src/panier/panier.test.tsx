// @vitest-environment jsdom
/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») : le scanner en rafale remplit le panier ; l'écran Panier, ses
 * équipements avec leur verdict, et ses actions groupées, chacune un par un ; contrôler en file,
 * avec la progression et « Passer ». Sur l'API simulée.
 *
 * Jeu fictif au 02/12 : RAQ-00213 emprunté (S6) ; MOU-00061, composant de DEG-00059 (S5) ;
 * BAU-00008 et BAU-00009, baudriers d'Aplemont prêtables en perso.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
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
  asUser('A. Roux');
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

function renderAt(entries: readonly string[]) {
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [...entries],
    initialIndex: entries.length - 1,
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

let keyCounter = 0;
/** Remplit le panier de l'utilisateur courant, comme le ferait une rafale. */
function fill(codes: readonly string[]) {
  store.addToBasket({ codes: [...codes] }, `panier-ui-${String(++keyCounter)}`);
}
const basketCodes = () => store.basket().items.map((i) => i.code);

/**
 * Un appui sur la ligne de `code`, immobile, tenu 600 ms puis relâché. Le clic du doigt qui se
 * lève arrive sur ce qui est alors sous lui : la case à cocher qui a remplacé le lien.
 */
async function press(code: string) {
  const row = screen.getAllByRole('link').find((l) => l.textContent.startsWith(code));
  if (!row) throw new Error(code);
  fireEvent.pointerDown(row, { button: 0, clientX: 100, clientY: 100, pointerType: 'touch' });
  await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
  const under = screen.queryByRole('checkbox', { name: new RegExp(code) })?.closest('label') ?? row;
  fireEvent.pointerUp(under, { pointerType: 'touch' });
  fireEvent.click(under);
}

async function typeCode(user: UserEvent, code: string, submit: string) {
  await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
  const field = screen.getByLabelText("Code de l'équipement");
  await user.clear(field);
  await user.type(field, code);
  await user.click(screen.getByRole('button', { name: submit }));
}

describe('Le scanner en rafale remplit le sac', () => {
  it('chaque scan répond avec son verdict, le compteur suit, puis « Voir le sac »', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/accueil', '/scanner']);
    await user.click(await screen.findByRole('button', { name: 'En rafale' }));
    await screen.findByRole('button', { name: 'En rafale', pressed: true });
    expect(router.state.location.search).toBe('?mode=rafale');

    await typeCode(user, 'BAU-00008', 'Ajouter au sac');
    expect(await screen.findByText('BAU-00008 · Prêtable')).toBeTruthy();
    expect(await screen.findByText('1 équipement dans le sac')).toBeTruthy();

    // Un équipement emprunté entre aussi au panier, avec son verdict (H201).
    await typeCode(user, 'RAQ-00213', 'Ajouter au sac');
    expect(await screen.findByText('2 équipements dans le sac')).toBeTruthy();
    await typeCode(user, 'BAU-00008', 'Ajouter au sac');
    expect(await screen.findByText(/déjà dans le sac$/)).toBeTruthy();
    expect(screen.getByText('2 équipements dans le sac')).toBeTruthy();

    await typeCode(user, 'XYZ-99999', 'Ajouter au sac');
    expect(within(await screen.findByRole('alert')).getByText('Code refusé')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Voir le sac (2)' }));
    const list = await screen.findByRole('list', { name: '2 équipements' });
    expect(
      within(list)
        .getAllByRole('link')
        .map((l) => l.textContent.slice(0, 9)),
    ).toEqual(['BAU-00008', 'RAQ-00213']);
    expect(basketCodes()).toEqual(['BAU-00008', 'RAQ-00213']);
  });

  it.each([
    // Décision du 12/12 : le sélecteur suit les actions groupées, plus seulement loan.write.
    ['A. Roux', true],
    ['B. Morel', true],
    ['M. Garnier', false],
    ['J. Durand', false],
  ])('%s : sélecteur « Unitaire / En rafale » %s', async (name, shown) => {
    asUser(name);
    renderAt(['/scanner']);
    await screen.findByRole('button', { name: /Saisir le code/ });
    await waitFor(() => {
      expect(screen.queryByRole('group', { name: 'Mode de scan' }) !== null).toBe(shown);
    });
  });
});

describe('L’écran Sac', () => {
  it('l’icône de l’en-tête apparaît dès que le sac n’est pas vide, avec son nombre', async () => {
    renderAt(['/accueil']);
    await screen.findByRole('heading', { name: 'Accueil' });
    expect(screen.queryByRole('link', { name: /^Sac/ })).toBeNull();
    cleanup();

    fill(['BAU-00008', 'BAU-00009']);
    renderAt(['/accueil']);
    expect(await screen.findByRole('link', { name: 'Sac, 2 équipements' })).toBeTruthy();
  });

  it.each([
    ['/panier', '/sac'],
    ['/panier/deplacer', '/sac/deplacer'],
    ['/panier/remise', '/sac/remise'],
  ])('Q95 (décision du 16/12) : %s mène à %s', async (from, to) => {
    fill(['BAU-00008']);
    const router = renderAt(['/accueil', from]);
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe(to);
    });
  });

  it('retirer un équipement, puis tout vider après confirmation', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008', 'BAU-00009', 'RAQ-00213']);
    renderAt(['/accueil', '/sac']);
    await screen.findByRole('list', { name: '3 équipements' });

    await user.click(screen.getByRole('button', { name: 'Retirer BAU-00009 du sac' }));
    await screen.findByRole('list', { name: '2 équipements' });
    expect(basketCodes()).toEqual(['BAU-00008', 'RAQ-00213']);

    await user.click(screen.getByRole('button', { name: 'Tout vider' }));
    const sheet = await screen.findByRole('dialog', { name: 'Vider le sac ?' });
    await user.click(within(sheet).getByRole('button', { name: 'Tout vider' }));
    expect(await screen.findByText('Le sac est vide.')).toBeTruthy();
    expect(basketCodes()).toEqual([]);
  });

  it.each([
    [
      'A. Roux',
      [
        'Prêter',
        'Enregistrer le retour',
        'Remettre pour une sortie',
        'Déplacer',
        'Imprimer les étiquettes',
        'Contrôler',
      ],
    ],
    // Q93 (18/12) : encadrant, il imprime les étiquettes.
    [
      'B. Morel',
      [
        'Prêter',
        'Enregistrer le retour',
        'Remettre pour une sortie',
        'Déplacer',
        'Imprimer les étiquettes',
      ],
    ],
  ])('%s : les actions groupées selon ses permissions', async (name, labels) => {
    asUser(name);
    fill(['BAU-00008']);
    renderAt(['/accueil', '/sac']);
    const section = await screen.findByRole('region', { name: 'Actions groupées' });
    expect(
      within(section)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(labels);
  });
});

describe('Déplacer (OPS-10) : un par un, les refusés restent dans le sac', () => {
  it('BAU-00008 se déplace ; RAQ-00213, emprunté, reste avec sa raison', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008', 'RAQ-00213']);
    renderAt(['/accueil', '/sac']);
    await user.click(await screen.findByRole('button', { name: 'Déplacer' }));
    await screen.findByRole('heading', { name: 'Déplacer' });
    await user.selectOptions(await screen.findByLabelText('Site'), 'Louis Blanc');
    await user.click(screen.getByRole('button', { name: 'Déplacer 2 équipements' }));

    await screen.findByRole('heading', { name: 'Mouvement enregistré' });
    const refused = screen.getByRole('alert');
    expect(within(refused).getByText('RAQ-00213 refusé, resté dans le sac')).toBeTruthy();
    expect(within(refused).getByText(/^RAQ-00213 : emprunté/)).toBeTruthy();
    expect(basketCodes()).toEqual(['RAQ-00213']);
  });
});

describe('Prêter depuis le sac (P5)', () => {
  it('le matériel vient du sac ; le refusé n’est pas prêté et y reste', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008', 'RAQ-00213']);
    renderAt(['/accueil', '/sac']);
    await user.click(await screen.findByRole('button', { name: 'Prêter' }));
    const list = await screen.findByRole('list', { name: 'Matériel du prêt' });
    await waitFor(() => {
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    });
    expect(
      await screen.findByText('RAQ-00213 ne sera pas prêté. Il reste dans le sac.'),
    ).toBeTruthy();
  });
});

describe('Contrôler en file (décision du 12/12) : jamais de contrôle groupé', () => {
  const due = () =>
    store
      .inspectionsDue()
      .items.filter((i) => !i.disposalProposed)
      .map((i) => i.code);

  it('depuis le sac : « Contrôle 1 sur 3 », « Passer », puis « Retour au sac »', async () => {
    const user = userEvent.setup();
    const codes = due().slice(0, 3);
    fill(codes);
    const router = renderAt(['/accueil', '/sac']);
    await user.click(await screen.findByRole('button', { name: 'Contrôler' }));
    expect(await screen.findByText('Contrôle 1 sur 3')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/equipement/${codes[0] ?? ''}/controle`);

    await user.click(screen.getByRole('button', { name: 'Passer' }));
    expect(await screen.findByText('Contrôle 2 sur 3')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/equipement/${codes[1] ?? ''}/controle`);
    // Rien n'est enregistré : tout reste dans le panier.
    expect(basketCodes()).toEqual(codes);

    await act(async () => {
      await router.navigate(-1);
    });
    expect(await screen.findByRole('list', { name: '3 équipements' })).toBeTruthy();
  });

  it('l’onglet Contrôles propose « Contrôler la file », dans l’ordre de la file', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/operations']);
    await user.click(await screen.findByRole('button', { name: 'Contrôler la file' }));
    expect(await screen.findByText(`Contrôle 1 sur ${String(due().length)}`)).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/equipement/${due()[0] ?? ''}/controle`);
  });
});

describe('La fiche : « Ajouter au sac », « Retirer du sac »', () => {
  it('le bouton suit le sac de l’API', async () => {
    const user = userEvent.setup();
    renderAt(['/fiche/BAU-00008']);
    await user.click(await screen.findByRole('button', { name: 'Ajouter au sac' }));
    expect(await screen.findByRole('button', { name: 'Retirer du sac' })).toBeTruthy();
    expect(basketCodes()).toEqual(['BAU-00008']);
    expect(await screen.findByRole('link', { name: 'Sac, 1 équipement' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retirer du sac' }));
    expect(await screen.findByRole('button', { name: 'Ajouter au sac' })).toBeTruthy();
    expect(basketCodes()).toEqual([]);
  });
});

describe('Décision du 16/12 : l’appui long ouvre la sélection', () => {
  const ligne = (code: string) =>
    screen.getAllByRole('link').find((l) => l.textContent.startsWith(code)) as HTMLElement;

  it('dans le sac : la ligne est cochée, les actions ne prennent qu’elle', async () => {
    fill(['BAU-00008', 'BAU-00009', 'RAQ-00213']);
    const router = renderAt(['/accueil', '/sac']);
    await screen.findByRole('list', { name: '3 équipements' });

    await press('BAU-00009');
    expect(await screen.findByRole('heading', { name: '1 sélectionné' })).toBeTruthy();
    // Le doigt qui se lève n'a ni ouvert la fiche ni décoché la ligne.
    expect(router.state.location.pathname).toBe('/sac');
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /^BAU-00009/ }).checked).toBe(
      true,
    );
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /^BAU-00008/ }).checked).toBe(
      false,
    );
    const section = screen.getByRole('region', { name: 'Actions groupées' });
    expect(
      within(section)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      'Prêter 1',
      'Enregistrer le retour de 1',
      'Remettre 1 pour une sortie',
      'Déplacer 1',
      'Imprimer 1 étiquette',
      'Contrôler 1',
      'Retirer la sélection',
    ]);
    // Ni retrait par ligne ni « Tout vider » en sélection (H212).
    expect(screen.queryByRole('button', { name: 'Tout vider' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Retirer BAU/ })).toBeNull();
  });

  it('un doigt qui glisse de plus de 10 px défile : pas de sélection', async () => {
    fill(['BAU-00008', 'BAU-00009']);
    renderAt(['/accueil', '/sac']);
    await screen.findByRole('list', { name: '2 équipements' });
    fireEvent.pointerDown(ligne('BAU-00008'), { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(ligne('BAU-00008'), { clientX: 100, clientY: 112 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    expect(screen.queryByRole('heading', { name: /sélectionné/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sac' })).toBeTruthy();
  });

  it('le bouton de sélection reste, pour qui ne fait pas d’appui long', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008']);
    renderAt(['/accueil', '/sac']);
    await user.click(await screen.findByRole('button', { name: 'Sélectionner' }));
    expect(await screen.findByRole('heading', { name: '0 sélectionné' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Prêter' })).toHaveProperty('disabled', true);
  });

  it('déplacer une partie du sac seulement : le reste n’est pas touché', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008', 'BAU-00009', 'RAQ-00213']);
    renderAt(['/accueil', '/sac']);
    await screen.findByRole('list', { name: '3 équipements' });
    await press('BAU-00008');
    await user.click(await screen.findByRole('checkbox', { name: /^BAU-00009/ }));
    await user.click(screen.getByRole('button', { name: 'Déplacer 2' }));

    await screen.findByRole('heading', { name: 'Déplacer' });
    await user.selectOptions(await screen.findByLabelText('Site'), 'Louis Blanc');
    await user.click(screen.getByRole('button', { name: 'Déplacer 2 équipements' }));
    await screen.findByRole('heading', { name: 'Mouvement enregistré' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(basketCodes()).toEqual(['RAQ-00213']);
  });

  it('« Retirer la sélection » ne retire que les cochés', async () => {
    const user = userEvent.setup();
    fill(['BAU-00008', 'BAU-00009', 'RAQ-00213']);
    renderAt(['/accueil', '/sac']);
    await screen.findByRole('list', { name: '3 équipements' });
    await press('RAQ-00213');
    await user.click(await screen.findByRole('checkbox', { name: /^BAU-00008/ }));
    await user.click(screen.getByRole('button', { name: 'Retirer la sélection' }));
    await screen.findByRole('list', { name: '1 équipement' });
    expect(basketCodes()).toEqual(['BAU-00009']);
    expect(screen.getByRole('heading', { name: 'Sac' })).toBeTruthy();
  });

  it('dans l’Inventaire : la sélection s’ouvre, la ligne cochée, avec ses actions', async () => {
    const router = renderAt(['/inventaire']);
    await screen.findByRole('list', { name: 'Équipements' });
    await press('BAU-00008');
    expect(await screen.findByRole('heading', { name: '1 sélectionné' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/inventaire');
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /BAU-00008/ }).checked).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Ajouter au sac' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Contrôler 1' })).toBeTruthy();
  });
});
