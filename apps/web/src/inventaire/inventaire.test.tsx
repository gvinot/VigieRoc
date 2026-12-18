// @vitest-environment jsdom
/**
 * INV-01 · Inventaire sur téléphone, sur l'API simulée, d'après InventaireMobile,
 * InventaireFiltresMobile et InventaireSelectionMobile : la liste resserrée, deux lignes par
 * équipement, le verdict réduit à son icône ; les filtres ; la sélection, qui propose
 * « Contrôler » (P7) et « Imprimer les étiquettes » (INV-07), chacune avec sa permission. Le
 * bouton + et la sélection n'apparaissent qu'avec leur permission.
 */
import type { EquipmentListQuery } from '@app/contracts';
import { isoDate } from '@app/domain';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { VERDICT_LABELS } from '../labels';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import { ligneInventaire, listeInventaire } from '../test/inventaire';
import { formatCount } from '../accueil/texte';
import { countText } from './filtres';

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
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

function renderAt(path: string, from?: string, client: QueryClient = createQueryClient()) {
  const router = createMemoryRouter(appRoutes, {
    initialEntries: from ? [from, path] : [path],
    initialIndex: from ? 1 : 0,
  });
  render(
    <QueryClientProvider client={client}>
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

const list = (query: Partial<EquipmentListQuery> = {}) =>
  store.listEquipment({ limit: 200, includeDisposed: false, ...query });

const plain = (text: string) => text.replace(/\s/g, ' ');
/** Le bouton de la feuille Filtres : « Voir 3 équipements ». */
const see = (total: number) =>
  plain(`Voir ${formatCount(total)} équipement${total > 1 ? 's' : ''}`);
/** Le libellé de l'icône de tri ; l'espace avant les deux-points est insécable. */
const sortLabel = (sort: string) => new RegExp(`^Trier, actuellement\\s:\\s${sort}$`);
const siteId = (name: string) => store.dataset.sites.find((s) => s.name === name)?.id ?? '';
const typeId = (code: string) => store.dataset.types.find((t) => t.code === code)?.id ?? '';

describe('La liste resserrée', () => {
  it('le total de l’API, puis une ligne par équipement, dans l’ordre des identifiants', async () => {
    renderAt('/inventaire');
    expect(await screen.findByRole('heading', { name: 'Inventaire' })).toBeTruthy();
    const { total, items } = list();
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
    const rows = screen.getAllByRole('link', { name: /^[A-Z]{3}-\d{5}/ });
    expect(rows.length).toBe(50);
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(
      items.slice(0, 50).map((i) => `/fiche/${i.code}`),
    );
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getByRole('link', { name: 'Inventaire' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('« Afficher plus » charge la page suivante de l’API', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Afficher plus' }));
    const { items } = list();
    expect(await screen.findByText(items[50]?.code ?? '')).toBeTruthy();
  });

  it.each(
    // Une ligne par verdict présent dans le parc : l'icône seule, son libellé lu en aria-label.
    [
      ...new Map(list({ includeDisposed: true }).items.map((i) => [i.verdict.title, i])).values(),
    ].map(
      (i) =>
        [VERDICT_LABELS[i.verdict.title], i.code, i.safetyStatus.status === 'disposed'] as const,
    ),
  )('%s : l’icône du verdict de %s', async (label, code, disposed) => {
    renderAt(disposed ? '/inventaire?safetyStatus=disposed' : `/inventaire?q=${code}`);
    const row = await ligneInventaire(code);
    const icon = within(row).getByRole('img', { name: label });
    expect(icon.textContent).toBe('');
  });

  it('la deuxième ligne : site, emplacement, « emprunté » et « retour le »', async () => {
    const loaned = list({ availability: ['on_loan'] }).items.find((i) => i.loanDueOn);
    if (!loaned?.loanDueOn) throw new Error('aucun emprunt daté');
    renderAt(`/inventaire?q=${loaned.code}`);
    const row = await ligneInventaire(loaned.code);
    // Réponse du club du 05/12 (H81) : la date de retour prévue sur chaque ligne empruntée, dite
    // « retour le » à la demande du club.
    // Demande du club du 06/12 (H121) : JJ/MM/AA, puis l'emprunteur « P. Nom ».
    const [year = '', month, day] = loaned.loanDueOn.split('-');
    const due = `${day ?? ''}/${month ?? ''}/${year.slice(-2)}`;
    expect(loaned.loanBorrowerShortName).toMatch(/^[A-Z]\. /);
    expect(
      within(row).getByText(
        new RegExp(
          `${loaned.siteName}.*· emprunté · retour le ${due} · ${loaned.loanBorrowerShortName ?? ''}$`,
        ),
      ),
    ).toBeTruthy();
  });

  it('sans la permission de l’annuaire (section 7), la ligne s’arrête à la date de retour', async () => {
    asUser('J. Durand');
    const loaned = list({ availability: ['on_loan'] }).items.find((i) => i.loanDueOn);
    if (!loaned?.loanDueOn) throw new Error('aucun emprunt daté');
    expect(loaned.loanBorrowerShortName).toBeUndefined();
    renderAt(`/inventaire?q=${loaned.code}`);
    const row = await ligneInventaire(loaned.code);
    expect(within(row).getByText(/· emprunté · retour le \d\d\/\d\d\/\d\d$/)).toBeTruthy();
  });

  it('la recherche porte sur l’identifiant, le n° de série ou le nom', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    const field = await screen.findByRole('searchbox', { name: 'Identifiant, n° de série ou nom' });
    await user.type(field, 'casque');
    const { total } = list({ q: 'casque' });
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
  });
});

describe('[VALIDÉ le 16/12, Q97] Le nom interne', () => {
  it('la recherche le trouve ; il s’affiche sous le modèle, dans la ligne', async () => {
    const target = store.dataset.equipment.find(
      (e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId,
    );
    if (!target) throw new Error('équipement');
    target.internalName = 'Corde rouge du mur';
    const user = userEvent.setup();
    renderAt('/inventaire');
    const field = await screen.findByRole('searchbox', { name: 'Identifiant, n° de série ou nom' });
    await user.type(field, 'rouge du mur');
    const row = await ligneInventaire(target.internalCode);
    const name = within(row).getByText('Corde rouge du mur');
    const model = within(row).getByText(
      store.dataset.models.find((m) => m.id === target.modelId)?.name ?? '',
    );
    expect(model.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByText(plain(countText(1, false)))).toBeTruthy();
  });

  it('sans nom interne, la ligne n’a que ses deux lignes', async () => {
    const target = store.dataset.equipment.find(
      (e) => e.safetyStatus !== 'disposed' && !e.parentEquipmentId,
    );
    if (!target) throw new Error('équipement');
    renderAt(`/inventaire?q=${target.internalCode}`);
    const row = await ligneInventaire(target.internalCode);
    expect(row.querySelector('.ep-ligne__textes')?.children).toHaveLength(2);
  });
});

describe('Le bouton Filtres (InventaireMobile, 03/12)', () => {
  it('un seul bouton, à droite de la recherche, sans rangée de bulles', async () => {
    renderAt('/inventaire');
    const search = await screen.findByRole('searchbox', {
      name: 'Identifiant, n° de série ou nom',
    });
    const button = screen.getByRole('button', { name: 'Filtres' });
    expect(search.closest('.recherche')).toBe(button.closest('.recherche'));
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.textContent).toBe('');
    for (const name of ['Type', 'Site', 'Échéances', 'Disponibilité']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('group', { name: 'Filtres en cours' })).toBeNull();
  });

  it.each([
    ['?alert=inspection_overdue', 'Filtres, 1 actif', '1'],
    [
      '?siteId=SITE&alert=obsolescence_n1,obsolescence_n2,end_of_life_passed',
      'Filtres, 4 actifs',
      '4',
    ],
    // La recherche reste dans son champ : elle ne compte pas.
    ['?q=casque', 'Filtres', ''],
  ])('%s : « %s »', async (search, label, shown) => {
    renderAt(`/inventaire${search.replace('SITE', siteId('Aplemont'))}`);
    const button = await screen.findByRole('button', { name: label });
    expect(button.textContent).toBe(shown);
  });

  it('les puces retirables des filtres en cours restent sous la recherche', async () => {
    const user = userEvent.setup();
    renderAt(`/inventaire?alert=inspection_overdue&siteId=${siteId('Aplemont')}`);
    const chips = await screen.findByRole('group', { name: 'Filtres en cours' });
    const search = screen.getByRole('searchbox', { name: 'Identifiant, n° de série ou nom' });
    expect(search.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(
      within(chips).getByRole('button', { name: 'Retirer le filtre Contrôle échu' }),
    );
    expect(await screen.findByRole('button', { name: 'Filtres, 1 actif' })).toBeTruthy();
  });
});

/** Coche une puce d'un groupe de la feuille Filtres. */
async function choose(user: UserEvent, group: string, chip: string) {
  const sheet = screen.getByRole('dialog', { name: 'Filtres' });
  const set = within(sheet).getByRole('group', { name: group });
  // Le groupe Type s'ouvre replié (demande du 06/12) : on l'ouvre d'abord.
  const folded = within(set).queryByRole('button', { expanded: false });
  if (folded) await user.click(folded);
  await user.click(within(set).getByRole('button', { name: chip }));
}

describe('Les filtres', () => {
  it('la feuille compte avec l’API avant d’appliquer, comme la maquette', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Type', 'Baudrier');
    await choose(user, 'Site', 'Aplemont');
    await choose(user, 'Échéances', 'Contrôle échu');
    const { total, items } = list({
      typeId: [typeId('BAU')],
      siteId: [siteId('Aplemont')],
      alert: ['inspection_overdue'],
    });
    const apply = await screen.findByRole('button', { name: see(total) });
    await user.click(apply);
    expect(screen.queryByRole('dialog', { name: 'Filtres' })).toBeNull();
    expect(router.state.location.search).toContain('alert=inspection_overdue');
    const first = items[0];
    if (!first?.nextInspectionDueOn) throw new Error('aucun contrôle échu');
    // La liste d'avant reste affichée jusqu'à la nouvelle : attendre le nouveau nombre.
    await listeInventaire(countText(total, false));
    const row = await ligneInventaire(first.code);
    expect(within(row).getByText(/· échu le \d\d\/\d\d\/\d{4}$/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /^BAU-/ })).toHaveLength(items.length);
  });

  it.each([
    ['Statut de sécurité', 'Immobilisé', { safetyStatus: ['immobilized'] as ['immobilized'] }],
    ['Disponibilité', 'Introuvable', { availability: ['missing'] as ['missing'] }],
    ['Échéances', 'Fin de vie proche', { verdict: 'end_of_life_near' }],
    // L'alerte de priorité haute, cochable avec les autres échéances depuis le 04/12.
    ['Échéances', 'Emprunt en retard', { alert: ['loan_overdue'] as ['loan_overdue'] }],
  ] as const)('%s, %s : la liste de l’API', async (group, chip, query) => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, group, chip);
    const { total } = list(query);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
  });

  it('Échéances : plusieurs valeurs cochées ensemble, une puce chacune', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Échéances', 'Obsolescence N-1');
    await choose(user, 'Échéances', 'Obsolescence N-2');
    await choose(user, 'Échéances', 'Obsolète');
    const { total } = list({
      alert: ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'],
    });
    expect(total).toBeGreaterThan(list({ alert: ['obsolescence_n1'] }).total);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(router.state.location.search).toBe(
      '?alert=obsolescence_n1%2Cobsolescence_n2%2Cend_of_life_passed',
    );
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
    const chips = within(screen.getByRole('group', { name: 'Filtres en cours' })).getAllByRole(
      'button',
    );
    expect(chips.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Retirer le filtre Obsolescence N-1',
      'Retirer le filtre Obsolescence N-2',
      'Retirer le filtre Obsolète',
    ]);
  });

  it('Rebuté ramène les rebutés, exclus sinon (phase B, section 5)', async () => {
    renderAt('/inventaire?safetyStatus=disposed');
    const { total } = list({ safetyStatus: ['disposed'], includeDisposed: true });
    expect(await screen.findByText(plain(countText(total, true)))).toBeTruthy();
  });

  it('une puce retirée enlève son filtre ; « Effacer » les enlève tous', async () => {
    const user = userEvent.setup();
    renderAt(`/inventaire?alert=inspection_overdue&siteId=${siteId('Aplemont')}`);
    await user.click(await screen.findByRole('button', { name: 'Retirer le filtre Aplemont' }));
    const { total } = list({ alert: ['inspection_overdue'] });
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Filtres, 1 actif' }));
    await user.click(screen.getByRole('button', { name: 'Effacer' }));
    await user.click(await screen.findByRole('button', { name: see(list().total) }));
    expect(screen.queryByRole('button', { name: /^Retirer le filtre/ })).toBeNull();
  });
});

