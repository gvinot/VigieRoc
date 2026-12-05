// @vitest-environment jsdom
/**
 * INV-03 · Nouvel équipement sur téléphone, sur l'API simulée, d'après EquipementNouveauMobile et
 * EquipementCreeMobile : la saisie et sa confirmation de sortie ; « Équipement créé », avec
 * « Contrôler maintenant » (P7, contrôle de mise en service) et « Créer un autre, identique ».
 */
import { isoDate, nextInternalCode } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';

const today = isoDate('2026-12-03');
const now = new Date('2026-12-03T10:15:00.000Z');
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

const HARNESS = 'Baudrier réglable, taille M · Fabricant A';
const codes = () => store.dataset.equipment.map((e) => e.internalCode);
const NEW = ['/inventaire', '/inventaire/nouveau'] as const;

/** La saisie de la maquette : un baudrier d'Aplemont, fabriqué en mars 2026. */
async function fill(user: UserEvent, serial = '21B0477') {
  await screen.findByRole('option', { name: HARNESS });
  await screen.findByRole('option', { name: 'Aplemont' });
  await user.selectOptions(screen.getByLabelText('Modèle'), HARNESS);
  if (serial) await user.type(screen.getByLabelText('N° de série'), serial);
  await user.type(screen.getByLabelText('Fabrication'), '03/2026');
  await user.selectOptions(screen.getByLabelText('Site'), 'Aplemont');
  const location = screen.getByLabelText<HTMLSelectElement>('Emplacement');
  await user.selectOptions(location, location.options[1]?.text ?? '');
}

const submit = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: "Créer l'équipement" }));

