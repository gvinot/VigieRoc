// @vitest-environment jsdom
/**
 * La fiche, demandes du club du 06/12 et du 07/12, sur l'API simulée : compléter une fiche
 * « À compléter » depuis la trace du verdict (H124), la ligne Sécurité, qui montre le statut de
 * sécurité effectif ([VALIDÉ le 07/12]), et « Proposer le rebut » d'un équipement en Fin de vie
 * ([PROPOSITION du 07/12], H126).
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';

const today = isoDate('2026-12-07');
const now = new Date('2026-12-07T10:15:00.000Z');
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

const verdict = () => screen.getByRole('region', { name: 'Verdict' });

describe('Demande du club du 06/12 : compléter une fiche « À compléter » (H124)', () => {
  it('avec equipment.write, la trace automatique ouvre la saisie ; le verdict vient de l’API', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/inventaire', '/fiche/BAU-00003']);
    const link = await within(await screen.findByRole('region', { name: 'Verdict' })).findByRole(
      'link',
      { name: /^Automatique · date de fabrication/ },
    );
    await user.click(link);
    expect(router.state.location.pathname).toBe('/equipement/BAU-00003/completer');
    expect(await screen.findByRole('heading', { name: 'Compléter la fiche' })).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Date de fabrication' });
    // RM-32 : jour, mois ou année ; le mois d'abord.
    const precision = within(group).getByRole('group', { name: 'Précision, Date de fabrication' });
    expect(
      within(precision)
        .getAllByRole('button')
        .map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Jour', 'false'],
      ['Mois', 'true'],
      ['Année', 'false'],
    ]);

    // Rien de saisi : rien ne part.
    const events = store.dataset.events.length;
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByText('Saisissez la date, à la précision choisie.')).toBeTruthy();
    expect(store.dataset.events).toHaveLength(events);

    fireEvent.change(within(group).getByLabelText('Le mois'), { target: { value: '2019-03' } });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('heading', { name: 'BAU-00003 est complété' })).toBeTruthy();
    // Le verdict montré est celui que l'API renvoie : plus « À compléter ».
    expect(within(verdict()).queryByText('À compléter')).toBeNull();
    expect(store.dataset.events.at(-1)).toMatchObject({ eventType: 'updated' });
    expect(store.dataset.equipment.find((e) => e.internalCode === 'BAU-00003')).toMatchObject({
      manufacturedOn: '2019-03-01',
      manufacturedOnPrecision: 'month',
    });

    await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe('/fiche/BAU-00003');
  });

  it('[PROPOSITION du 07/12] la modalité d’emprunt de l’équipement, ou « comme le modèle »', async () => {
    const user = userEvent.setup();
    renderAt(['/equipement/BAU-00003/completer']);
    const group = await screen.findByRole('group', { name: 'Date de fabrication' });
    const select = screen.getByLabelText<HTMLSelectElement>("Modalité d'emprunt");
    // Ce que donne « comme le modèle » vient de l'API : la modalité du baudrier.
    expect(select.selectedOptions[0]?.text).toBe('Comme le modèle (Sortie perso autorisée)');
    expect([...select.options].map((o) => o.text)).toEqual([
      'Comme le modèle (Sortie perso autorisée)',
      'Non empruntable',
      'Sorties officielles seulement',
      'Sortie perso autorisée',
    ]);
    await user.selectOptions(select, 'Sorties officielles seulement');
    fireEvent.change(within(group).getByLabelText('Le mois'), { target: { value: '2019-03' } });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('heading', { name: 'BAU-00003 est complété' });
    expect(store.dataset.equipment.find((e) => e.internalCode === 'BAU-00003')).toMatchObject({
      manufacturedOn: '2019-03-01',
      loanModeOverride: 'official_outing',
    });
  });

  it('à l’année près : le premier janvier, précision année', async () => {
    const user = userEvent.setup();
    renderAt(['/equipement/BAU-00003/completer']);
    const group = await screen.findByRole('group', { name: 'Date de fabrication' });
    await user.click(within(group).getByRole('button', { name: 'Année' }));
    await user.type(within(group).getByLabelText("L'année"), '2018');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('heading', { name: 'BAU-00003 est complété' });
    expect(store.dataset.equipment.find((e) => e.internalCode === 'BAU-00003')).toMatchObject({
      manufacturedOn: '2018-01-01',
      manufacturedOnPrecision: 'year',
    });
  });

  it('une date future : le refus de l’API, rien n’est écrit', async () => {
    const user = userEvent.setup();
    renderAt(['/equipement/BAU-00003/completer']);
    const group = await screen.findByRole('group', { name: 'Date de fabrication' });
    await user.click(within(group).getByRole('button', { name: 'Année' }));
    await user.type(within(group).getByLabelText("L'année"), '2030');
    const events = store.dataset.events.length;
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(store.dataset.events).toHaveLength(events);
  });

  it('sans la permission, la trace reste du texte', async () => {
    asUser('J. Durand');
    renderAt(['/fiche/BAU-00003']);
    const region = await screen.findByRole('region', { name: 'Verdict' });
    expect(await within(region).findByText(/date de fabrication non renseignée/)).toBeTruthy();
    expect(within(region).queryByRole('link', { name: /^Automatique/ })).toBeNull();
  });
});

describe('[VALIDÉ le 07/12] la ligne Sécurité : le statut de sécurité effectif', () => {
  it.each([
    // V7 : Fin de vie, statut enregistré Autorisé.
    ['BAU-00002', 'Fin de vie · automatique', 'ep-pastille--immobilise'],
    // S11 : date de fabrication inconnue.
    ['BAU-00003', 'Date limite inconnue · automatique', 'ep-pastille--controle'],
    // V8 : un mousqueton de la dégaine est immobilisé.
    ['DEG-00063', 'Composant non utilisable · automatique', 'ep-pastille--immobilise'],
  ])('%s : « Non autorisé », puis « %s »', async (code, reason, family) => {
    renderAt([`/fiche/${code}`]);
    const pill = await screen.findByText('Non autorisé', { selector: '.ep-pastille' });
    // La couleur de la famille du verdict ; la raison dans la même cellule que la pastille.
    expect(pill.classList.contains(family)).toBe(true);
    expect(within(pill.parentElement ?? document.body).getByText(reason)).toBeTruthy();
    // Le statut enregistré ne s'affiche plus sur la ligne : il est dans l'historique.
    expect(screen.queryByText(/^enregistré/)).toBeNull();
    expect(screen.queryByText('Autorisé', { selector: '.ep-pastille' })).toBeNull();
  });

  it('un type EPI sans liste de contrôle : « Liste de contrôle manquante », famille À compléter', async () => {
    // Décision du 07/12 (remplace H128) : un piolet créé sur téléphone, type EPI sans liste.
    const category = store.dataset.categories.find((c) => c.name === 'Neige et avalanche');
    const site = store.dataset.sites.find((x) => x.name === 'Aplemont');
    if (!category || !site) throw new Error('référentiel');
    const { type } = store.createEquipmentType(
      {
        name: 'Piolet',
        categoryId: category.id,
        code: 'PIO',
        isPpe: true,
        loanMode: 'personal_allowed',
      },
      '01938ccc-0000-7000-8000-000000000001',
    );
    const { model } = store.createModel(
      {
        manufacturerName: 'Fabricant A',
        reference: 'PIO-01',
        name: 'Piolet classique',
        typeId: type.id,
      },
      '01938ccc-0000-7000-8000-000000000002',
    );
    const { equipment } = store.createEquipment(
      {
        modelId: model.id,
        serialMissingReason: 'not_provided',
        manufacturedOn: isoDate('2026-03-01'),
        manufacturedOnPrecision: 'month',
        siteId: site.id,
      },
      '01938ccc-0000-7000-8000-000000000003',
    );
    renderAt([`/fiche/${equipment.code}`]);
    const pill = await screen.findByText('Non autorisé', { selector: '.ep-pastille' });
    expect(pill.classList.contains('ep-pastille--controle')).toBe(true);
    expect(
      within(pill.parentElement ?? document.body).getByText(
        'Liste de contrôle manquante · automatique',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('À contrôler', { selector: '.ep-pastille' })).toBeNull();
  });

  it.each([
    // V2 : prêtable.
    ['BAU-00001', 'Autorisé'],
    // S1 : échéance de contrôle dépassée.
    ['BAU-00011', 'À contrôler'],
    // S5 : immobilisé par une personne.
    ['DEG-00059', 'Immobilisé'],
  ])('%s : « %s », seule', async (code, status) => {
    renderAt([`/fiche/${code}`]);
    expect(await screen.findByText(status, { selector: '.ep-pastille' })).toBeTruthy();
    expect(screen.queryByText(/automatique$/)).toBeNull();
    expect(screen.queryByText('Non autorisé')).toBeNull();
  });
});

describe('[PROPOSITION du 07/12, H126] « Proposer le rebut » d’un équipement en Fin de vie', () => {
  it('avec disposal.propose : le motif, puis le rebut attend un administrateur', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/fiche/BAU-00002']);
    await user.click(await screen.findByRole('button', { name: 'Proposer le rebut' }));
    expect(router.state.location.pathname).toBe('/equipement/BAU-00002/rebut');
    const submit = await screen.findByRole('button', { name: 'Proposer le rebut de BAU-00002' });
    await user.click(submit);
    expect(screen.getByText('Saisissez le motif du rebut.')).toBeTruthy();
    const before = store.dataset.disposals.length;
    await user.type(screen.getByLabelText('Motif du rebut (obligatoire)'), 'Date limite dépassée');
    await user.click(submit);
    expect(await screen.findByRole('heading', { name: 'Rebut de BAU-00002 proposé' })).toBeTruthy();
    expect(store.dataset.disposals).toHaveLength(before + 1);
    expect(store.dataset.disposals.at(-1)).toMatchObject({ status: 'proposed' });
  });

  it.each([
    ['un équipement qui n’est pas en fin de vie', 'A. Roux', 'BAU-00001'],
    ['un profil sans disposal.propose', 'J. Durand', 'BAU-00002'],
  ])('pas de bouton pour %s', async (_label, profile, code) => {
    asUser(profile);
    renderAt([`/fiche/${code}`]);
    await screen.findByRole('region', { name: 'Verdict' });
    expect(screen.queryByRole('button', { name: 'Proposer le rebut' })).toBeNull();
  });
});

describe('Demande du 07/12 : une liste de contrôle existante pour un type EPI, sur téléphone', () => {
  /** Un piolet créé sur téléphone, d'un type EPI sans liste (décision du 07/12, H128). */
  function pioletSansListe() {
    const category = store.dataset.categories.find((c) => c.name === 'Neige et avalanche');
    const site = store.dataset.sites.find((x) => x.name === 'Aplemont');
    if (!category || !site) throw new Error('référentiel');
    const { type } = store.createEquipmentType(
      { name: 'Piolet', categoryId: category.id, code: 'PIO', isPpe: true },
      '01938ccc-0000-7000-8000-000000000011',
    );
    const { model } = store.createModel(
      {
        manufacturerName: 'Fabricant A',
        reference: 'PIO-01',
        name: 'Piolet classique',
        typeId: type.id,
      },
      '01938ccc-0000-7000-8000-000000000012',
    );
    const { equipment } = store.createEquipment(
      {
        modelId: model.id,
        serialMissingReason: 'not_provided',
        manufacturedOn: isoDate('2026-03-01'),
        manufacturedOnPrecision: 'month',
        siteId: site.id,
      },
      '01938ccc-0000-7000-8000-000000000013',
    );
    return { type, equipment };
  }

  it('avec equipment.write : la feuille des listes existantes, puis la raison suivante', async () => {
    const { type, equipment } = pioletSansListe();
    const user = userEvent.setup();
    renderAt([`/fiche/${equipment.code}`]);
    await screen.findByText('Liste de contrôle manquante · automatique');
    await user.click(screen.getByRole('button', { name: 'Choisir la liste de contrôle' }));
    const sheet = screen.getByRole('dialog', { name: 'Liste de contrôle du type Piolet' });
    expect(
      within(sheet).getByText(/Écrire les points d'une nouvelle liste.*sur ordinateur/),
    ).toBeTruthy();
    // Rien de choisi : rien ne part.
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la liste' }));
    expect(within(sheet).getByText('Choisissez une liste.')).toBeTruthy();
    await user.selectOptions(
      within(sheet).getByLabelText('Liste de contrôle'),
      'Baudrier · 7 points',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la liste' }));
    // Le type a sa liste. Le piolet reste non autorisé pour une autre raison : un type créé sur
    // téléphone n'a pas de règle de durée de vie (H117), sa date limite est inconnue.
    expect(await screen.findByText('Date limite inconnue · automatique')).toBeTruthy();
    expect(screen.queryByText('Liste de contrôle manquante · automatique')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Choisir la liste de contrôle' })).toBeNull();
    expect(store.dataset.types.find((t) => t.id === type.id)?.inspectionTemplateId).toBe(
      store.dataset.inspectionTemplates.find((t) => t.name === 'Baudrier')?.id,
    );
  });

  it('sans equipment.write, ni sur un type qui a sa liste : pas de bouton', async () => {
    const { equipment } = pioletSansListe();
    asUser('J. Durand');
    renderAt([`/fiche/${equipment.code}`]);
    await screen.findByText('Liste de contrôle manquante · automatique');
    expect(screen.queryByRole('button', { name: 'Choisir la liste de contrôle' })).toBeNull();
    cleanup();
    asUser('A. Roux');
    renderAt(['/fiche/BAU-00001']);
    await screen.findByText('Autorisé', { selector: '.ep-pastille' });
    expect(screen.queryByRole('button', { name: 'Choisir la liste de contrôle' })).toBeNull();
  });

  it('l’API garde la liste d’un type qui en a une, et refuse une liste inconnue', () => {
    const { type } = pioletSansListe();
    const baudrier = store.dataset.types.find((t) => t.code === 'BAU');
    const template = store.dataset.inspectionTemplates.find((t) => t.name === 'Baudrier');
    if (!baudrier || !template) throw new Error('référentiel');
    expect(() =>
      store.chooseTypeChecklist(
        baudrier.id,
        { inspectionTemplateId: template.id },
        '01938ccc-0000-7000-8000-000000000021',
      ),
    ).toThrow(/a déjà sa liste de contrôle/);
    expect(() =>
      store.chooseTypeChecklist(
        type.id,
        { inspectionTemplateId: '01938aaa-0000-7000-8000-000000000000' },
        '01938ccc-0000-7000-8000-000000000022',
      ),
    ).toThrow(/n’existe pas/);
    asUser('J. Durand');
    expect(() =>
      store.chooseTypeChecklist(
        type.id,
        { inspectionTemplateId: template.id },
        '01938ccc-0000-7000-8000-000000000023',
      ),
    ).toThrow();
    expect(store.dataset.types.find((t) => t.id === type.id)?.inspectionTemplateId).toBeUndefined();
  });
});