describe('Plusieurs valeurs par filtre, Emplacement et Étiquette (demande du 06/12)', () => {
  const locationId = (name: string) =>
    store.dataset.locations.find((l) => l.name === name)?.id ?? '';

  it('deux sites s’additionnent, un type s’y cumule ; une puce par valeur (H101)', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Site', 'Descartes');
    await choose(user, 'Site', 'Gonneville-la-Mallet');
    await choose(user, 'Type', 'Corde à simple');
    const query = {
      siteId: [siteId('Descartes'), siteId('Gonneville-la-Mallet')],
      typeId: [typeId('COR')],
    };
    const { total } = list(query);
    expect(total).toBe(2);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
    expect(router.state.location.search).toContain(
      `siteId=${siteId('Descartes')}%2C${siteId('Gonneville-la-Mallet')}`,
    );
    const chips = within(screen.getByRole('group', { name: 'Filtres en cours' })).getAllByRole(
      'button',
    );
    expect(chips.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Retirer le filtre Corde à simple',
      'Retirer le filtre Descartes',
      'Retirer le filtre Gonneville-la-Mallet',
    ]);
    // Retirer un site garde l'autre.
    await user.click(screen.getByRole('button', { name: 'Retirer le filtre Descartes' }));
    const { total: one } = list({ ...query, siteId: [siteId('Gonneville-la-Mallet')] });
    expect(await screen.findByText(plain(countText(one, false)))).toBeTruthy();
  });

  it('Emplacement : groupé par site, les sites choisis seulement, et « Sans emplacement » (H100)', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    expect(within(sheet).getByRole('group', { name: 'Emplacements de Aplemont' })).toBeTruthy();
    await choose(user, 'Site', 'Descartes');
    expect(within(sheet).queryByRole('group', { name: 'Emplacements de Aplemont' })).toBeNull();
    const descartes = within(sheet).getByRole('group', { name: 'Emplacements de Descartes' });
    await user.click(within(descartes).getByRole('button', { name: 'Malle ouverture' }));
    const { total } = list({
      siteId: [siteId('Descartes')],
      locationId: [locationId('Malle ouverture')],
    });
    expect(total).toBeGreaterThan(0);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Retirer le filtre Descartes · Malle ouverture' }),
    ).toBeTruthy();
  });

  it('« Sans emplacement » se combine avec un site', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Site', 'Aplemont');
    await choose(user, 'Emplacement', 'Sans emplacement');
    const { total, items } = list({ siteId: [siteId('Aplemont')], locationId: ['none'] });
    expect(items.every((i) => i.locationId === undefined)).toBe(true);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
  });

  it('Étiquette : À étiqueter, Imprimée, Confirmée ; plusieurs ensemble (H105)', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Étiquette', 'À étiqueter');
    await choose(user, 'Étiquette', 'Imprimée');
    const { total } = list({ label: ['unlabeled', 'printed'] });
    expect(total).toBe(list({ label: ['unlabeled'] }).total + list({ label: ['printed'] }).total);
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retirer le filtre À étiqueter' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Retirer le filtre Étiquette imprimée' }),
    ).toBeTruthy();
  });

  it('Verdict garde un seul choix : ses valeurs s’emboîtent (H33)', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    await choose(user, 'Verdict', 'Prêtable');
    await choose(user, 'Verdict', 'Utilisable');
    const verdict = within(screen.getByRole('dialog', { name: 'Filtres' })).getByRole('group', {
      name: 'Verdict',
    });
    const pressed = within(verdict)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
    expect(pressed).toEqual(['Utilisable']);
  });
});