describe('La saisie', () => {
  it('le + de l’inventaire ouvre la saisie, sans barre du bas', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/inventaire']);
    await user.click(await screen.findByRole('link', { name: 'Nouvel équipement' }));
    expect(router.state.location.pathname).toBe('/inventaire/nouveau');
    expect(await screen.findByRole('heading', { name: 'Nouvel équipement' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();
    for (const label of [
      'Modèle',
      'N° de série',
      'Fabrication',
      'Mise en service',
      'Site',
      'Emplacement',
    ]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    expect(screen.getByText('Au mois près')).toBeTruthy();
    expect(screen.getByText('Au mois près ; vide : au premier prêt')).toBeTruthy();
  });

  it('le catalogue, sans les ensembles ; un modèle absent renvoie vers l’ordinateur', async () => {
    renderAt([...NEW]);
    const select = await screen.findByLabelText<HTMLSelectElement>('Modèle');
    await screen.findByRole('option', { name: HARNESS });
    const options = [...select.options].map((o) => o.text);
    expect(options).toContain(HARNESS);
    expect(options.some((o) => o.startsWith('Dégaine'))).toBe(false);
    expect(screen.getByText(/Type, notice et durées de vie viennent du modèle\./)).toBeTruthy();
    expect(
      screen.getByText(/Modèle absent du catalogue : il se crée depuis un ordinateur\./),
    ).toBeTruthy();
  });

  it('la liste des modèles se filtre pendant la frappe ; sans résultat, l’écran le dit', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    const select = await screen.findByLabelText<HTMLSelectElement>('Modèle');
    await screen.findByRole('option', { name: HARNESS });
    const shown = () => [...select.options].slice(1).map((o) => o.text);
    const all = shown();
    const search = screen.getByLabelText('Chercher un modèle');
    expect(screen.getByText('Désignation, marque ou type.')).toBeTruthy();

    // Par le type : tous les baudriers du catalogue, et rien d'autre.
    await user.type(search, 'baudrier');
    const harnesses = store.dataset.models.filter((m) =>
      store.dataset.types.some((t) => t.id === m.typeId && t.name === 'Baudrier'),
    );
    expect(shown()).toHaveLength(harnesses.length);
    expect(shown()).toContain(HARNESS);
    expect(select.options[0]?.text).toMatch(/^Choisir parmi \d+ modèles?$/);
    await user.selectOptions(select, HARNESS);

    // Le modèle choisi reste, même quand la recherche ne le trouve plus.
    await user.clear(search);
    await user.type(search, 'zzz');
    expect(shown()).toEqual([HARNESS]);
    expect(select.value).not.toBe('');
    expect(
      screen.getByText(
        'Aucun modèle ne correspond à « zzz ». Un modèle absent du catalogue se crée depuis un ordinateur.',
      ),
    ).toBeTruthy();

    await user.clear(search);
    expect(shown()).toEqual(all);
  });

  it('RM-26 : la note « À contrôler » suit un type qui se contrôle', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.selectOptions(screen.getByLabelText('Modèle'), HARNESS);
    expect(
      screen.getByText(
        /L'équipement sera « À contrôler » jusqu'à son contrôle de mise en service\./,
      ),
    ).toBeTruthy();
  });

  it('ce qui manque est dit sous chaque champ, et rien n’est créé', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    const before = codes().length;
    await user.type(screen.getByLabelText('Fabrication'), '2026');
    await submit(user);
    expect(screen.getByText('Choisissez le modèle.')).toBeTruthy();
    expect(screen.getByText(/Saisissez le n° de série, ou cochez « Non fourni/)).toBeTruthy();
    expect(screen.getByText("Écrivez le mois et l'année, par exemple 03/2026.")).toBeTruthy();
    expect(screen.getByText('Choisissez le site.')).toBeTruthy();
    expect(codes()).toHaveLength(before);
  });

  it('RM-11 : un n° déjà porté chez le même fabricant est refusé sous le champ', async () => {
    const harness = store.dataset.models.find((m) => m.name === 'Baudrier réglable, taille M');
    const existing = store.dataset.equipment.find(
      (e) => e.serialNumber !== undefined && e.manufacturerId === harness?.manufacturerId,
    );
    if (!existing?.serialNumber) throw new Error('aucun n° chez ce fabricant');
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user, existing.serialNumber);
    await submit(user);
    expect(
      await screen.findByText(new RegExp(`déjà celui de ${existing.internalCode}`)),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nouvel équipement' })).toBeTruthy();
    expect(screen.queryByText('Équipement créé')).toBeNull();
  });

  it('« Non fourni par le fabricant » remplace le n° de série', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user, '');
    await user.click(screen.getByLabelText('Non fourni par le fabricant'));
    expect(screen.getByLabelText<HTMLInputElement>('N° de série').disabled).toBe(true);
    await submit(user);
    const list = await screen.findByLabelText('Équipement créé');
    expect(within(list).getByText('Non fourni')).toBeTruthy();
  });
});

describe('La fabrication, au clavier numérique sans « / »', () => {
  const field = () => screen.getByLabelText<HTMLInputElement>('Fabrication');
  const help = () => document.getElementById(field().getAttribute('aria-describedby') ?? '');

  it('« 032026 » donne 03/2026, sans erreur', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    expect(field().inputMode).toBe('numeric');
    await user.type(field(), '032026');
    expect(field().value).toBe('03/2026');
    await user.tab();
    expect(field().value).toBe('03/2026');
    expect(help()?.textContent).toBe('Au mois près');
  });

  it.each([
    ['3/2026', '03/2026'],
    ['03/2026', '03/2026'],
  ])('« %s » est accepté et s’écrit %s en quittant le champ', async (typed, shown) => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.type(field(), typed);
    await user.tab();
    expect(field().value).toBe(shown);
    expect(help()?.textContent).toBe('Au mois près');
  });

  it.each([
    ['132026', 'Le mois va de 01 à 12.'],
    ['012027', 'La date de fabrication ne peut pas être dans le futur.'],
  ])('« %s » : l’erreur attend qu’on quitte le champ', async (typed, error) => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.type(field(), typed);
    expect(screen.queryByText(error)).toBeNull();
    await user.tab();
    expect(help()?.textContent).toBe(error);
  });

  it('inachevée, rien n’est dit en quittant le champ', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.type(field(), '0320');
    await user.tab();
    expect(field().value).toBe('03/20');
    expect(help()?.textContent).toBe('Au mois près');
  });
});

