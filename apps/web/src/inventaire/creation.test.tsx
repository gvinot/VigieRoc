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

  it('le catalogue, sans les ensembles ; un modèle absent se crée ici (décision du 06/12)', async () => {
    renderAt([...NEW]);
    const select = await screen.findByLabelText<HTMLSelectElement>('Modèle');
    await screen.findByRole('option', { name: HARNESS });
    const options = [...select.options].map((o) => o.text);
    expect(options).toContain(HARNESS);
    expect(options.some((o) => o.startsWith('Dégaine'))).toBe(false);
    expect(screen.getByText(/Type, notice et durées de vie viennent du modèle\./)).toBeTruthy();
    expect(
      screen.getByText(/Modèle absent du catalogue : cherchez-le, puis créez-le\./),
    ).toBeTruthy();
    // « Nouveau modèle » n'apparaît qu'une fois la recherche vide de résultat.
    expect(screen.queryByRole('button', { name: 'Nouveau modèle' })).toBeNull();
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
      screen.getByText('Aucun modèle ne correspond à « zzz ». Créez-le ci-dessous.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nouveau modèle' })).toBeTruthy();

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

  it('[PROPOSITION du 07/12] la modalité d’emprunt : comme le modèle par défaut, ou une autre', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    const select = screen.getByLabelText<HTMLSelectElement>("Modalité d'emprunt");
    // Sans modèle choisi, « comme le modèle » ne dit pas encore laquelle.
    expect(select.selectedOptions[0]?.text).toBe('Comme le modèle');
    await fill(user);
    expect(select.selectedOptions[0]?.text).toBe('Comme le modèle (Sortie perso autorisée)');
    await user.selectOptions(select, 'Non empruntable');
    await submit(user);
    await screen.findByRole('heading', { name: 'Équipement créé' });
    expect(store.dataset.equipment.at(-1)?.loanModeOverride).toBe('not_loanable');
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

describe('Décision du 12/12 : la quantité à la création', () => {
  it('1 par défaut ; au-delà, le n° de série disparaît et le bouton dit le nombre', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    const quantity = await screen.findByLabelText<HTMLInputElement>('Quantité');
    expect(quantity.value).toBe('1');
    expect(screen.getByText('De 1 à 50')).toBeTruthy();
    await user.clear(quantity);
    await user.type(quantity, '3');
    expect(screen.queryByLabelText('N° de série')).toBeNull();
    expect(screen.queryByText('Non fourni par le fabricant')).toBeNull();
    expect(
      screen.getByText(
        'Chaque unité reçoit son code et son étiquette ; les n° de série se saisissent ensuite.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Créer les 3 équipements' })).toBeTruthy();
  });

  it('au-delà de 50, rien ne part', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user, '');
    const quantity = screen.getByLabelText('Quantité');
    await user.clear(quantity);
    await user.type(quantity, '51');
    const before = codes().length;
    await submit(user);
    expect(await screen.findByText('Écrivez un nombre de 1 à 50.')).toBeTruthy();
    expect(codes()).toHaveLength(before);
  });

  it('3 unités : chacune son code, son n° de série à saisir depuis le récapitulatif', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    await fill(user, '');
    const quantity = screen.getByLabelText('Quantité');
    await user.clear(quantity);
    await user.type(quantity, '3');
    const first = nextInternalCode('BAU', codes());
    await user.click(screen.getByRole('button', { name: 'Créer les 3 équipements' }));
    expect(await screen.findByRole('heading', { name: '3 équipements créés' })).toBeTruthy();
    expect(screen.getByText('À contrôler')).toBeTruthy();
    expect(screen.getByText('3, à imprimer sur ordinateur')).toBeTruthy();
    const units = screen.getByRole('list', { name: 'N° de série à saisir' });
    expect(within(units).getAllByRole('listitem')).toHaveLength(3);
    expect(within(units).getAllByText('N° de série à saisir')).toHaveLength(3);
    const created = store.dataset.equipment.slice(-3);
    expect(created.map((e) => e.internalCode)[0]).toBe(first);
    expect(created.every((e) => e.serialMissingReason === 'to_enter')).toBe(true);

    // Le n° de la première unité, dans « Modifier », puis retour au récapitulatif.
    await user.click(
      within(units).getByRole('link', { name: `Saisir le n° de série de ${first}` }),
    );
    expect(router.state.location.pathname).toBe(`/equipement/${first}/modifier`);
    await user.type(await screen.findByLabelText('N° de série'), 'QX-001');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await user.click(await screen.findByRole('button', { name: 'Revenir aux équipements créés' }));
    expect(router.state.location.pathname).toBe('/inventaire/nouveau');
    const again = await screen.findByRole('list', { name: 'N° de série à saisir' });
    expect(await within(again).findByText('N° QX-001')).toBeTruthy();
    expect(within(again).getAllByText('N° de série à saisir')).toHaveLength(2);
  });

  /** Trois baudriers créés d'un coup ; leurs codes. */
  async function createThree(user: UserEvent) {
    await fill(user, '');
    const quantity = screen.getByLabelText('Quantité');
    await user.clear(quantity);
    await user.type(quantity, '3');
    await user.click(screen.getByRole('button', { name: 'Créer les 3 équipements' }));
    await screen.findByRole('heading', { name: '3 équipements créés' });
    return store.dataset.equipment.slice(-3).map((e) => e.internalCode);
  }

  it('[VALIDÉ le 16/12, Q101] « Contrôler les 3 » ouvre la file, la première unité', async () => {
    const user = userEvent.setup();
    const router = renderAt([...NEW]);
    const created = await createThree(user);
    await user.click(screen.getByRole('button', { name: 'Contrôler les 3' }));
    expect(router.state.location.pathname).toBe(`/equipement/${created[0] ?? ''}/controle`);
    expect(router.state.location.state).toMatchObject({
      series: { codes: created, returnTo: '/inventaire' },
    });
    expect(await screen.findByText('Contrôle 1 sur 3')).toBeTruthy();
  });

  it('sans habilitation EPI valide, pas de « Contrôler les 3 »', async () => {
    asUser('A. Leroy');
    const user = userEvent.setup();
    renderAt([...NEW]);
    await createThree(user);
    expect(screen.queryByRole('button', { name: /^Contrôler/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Créer un autre, identique' })).toBeTruthy();
  });

  it('« Créer un autre, identique » reste, avec la saisie et sa quantité', async () => {
    const user = userEvent.setup();
    renderAt([...NEW]);
    await fill(user, '');
    const quantity = screen.getByLabelText('Quantité');
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(screen.getByRole('button', { name: 'Créer les 2 équipements' }));
    await user.click(await screen.findByRole('button', { name: 'Créer un autre, identique' }));
    expect(screen.getByLabelText<HTMLSelectElement>('Modèle').selectedOptions[0]?.text).toBe(
      HARNESS,
    );
    expect(screen.getByLabelText<HTMLInputElement>('Quantité').value).toBe('2');
    expect(screen.getByLabelText<HTMLInputElement>('Fabrication').value).toBe('03/2026');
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

describe('Décision du club du 06/12 : créer un modèle, et son type, sur téléphone (INV-03)', () => {
  async function openNewModel(user: UserEvent, query: string) {
    renderAt([...NEW]);
    await screen.findByRole('option', { name: HARNESS });
    await user.type(screen.getByLabelText('Chercher un modèle'), query);
    await user.click(screen.getByRole('button', { name: 'Nouveau modèle' }));
    return screen.getByRole('dialog', { name: 'Nouveau modèle' });
  }

  it('le modèle créé est choisi ; la marge vide reste celle du club', async () => {
    const user = userEvent.setup();
    const sheet = await openNewModel(user, 'Baudrier Alpin');
    // La recherche devient le nom proposé.
    expect(within(sheet).getByLabelText<HTMLInputElement>('Nom').value).toBe('Baudrier Alpin');
    await user.type(within(sheet).getByLabelText('Fabricant'), 'Fabricant A');
    await user.type(within(sheet).getByLabelText('Référence'), 'ALP-01');
    await user.selectOptions(within(sheet).getByLabelText('Type'), 'Baudrier · BAU');
    await user.click(within(sheet).getByRole('button', { name: 'Créer le modèle' }));

    expect(
      await screen.findByRole('option', { name: 'Baudrier Alpin · Fabricant A' }),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Nouveau modèle' })).toBeNull();
    const select = screen.getByLabelText<HTMLSelectElement>('Modèle');
    expect(select.selectedOptions[0]?.text).toBe('Baudrier Alpin · Fabricant A');
    const created = store.dataset.models.at(-1);
    expect(created).toMatchObject({ name: 'Baudrier Alpin', reference: 'ALP-01' });
    expect(created?.outingMarginDays).toBeUndefined();
  });

  it('les champs manquent : rien ne part ; un doublon se dit sous la référence', async () => {
    const user = userEvent.setup();
    const sheet = await openNewModel(user, 'zzz');
    const before = store.dataset.models.length;
    await user.clear(within(sheet).getByLabelText('Nom'));
    await user.click(within(sheet).getByRole('button', { name: 'Créer le modèle' }));
    for (const text of [
      'Saisissez le fabricant.',
      'Saisissez la référence.',
      'Saisissez le nom du modèle.',
      'Choisissez le type, ou créez-le.',
    ]) {
      expect(within(sheet).getByText(text)).toBeTruthy();
    }
    expect(store.dataset.models).toHaveLength(before);

    const existing = store.dataset.models[0];
    const maker = store.dataset.manufacturers.find((m) => m.id === existing?.manufacturerId);
    const type = store.dataset.types.find((t) => t.id === existing?.typeId);
    await user.type(within(sheet).getByLabelText('Fabricant'), maker?.name ?? '');
    await user.type(within(sheet).getByLabelText('Référence'), existing?.reference ?? '');
    await user.type(within(sheet).getByLabelText('Nom'), 'Doublon');
    await user.selectOptions(
      within(sheet).getByLabelText('Type'),
      `${type?.name ?? ''} · ${type?.code ?? ''}`,
    );
    await user.type(within(sheet).getByLabelText('Marge avant une sortie (jours)'), 'x');
    await user.click(within(sheet).getByRole('button', { name: 'Créer le modèle' }));
    expect(
      within(sheet).getByText('Un nombre de jours, de 0 à 365, ou rien pour la marge du club.'),
    ).toBeTruthy();
    await user.clear(within(sheet).getByLabelText('Marge avant une sortie (jours)'));
    await user.type(within(sheet).getByLabelText('Marge avant une sortie (jours)'), '2');
    await user.click(within(sheet).getByRole('button', { name: 'Créer le modèle' }));
    const reference = within(sheet).getByLabelText('Référence');
    expect(await within(sheet).findByText(/a déjà un modèle de référence/)).toBeTruthy();
    expect(reference.getAttribute('aria-invalid')).toBe('true');
    expect(store.dataset.models).toHaveLength(before);
  });

  it('demande du 07/12 : le bouton i de la marge avant une sortie l’explique', async () => {
    const user = userEvent.setup();
    const sheet = await openNewModel(user, 'Piolet Nord');
    const info = within(sheet).getByRole('button', {
      name: 'Afficher l’explication de la marge avant une sortie',
    });
    const text = within(sheet).getByText(/^Nombre de jours à laisser entre le retour prévu/);
    expect(text.hidden).toBe(true);
    await user.click(info);
    expect(info.getAttribute('aria-expanded')).toBe('true');
    expect(text.hidden).toBe(false);
    expect(text.textContent).toMatch(
      /^Nombre de jours à laisser entre le retour prévu d'un emprunt et le début d'une sortie qui a réservé ce matériel\. Vide\s: la marge du club\.$/,
    );
    expect(info.getAttribute('aria-label')).toBe(
      'Masquer l’explication de la marge avant une sortie',
    );
  });

  it('un type absent : « Nouveau type », puis le modèle ; un EPI sans liste sera « À compléter »', async () => {
    const user = userEvent.setup();
    const sheet = await openNewModel(user, 'Piolet Nord');
    await user.click(within(sheet).getByRole('button', { name: 'Nouveau type' }));
    const typeSheet = screen.getByRole('dialog', { name: 'Nouveau type' });
    await user.click(within(typeSheet).getByRole('button', { name: 'Créer le type' }));
    for (const text of [
      'Saisissez le nom du type.',
      'Choisissez la catégorie.',
      'Saisissez le code de 3 lettres.',
      'Dites si le type est un EPI.',
    ]) {
      expect(within(typeSheet).getByText(text)).toBeTruthy();
    }
    // [PROPOSITION du 07/12] La modalité du type est facultative : la valeur par défaut.
    expect(within(typeSheet).queryByText("Choisissez la modalité d'emprunt.")).toBeNull();
    await user.type(within(typeSheet).getByLabelText('Nom'), 'Piolet');
    await user.selectOptions(within(typeSheet).getByLabelText('Catégorie'), 'Neige et avalanche');
    // Le code s'écrit en capitales ; un code qui existe est refusé par l'API.
    await user.type(within(typeSheet).getByLabelText('Code'), 'bau');
    expect(within(typeSheet).getByLabelText<HTMLInputElement>('Code').value).toBe('BAU');
    await user.click(within(typeSheet).getByRole('button', { name: 'Oui' }));
    await user.selectOptions(
      within(typeSheet).getByLabelText("Modalité d'emprunt (facultatif)"),
      'Sortie perso autorisée',
    );
    expect(
      within(typeSheet)
        .getAllByRole('option')
        .some((o) => o.textContent === 'Baudrier · 7 points'),
    ).toBe(true);
    await user.click(within(typeSheet).getByRole('button', { name: 'Créer le type' }));
    expect(await within(typeSheet).findByText(/BAU/)).toBeTruthy();
    expect(within(typeSheet).getByLabelText('Code').getAttribute('aria-invalid')).toBe('true');

    await user.clear(within(typeSheet).getByLabelText('Code'));
    await user.type(within(typeSheet).getByLabelText('Code'), 'PIO');
    await user.click(within(typeSheet).getByRole('button', { name: 'Créer le type' }));

    // Retour au modèle, le type créé choisi.
    const back = await screen.findByRole('dialog', { name: 'Nouveau modèle' });
    expect(within(back).getByLabelText<HTMLInputElement>('Nom').value).toBe('Piolet Nord');
    const typeSelect = within(back).getByLabelText<HTMLSelectElement>('Type');
    expect(typeSelect.selectedOptions[0]?.text).toBe('Piolet · PIO');
    await user.type(within(back).getByLabelText('Fabricant'), 'Fabricant E');
    await user.type(within(back).getByLabelText('Référence'), 'PN-1');
    await user.click(within(back).getByRole('button', { name: 'Créer le modèle' }));

    await screen.findByRole('option', { name: 'Piolet Nord · Fabricant E' });
    // [PROPOSITION H118] Comme l'API le marque : la note dit « À compléter ».
    expect(
      screen.getByText(
        "L'équipement sera « À compléter » : son type, un EPI, n'a pas de liste de contrôle.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/sera « À contrôler »/)).toBeNull();
  });
  it('[VALIDÉ le 16/12, Q99] un type EPI reçoit sa durée de vie à sa création, les deux durées', async () => {
    const user = userEvent.setup();
    const sheet = await openNewModel(user, 'Piolet Nord');
    await user.click(within(sheet).getByRole('button', { name: 'Nouveau type' }));
    const typeSheet = screen.getByRole('dialog', { name: 'Nouveau type' });
    // Pas un EPI : pas de durée de vie à donner.
    expect(within(typeSheet).queryByText('Durée de vie (facultatif)')).toBeNull();
    await user.click(within(typeSheet).getByRole('button', { name: 'Non' }));
    expect(within(typeSheet).queryByText('Durée de vie (facultatif)')).toBeNull();
    await user.click(within(typeSheet).getByRole('button', { name: 'Oui' }));
    expect(within(typeSheet).getByText('Durée de vie (facultatif)')).toBeTruthy();
    await user.type(within(typeSheet).getByLabelText('Nom'), 'Piolet');
    await user.selectOptions(within(typeSheet).getByLabelText('Catégorie'), 'Neige et avalanche');
    await user.type(within(typeSheet).getByLabelText('Code'), 'PIO');
    await user.click(within(typeSheet).getByRole('button', { name: "D'après la notice" }));
    await user.click(within(typeSheet).getByRole('button', { name: 'Les deux' }));
    await user.type(within(typeSheet).getByLabelText('Années depuis la fabrication'), '15');
    // Une durée à moitié saisie : rien ne part.
    const rules = store.dataset.lifespanRules.length;
    await user.click(within(typeSheet).getByRole('button', { name: 'Créer le type' }));
    expect(
      within(typeSheet)
        .getByLabelText('Années depuis la première utilisation')
        .getAttribute('aria-invalid'),
    ).toBe('true');
    expect(store.dataset.lifespanRules).toHaveLength(rules);
    await user.type(
      within(typeSheet).getByLabelText('Années depuis la première utilisation'),
      '10',
    );
    await user.click(within(typeSheet).getByRole('button', { name: 'Créer le type' }));
    await screen.findByRole('dialog', { name: 'Nouveau modèle' });
    const type = store.dataset.types.find((t) => t.code === 'PIO');
    expect(store.dataset.lifespanRules.at(-1)).toMatchObject({
      scope: { level: 'type', typeId: type?.id },
      durations: { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
    });
  });
});