describe('Le tri et le filtre Emprunteur (demandes du club du 05/12)', () => {
  it('l’icône de tri, à droite du nombre : l’ordre de l’API, gardé dans l’adresse avec les filtres ([HYPOTHÈSE H92])', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire?alert=inspection_overdue');
    const count = await screen.findByText(/équipements, hors rebutés/);
    const button = screen.getByRole('button', { name: sortLabel('identifiant') });
    // Dans la même ligne que le nombre, après lui.
    expect(button.parentElement).toBe(count.parentElement);
    expect(count.nextElementSibling).toBe(button);
    await user.click(button);
    const sheet = screen.getByRole('dialog', { name: 'Trier par' });
    const sort = within(sheet).getByRole('group', { name: 'Trier par' });
    expect(
      within(sort)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      'Identifiant',
      'Site',
      'Nom du matériel',
      'Obsolescence la plus proche',
      // Décision du 12/12.
      'Sortie',
      'Emprunteur',
    ]);
    // Le tri actif est coché.
    const active = within(sort).getByRole('button', { name: 'Identifiant' });
    expect(active.getAttribute('aria-pressed')).toBe('true');
    expect(active.querySelector('svg')).toBeTruthy();
    expect(within(sort).getByRole('button', { name: 'Site' }).querySelector('svg')).toBeNull();
    // Un appui choisit le tri et ferme la feuille.
    await user.click(within(sort).getByRole('button', { name: 'Nom du matériel' }));
    expect(screen.queryByRole('dialog', { name: 'Trier par' })).toBeNull();
    const { total, items } = list({ alert: ['inspection_overdue'], sort: 'name' });
    expect(router.state.location.search).toContain('sort=name');
    expect(router.state.location.search).toContain('alert=inspection_overdue');
    expect(await screen.findByText(plain(countText(total, false, 'name')))).toBeTruthy();
    const codes = screen
      .getAllByRole('link', { name: /^[A-Z]{3}-\d{5}/ })
      .map((a) => /[A-Z]{3}-\d{5}/.exec(a.textContent)?.[0]);
    expect(codes).toEqual(items.map((i) => i.code));
    // Le libellé dit le tri actif, et la feuille le coche.
    await user.click(screen.getByRole('button', { name: sortLabel('nom du matériel') }));
    const again = screen.getByRole('dialog', { name: 'Trier par' });
    expect(
      within(again).getByRole('button', { name: 'Nom du matériel' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('tri Sortie : une section par sortie, puis « Non emprunté » (décision du 12/12)', async () => {
    renderAt('/inventaire?sort=outing');
    const { items } = list({ sort: 'outing' });
    const titles = [...new Set(items.map((i) => i.loanSection?.title ?? 'Non emprunté'))];
    expect(titles.at(-1)).toBe('Non emprunté');
    expect(titles[0]).toBe('Sortie couenne');
    const shown = await screen.findByRole('list', { name: 'Équipements' });
    for (const title of titles) expect(await within(shown).findByText(title)).toBeTruthy();
  });

  it('sans borrower.read, la feuille du tri ne propose pas « Emprunteur » (décision du 12/12)', async () => {
    const user = userEvent.setup();
    asUser('J. Durand');
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: sortLabel('identifiant') }));
    const sheet = screen.getByRole('dialog', { name: 'Trier par' });
    expect(within(sheet).getByRole('button', { name: 'Sortie' })).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Emprunteur' })).toBeNull();
  });

  it('la feuille Filtres ne propose plus le tri, et le garde ([HYPOTHÈSE H92])', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire?sort=site');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    expect(within(sheet).queryByRole('group', { name: 'Trier par' })).toBeNull();
    await choose(user, 'Site', 'Aplemont');
    await user.click(
      await within(sheet).findByRole('button', {
        name: see(list({ siteId: [siteId('Aplemont')], sort: 'site' }).total),
      }),
    );
    expect(router.state.location.search).toContain('sort=site');
  });

  it('la feuille du tri se ferme sans rien changer : croix, puis geste retour', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire', '/');
    const button = await screen.findByRole('button', {
      name: sortLabel('identifiant'),
    });
    await user.click(button);
    await user.click(
      within(screen.getByRole('dialog', { name: 'Trier par' })).getByRole('button', {
        name: 'Fermer',
      }),
    );
    expect(screen.queryByRole('dialog', { name: 'Trier par' })).toBeNull();
    await user.click(button);
    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.queryByRole('dialog', { name: 'Trier par' })).toBeNull();
    expect(router.state.location.pathname).toBe('/inventaire');
    expect(router.state.location.search).toBe('');
  });

  it('triée par obsolescence : un intitulé devant chaque groupe que l’API donne ([HYPOTHÈSE H93])', async () => {
    renderAt('/inventaire?sort=end_of_life');
    const listEl = await listeInventaire();
    const rows = within(listEl).getAllByRole('listitem');
    const headings = rows
      .filter((li) => li.classList.contains('ligne-groupe'))
      .map((li) => li.textContent);
    const { items } = list({ sort: 'end_of_life' });
    const present = new Set(items.slice(0, 50).map((i) => i.obsolescenceGroup));
    expect(headings).toEqual(
      (
        [
          ['end_of_life_passed', 'Obsolète'],
          ['obsolescence_n1', 'Obsolescence N-1'],
          ['obsolescence_n2', 'Obsolescence N-2'],
          ['other', 'Autres équipements'],
        ] as const
      )
        .filter(([g]) => present.has(g))
        .map(([, label]) => label),
    );
    expect(headings[0]).toBe('Obsolète');
    // Chaque intitulé précède la première ligne de son groupe.
    const first = rows.find((li) => li.textContent === 'Obsolescence N-1')?.nextElementSibling;
    const firstN1 = items.find((i) => i.obsolescenceGroup === 'obsolescence_n1');
    expect(first?.textContent).toContain(firstN1?.code);
  });

  it.each([
    ['un autre tri', '/inventaire?sort=site'],
    ['sans équipement des échéances d’obsolescence', '/inventaire?sort=end_of_life&q=raquettes'],
  ])('pas d’intitulé : %s', async (_label, path) => {
    renderAt(path);
    const listEl = await listeInventaire();
    expect(listEl.querySelector('.ligne-groupe')).toBeNull();
  });

  it('Emprunteur : ceux qui ont un emprunt en cours ; la liste de leurs emprunts', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    const group = await within(sheet).findByRole('group', { name: 'Emprunteur' });
    const open = new Set(
      store.dataset.loans.filter((l) => l.status === 'open').map((l) => l.borrowerId),
    );
    expect(within(group).getAllByRole('button')).toHaveLength(open.size);
    const hugo = store.dataset.borrowers.find((b) => b.lastName === 'Lambert');
    if (!hugo || !open.has(hugo.id)) throw new Error('Hugo Lambert sans emprunt');
    await choose(user, 'Emprunteur', 'Hugo Lambert');
    const { total } = list({ borrowerId: [hugo.id] });
    await user.click(await screen.findByRole('button', { name: see(total) }));
    expect(
      await screen.findByRole('button', { name: 'Retirer le filtre Hugo Lambert' }),
    ).toBeTruthy();
    expect(await screen.findByText(plain(countText(total, false)))).toBeTruthy();
  });

  it('sans la permission de l’annuaire (section 7), pas de groupe Emprunteur', async () => {
    const user = userEvent.setup();
    asUser('J. Durand');
    renderAt('/inventaire');
    await screen.findByText(/équipements, hors rebutés/);
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    expect(within(sheet).getByRole('group', { name: 'Type' })).toBeTruthy();
    expect(within(sheet).queryByRole('group', { name: 'Emprunteur' })).toBeNull();
  });
});