describe('Quitter la saisie (validé le 02/12)', () => {
  it('vide, Retour quitte sans rien demander', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe('/inventaire');
  });

  it('remplie, Retour et le geste retour demandent confirmation', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    const sheet = screen.getByRole('dialog', { name: 'Quitter la saisie ?' });
    expect(within(sheet).getByText("L'équipement saisi ne sera pas créé.")).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Continuer la saisie' }));
    expect(router.state.location.pathname).toBe('/inventaire/nouveau');

    await act(async () => {
      await router.navigate(-1);
    });
    const again = await screen.findByRole('dialog', { name: 'Quitter la saisie ?' });
    await user.click(within(again).getByRole('button', { name: 'Quitter sans créer' }));
    expect(router.state.location.pathname).toBe('/inventaire');
  });
});

describe('Équipement créé', () => {
  it('l’identifiant de l’API, « À contrôler », et ce qui a été enregistré', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    const expected = nextInternalCode('BAU', codes());
    await fill(user);
    await submit(user);
    expect(await screen.findByRole('heading', { name: 'Équipement créé' })).toBeTruthy();
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.getByText('À contrôler')).toBeTruthy();
    expect(
      screen.getByText('Contrôle de mise en service à faire avant toute utilisation.'),
    ).toBeTruthy();
    const list = screen.getByLabelText('Équipement créé');
    expect(within(list).getByText('Baudrier réglable, taille M')).toBeTruthy();
    expect(within(list).getByText('21B0477')).toBeTruthy();
    expect(within(list).getByText(/^Aplemont · /)).toBeTruthy();
    expect(within(list).getByText('à imprimer sur ordinateur')).toBeTruthy();
    expect(store.dataset.events.at(-1)).toMatchObject({ eventType: 'created' });
  });

  it('« Créer un autre, identique » garde tout, sauf le n° de série', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user);
    await submit(user);
    await user.click(await screen.findByRole('button', { name: 'Créer un autre, identique' }));
    expect(screen.getByLabelText<HTMLSelectElement>('Modèle').selectedOptions[0]?.text).toBe(
      HARNESS,
    );
    expect(screen.getByLabelText<HTMLInputElement>('Fabrication').value).toBe('03/2026');
    expect(screen.getByLabelText<HTMLSelectElement>('Site').selectedOptions[0]?.text).toBe(
      'Aplemont',
    );
    expect(screen.getByLabelText<HTMLInputElement>('N° de série').value).toBe('');
    const next = nextInternalCode('BAU', codes());
    await user.type(screen.getByLabelText('N° de série'), '21B0478');
    await submit(user);
    expect(await screen.findByText(next)).toBeTruthy();
  });

  it('« Contrôler maintenant » ouvre le contrôle de mise en service (P7)', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    const code = nextInternalCode('BAU', codes());
    await fill(user);
    await submit(user);
    await user.click(await screen.findByRole('button', { name: 'Contrôler maintenant' }));
    expect(router.state.location.pathname).toBe(`/equipement/${code}/controle`);
    expect(await screen.findByText(/Étape 1 sur 2/)).toBeTruthy();
  });

  it('D-11 : sans habilitation EPI, pas de « Contrôler maintenant »', async () => {
    asUser('A. Leroy');
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user);
    await submit(user);
    await screen.findByRole('heading', { name: 'Équipement créé' });
    expect(screen.queryByRole('button', { name: 'Contrôler maintenant' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Créer un autre, identique' })).toBeTruthy();
  });

  it('« Voir la fiche » ouvre la fiche rapide', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    const code = nextInternalCode('BAU', codes());
    await fill(user);
    await submit(user);
    await user.click(await screen.findByRole('link', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe(`/fiche/${code}`);
  });
});

it('sans equipment.write, l’écran ne propose pas la saisie', async () => {
  asUser('J. Durand');
  renderAt([...NEW]);
  expect(
    await screen.findByText('Votre profil ne permet pas de créer un équipement.'),
  ).toBeTruthy();
  expect(screen.queryByLabelText('Modèle')).toBeNull();
});