describe('Le groupe Type, replié à l’ouverture (demande du club du 06/12, H122)', () => {
  const typeToggle = () =>
    within(screen.getByRole('group', { name: 'Type' })).getByRole('button', {
      expanded: false,
    });

  it('fermé, il ne montre pas ses puces ; son titre l’ouvre', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    expect(typeToggle().textContent).toBe('Type');
    expect(screen.queryByRole('button', { name: 'Baudrier' })).toBeNull();
    await user.click(typeToggle());
    expect(screen.getByRole('button', { name: 'Baudrier' })).toBeTruthy();
  });

  it('fermé, il dit combien de types sont cochés', async () => {
    const user = userEvent.setup();
    const types = (code: string) => store.dataset.types.find((t) => t.code === code)?.id ?? '';
    renderAt(`/inventaire?typeId=${types('BAU')},${types('COR')}`);
    await user.click(await screen.findByRole('button', { name: 'Filtres, 2 actifs' }));
    expect(typeToggle().textContent).toBe('Type2 cochés');
    await user.click(typeToggle());
    const set = screen.getByRole('group', { name: 'Type' });
    expect(within(set).getByRole('button', { expanded: true }).textContent).toBe('Type');
  });
});

describe('La feuille Filtres se ferme sans quitter l’inventaire', () => {
  it('l’en-tête : le titre, « Effacer » et la croix Fermer', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire?alert=inspection_overdue');
    await user.click(await screen.findByRole('button', { name: 'Filtres, 1 actif' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    await choose(user, 'Site', 'Aplemont');
    await user.click(within(sheet).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Filtres' })).toBeNull();
    // Rien n'est appliqué : le brouillon est perdu.
    expect(screen.queryByRole('button', { name: 'Retirer le filtre Aplemont' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtres, 1 actif' })).toBeTruthy();
  });

  it('seule la liste des filtres défile : « Voir N équipements » reste hors de la liste', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    const scrolling = sheet.querySelector('.feuille__defilement');
    if (!scrolling) throw new Error('zone qui défile absente');
    // Demande du 06/12 : Emplacement, ses sites (H100) et Étiquette (H105) s'ajoutent.
    const names = within(scrolling as HTMLElement)
      .getAllByRole('group')
      .map(
        (g) =>
          g.getAttribute('aria-label') ??
          document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent,
      );
    expect(names).toEqual([
      'Type',
      'Site',
      'Emplacement',
      ...store.dataset.sites
        .filter((site) => store.dataset.locations.some((l) => l.siteId === site.id))
        .map((site) => site.name)
        .sort((x, y) => x.localeCompare(y, 'fr'))
        .map((name) => `Emplacements de ${name}`),
      'Échéances',
      'Verdict',
      'Statut de sécurité',
      'Disponibilité',
      'Emprunteur',
      'Étiquette',
    ]);
    const apply = await within(sheet).findByRole('button', { name: see(list().total) });
    expect(scrolling.contains(apply)).toBe(false);
    expect(apply.parentElement).toBe(sheet);
    expect(scrolling.contains(within(sheet).getByRole('button', { name: 'Fermer' }))).toBe(false);
  });

  it('le geste retour ferme la feuille ; le suivant quitte l’inventaire', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire?alert=inspection_overdue', '/accueil');
    await user.click(await screen.findByRole('button', { name: 'Filtres, 1 actif' }));
    await choose(user, 'Site', 'Aplemont');
    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.queryByRole('dialog', { name: 'Filtres' })).toBeNull();
    expect(router.state.location.pathname).toBe('/inventaire');
    expect(router.state.location.search).toBe('?alert=inspection_overdue');
    expect(screen.getByRole('button', { name: 'Filtres, 1 actif' })).toBeTruthy();

    await act(async () => {
      await router.navigate(-1);
    });
    expect(router.state.location.pathname).toBe('/accueil');
  });
});

describe('Droits : une action sans permission n’apparaît pas', () => {
  it.each([
    [
      'A. Roux',
      'responsable du matériel habilité EPI',
      true,
      ['Ajouter au sac', 'Imprimer les étiquettes', 'Contrôler'],
    ],
    // Validé le 07/12 : l'encadrant ne crée pas d'équipement. Q93 (18/12) : il imprime les
    // étiquettes (label.print).
    [
      'C. Martin',
      'encadrant habilité EPI',
      false,
      ['Ajouter au sac', 'Imprimer les étiquettes', 'Contrôler'],
    ],
    ['M. Garnier', 'président', false, []],
    [
      'A. Leroy',
      'administrateur, sans habilitation EPI',
      true,
      ['Ajouter au sac', 'Imprimer les étiquettes'],
    ],
    ['J. Durand', 'adhérent', false, []],
    // Décision du 12/12 : il prête et déplace, il a donc un panier (H197) ; Q93 : il imprime.
    [
      'B. Morel',
      'trésorier et encadrant, sans habilitation EPI',
      false,
      ['Ajouter au sac', 'Imprimer les étiquettes'],
    ],
  ] as const)('%s (%s) : + %s, sélection %j', async (name, _role, canCreate, actions) => {
    const user = userEvent.setup();
    asUser(name);
    const client = createQueryClient();
    renderAt('/inventaire', undefined, client);
    await listeInventaire();
    // La liste peut arriver avant /me : on attend les permissions, puis les actions qu'elles
    // ouvrent, sans délai fixe. Une action absente ne se lit qu'une fois /me reçu.
    await waitFor(() => {
      expect(client.getQueryState(['me'])?.status).toBe('success');
    });
    if (canCreate) await screen.findByRole('link', { name: 'Nouvel équipement' });
    else expect(screen.queryByRole('link', { name: 'Nouvel équipement' })).toBeNull();
    if (actions.length === 0) {
      expect(screen.queryByRole('button', { name: 'Sélectionner' })).toBeNull();
      return;
    }
    const selectButton = await screen.findByRole('button', { name: 'Sélectionner' });
    await user.click(selectButton);
    const footer = screen.getByRole('contentinfo');
    expect(
      within(footer)
        .getAllByRole('button')
        .map((x) => x.textContent),
    ).toEqual(actions);
  });

  it('le + mène à la création d’un équipement (INV-03)', async () => {
    const user = userEvent.setup();
    const router = renderAt('/inventaire');
    await user.click(await screen.findByRole('link', { name: 'Nouvel équipement' }));
    expect(router.state.location.pathname).toBe('/inventaire/nouveau');
    expect(await screen.findByRole('heading', { name: 'Nouvel équipement' })).toBeTruthy();
  });
});

describe('La sélection, pour contrôler (P7)', () => {
  async function select(user: UserEvent, codes: readonly string[]) {
    await user.click(await screen.findByRole('button', { name: 'Sélectionner' }));
    for (const code of codes) {
      await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${code}`) }));
    }
  }

  const overdue = () =>
    list({ typeId: [typeId('BAU')], siteId: [siteId('Aplemont')], alert: ['inspection_overdue'] })
      .items;
  const filtered = () =>
    `/inventaire?typeId=${typeId('BAU')}&siteId=${siteId('Aplemont')}&alert=inspection_overdue`;

  it('l’en-tête compte la sélection ; « Imprimer les étiquettes », puis « Contrôler »', async () => {
    const user = userEvent.setup();
    renderAt(filtered());
    const [a, b] = overdue();
    await select(user, [a?.code ?? '', b?.code ?? '']);
    expect(screen.getByRole('heading', { name: '2 sélectionnés' })).toBeTruthy();
    const footer = screen.getByRole('contentinfo');
    expect(
      within(footer)
        .getAllByRole('button')
        .map((x) => x.textContent),
    ).toEqual(['Ajouter au sac', 'Imprimer les étiquettes', 'Contrôler 2']);
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nouvel équipement' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Tout sélectionner' }));
    expect(
      screen.getByRole('heading', { name: `${String(overdue().length)} sélectionnés` }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Quitter la sélection' }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Inventaire' })).toBeTruthy();
  });

  it('sans équipement coché, « Contrôler » attend', async () => {
    const user = userEvent.setup();
    renderAt(filtered());
    await user.click(await screen.findByRole('button', { name: 'Sélectionner' }));
    expect(screen.getByRole('button', { name: 'Contrôler' }).hasAttribute('disabled')).toBe(true);
  });

  it('« Contrôler 2 » enchaîne les deux contrôles, puis revient à l’inventaire filtré', async () => {
    const user = userEvent.setup();
    const router = renderAt(filtered());
    const [a, b] = overdue();
    if (!a || !b) throw new Error('deux baudriers échus attendus');
    await select(user, [a.code, b.code]);
    await user.click(screen.getByRole('button', { name: 'Contrôler 2' }));

    const inspect = async (code: string) => {
      expect(await screen.findByText(code)).toBeTruthy();
      await screen.findByText(/Étape 1 sur 2/);
      for (const group of screen.getAllByRole('group', { name: /./ })) {
        const yes = within(group).queryByRole('button', { name: 'Conforme' });
        if (yes) await user.click(yes);
      }
      await user.click(screen.getByRole('button', { name: 'Continuer' }));
      await user.click(await screen.findByRole('button', { name: 'Bon' }));
      await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
      await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    };

    await inspect(a.code);
    expect(router.state.location.pathname).toBe(`/equipement/${a.code}/controle`);
    await user.click(screen.getByRole('button', { name: 'Contrôle suivant · 1 restant' }));
    await inspect(b.code);
    expect(screen.queryByRole('button', { name: /Contrôle suivant/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: "Retour à l'inventaire" }));
    expect(router.state.location.pathname).toBe('/inventaire');
    expect(router.state.location.search).toContain('alert=inspection_overdue');
    // Contrôlés conformes, les deux baudriers ne sont plus échus.
    await screen.findByText(plain(countText(overdue().length, false)));
    expect(screen.queryByRole('link', { name: new RegExp(`^${a.code}`) })).toBeNull();
  });
});
