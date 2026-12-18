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
    // Décision du 08/12 : sans majorité confirmée, pas d'entrée Réserver (H169).
    ['L. Henry', ['Inventaire', 'Mon compte']],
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

  it('P. Dumas : refusée, avec la raison de l’API', async () => {
    asUser('P. Dumas');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /votre licence n’est pas enregistrée/,
    );
  });

  it('L. Henry, adresse saisie à la main : réservation impossible, avec la raison (H169)', async () => {
    asUser('L. Henry');
    renderAt('/reserver');
    expect(await screen.findByText('Réservation impossible')).toBeTruthy();
    expect(screen.getByText(/Votre majorité n’est pas confirmée/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Envoyer la demande' })).toBeNull();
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

    // Décision du 08/12 : la demande est dans le filtre « À accepter » de l'onglet Sorties.
    asUser('A. Roux');
    renderAt('/operations/sorties?a-accepter');
    const filtre = await screen.findByRole('button', { name: /À accepter/ });
    expect(filtre.getAttribute('aria-pressed')).toBe('true');
    expect(filtre.textContent).toBe('À accepter1');
    await user.click(await screen.findByRole('button', { name: /Nina Girard/ }));
    const lieu = await screen.findByRole('group', { name: "Lieu d'emprunt" });
    await user.click(within(lieu).getByRole('button', { name: 'Aplemont' }));
    await user.click(screen.getByRole('button', { name: "Accepter, lieu d'emprunt Aplemont" }));
    const email = await screen.findByRole('region', { name: "Email à l'adhérent" });
    expect(email.textContent).toMatch(/Lieu d'emprunt\s: Aplemont\./);
    // Terminer revient au filtre, vide ; la sortie perso acceptée est dans « Toutes ».
    await user.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(await screen.findByText('Rien à accepter.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Toutes' }));
    const sorties = await screen.findByRole('list', { name: 'Sorties' });
    const perso = within(sorties).getByText('Calanques').closest('li') as HTMLElement;
    expect(within(perso).getByText('Perso')).toBeTruthy();
    // Décision du 12/12 : la pastille d'état ; acceptée, rien encore prêté.
    expect(within(perso).getByText('À remettre')).toBeTruthy();
    expect(within(perso).getByText(/Matériel réservé\s: 2 casques/)).toBeTruthy();
    cleanup();

    asUser('N. Girard');
    renderAt('/compte');
    const list = await screen.findByRole('list', { name: 'Mes sorties' });
    expect(list.textContent).toContain('Acceptée');
    expect(list.textContent).toMatch(/Lieu d'emprunt\s: Aplemont\./);
  });
});

describe('Décisions du 16/12 : accepter en partie (Q81, motif Q105), l’adhérent annule (Q82)', () => {
  it('A. Roux accepte 1 casque sur 2 ; N. Girard le voit, annule, et l’email part à A. Roux', async () => {
    asUser('N. Girard');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    await screen.findByRole('heading', { name: 'En attente d’acceptation' });
    cleanup();

    asUser('A. Roux');
    renderAt('/operations/sorties?a-accepter');
    await user.click(await screen.findByRole('button', { name: /Nina Girard/ }));
    const casques = await screen.findByRole('list', { name: /^Répartition\s: Casques$/ });
    const acceptees = within(casques).getByRole('status', { name: 'Casques, quantité acceptée' });
    expect(acceptees.textContent).toBe('2');
    // Jamais au-dessus de la demande.
    const plus = within(casques).getByRole('button', {
      name: /^Casques, quantité acceptée\s: ajouter$/,
    });
    expect((plus as HTMLButtonElement).disabled).toBe(true);
    // Q105 (18/12) : pas de motif tant que tout est accepté.
    expect(screen.queryByLabelText('Motif (facultatif)')).toBeNull();
    await user.click(
      within(casques).getByRole('button', { name: /^Casques, quantité acceptée\s: retirer$/ }),
    );
    expect(acceptees.textContent).toBe('1');
    expect(within(casques).getByText(/Accepté\s: 1 sur 2/)).toBeTruthy();
    // La répartition suit : 1 casque au lieu de remise.
    expect(within(casques).getByRole('status', { name: 'Casques à Louis Blanc' }).textContent).toBe(
      '1',
    );
    // Q105 (18/12) : une quantité réduite, le motif facultatif apparaît.
    await user.type(screen.getByLabelText('Motif (facultatif)'), 'Un casque part en contrôle.');
    await user.click(screen.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Réservation acceptée en partie' }),
    ).toBeTruthy();
    expect(screen.getByText(/Non accepté\s: 1 casque\./)).toBeTruthy();
    const email = await screen.findByRole('region', { name: "Email à l'adhérent" });
    expect(email.textContent).toContain('est acceptée en partie');
    expect(email.textContent).toContain("N'est pas accepté : 1 × Casque.");
    expect(email.textContent).toContain('Motif : Un casque part en contrôle.');
    cleanup();

    asUser('N. Girard');
    renderAt('/compte');
    const list = await screen.findByRole('list', { name: 'Mes sorties' });
    expect(list.textContent).toContain('1 casque · retrait demandé à Louis Blanc');
    expect(list.textContent).toMatch(/Non accepté\s: 1 casque\./);
    await user.click(within(list).getByRole('link', { name: 'Voir ou annuler la réservation' }));
    await user.click(await screen.findByRole('button', { name: 'Annuler la réservation…' }));
    await user.click(screen.getByRole('button', { name: 'Annuler la réservation' }));
    const toManager = await screen.findByRole('region', {
      name: 'Email au responsable du matériel',
    });
    expect(toManager.textContent).toContain('a.roux@exemple.invalid');
    expect(toManager.textContent).toContain('Lieu de remise : Louis Blanc.');
    expect(toManager.textContent).toContain('- 1 × Casque');
  });
});

describe('Décision du 08/12 : une sortie perso depuis « Nouvelle sortie » (H175)', () => {
  it('C. Martin décoche « Sortie officielle » : la réservation d’un adhérent, acceptée d’office', async () => {
    asUser('C. Martin');
    const user = userEvent.setup();
    renderAt('/operations/sorties');
    await user.click(await screen.findByRole('button', { name: 'Nouvelle sortie' }));
    await user.click(await screen.findByRole('checkbox', { name: /Sortie officielle/ }));
    await user.selectOptions(await screen.findByLabelText('Pour'), 'Nina Girard');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Réserver 2 équipements' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Réservation acceptée' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Terminer' }));
    const list = await screen.findByRole('list', { name: 'Sorties' });
    const perso = within(list).getByText('Calanques').closest('li') as HTMLElement;
    expect(within(perso).getByText('Perso')).toBeTruthy();
    expect(within(perso).getByText(/Nina Girard/)).toBeTruthy();
    // L'encadrant n'accepte pas : pas de filtre « À accepter ». La ligne ouvre la fiche (Q78).
    expect(screen.queryByRole('button', { name: /À accepter/ })).toBeNull();
    await user.click(within(perso).getByRole('button'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Calanques' })).toBeTruthy();
  });
});

/** Une sortie perso de Nina Girard, acceptée d'office par C. Martin : deux casques à Louis Blanc. */
function acceptedReservation() {
  asUser('C. Martin');
  const siteId = store.dataset.sites.find((x) => x.name === 'Louis Blanc')?.id ?? '';
  const dates = { startOn: isoDate('2026-12-19'), endOn: isoDate('2026-12-20') };
  const helmet = store
    .personalAvailability({ ...dates, siteIds: [siteId] })
    .items.find((i) => i.typeName === 'Casque');
  const girard = store.dataset.borrowers.find((b) => b.lastName === 'Girard');
  if (!helmet || !girard) throw new Error('casque, Girard');
  const { reservation } = store.createPersonalReservation(
    {
      ...dates,
      borrowerId: girard.id,
      siteIds: [siteId],
      outingPlace: 'Calanques',
      lines: [{ typeId: helmet.typeId, quantity: 2 }],
    },
    'cle-fiche-perso',
  );
  return { reservation, siteId, typeId: helmet.typeId };
}

describe('Q78 : la fiche d’une sortie perso ([PROPOSITION de Guillaume, 08/12])', () => {
  it('A. Roux l’ouvre depuis Sorties, puis « Prêter » : l’adhérent et la réservation déjà choisis', async () => {
    const { siteId, typeId } = acceptedReservation();
    asUser('A. Roux');
    const user = userEvent.setup();
    renderAt('/operations/sorties');
    const sorties = await screen.findByRole('list', { name: 'Sorties' });
    await user.click(within(sorties).getByRole('button', { name: /Calanques/ }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Calanques' })).toBeTruthy();
    expect(screen.getByText('Perso')).toBeTruthy();
    expect(screen.getByText('À remettre')).toBeTruthy();
    const info = (label: string) => screen.getByText(label).closest('div')?.textContent;
    expect(info('Adhérent')).toBe('AdhérentNina Girard');
    expect(info("Lieu d'emprunt")).toBe("Lieu d'empruntLouis Blanc");
    const materiel = screen.getByRole('list', { name: 'Matériel réservé' });
    expect(materiel.textContent).toBe('2 casques');

    // « Prêter » ouvre le prêt perso (P5), la caméra prête pour le matériel.
    await user.click(screen.getByRole('button', { name: 'Prêter' }));
    const casque = store.dataset.equipment.find(
      (e) =>
        e.siteId === siteId &&
        store.dataset.models.find((m) => m.id === e.modelId)?.typeId === typeId &&
        store.verdictOf(e, 'personal').loanable,
    );
    if (!casque) throw new Error('casque prêtable');
    await user.click(await screen.findByRole('button', { name: /Saisir le code/ }));
    await user.type(screen.getByLabelText("Code de l'équipement"), casque.internalCode);
    await user.click(screen.getByRole('button', { name: 'Ajouter au prêt' }));
    await user.click(await screen.findByRole('button', { name: 'Voir le prêt (1)' }));
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await screen.findByText('Étape 2 sur 3 · Emprunteur');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Nina Girard/ }).checked).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: /Retirer la réservation/ }).checked,
    ).toBe(true);
  });

  it('refusée : son motif ; sans borrower.read ni loan.write, ni nom ni « Prêter »', async () => {
    asUser('N. Girard');
    const user = userEvent.setup();
    renderAt('/reserver');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }));
    await screen.findByRole('heading', { name: 'En attente d’acceptation' });
    cleanup();
    const id = store.dataset.reservations.at(-1)?.id ?? '';
    asUser('A. Roux');
    store.decidePersonalReservation(
      id,
      { decision: 'refuse', reason: 'Casques en révision' },
      'cle-refus',
    );

    asUser('N. Girard');
    renderAt(`/sorties-perso/${id}`);
    expect(await screen.findByText('Refusée')).toBeTruthy();
    expect(screen.getByText(/Motif\s: Casques en révision/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Matériel demandé' }).textContent).toBe('2 casques');
    expect(screen.queryByText('Adhérent')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Prêter' })).toBeNull();
  });

  it('correction du 08/12 : l’ancienne adresse des Réservations mène au filtre « À accepter »', async () => {
    asUser('A. Roux');
    const router = renderAt('/operations/reservations');
    const filtre = await screen.findByRole('button', { name: /À accepter/ });
    expect(filtre.getAttribute('aria-pressed')).toBe('true');
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      '/operations/sorties?a-accepter',
    );
  });
});

describe('Décision du 08/12 : l’historique d’emprunt (H172)', () => {
  it('Mon compte : « Mes emprunts », en cours et passés', async () => {
    asUser('N. Girard');
    renderAt('/compte');
    expect(await screen.findByRole('heading', { name: 'Mes emprunts' })).toBeTruthy();
  });

  it('la fiche d’un adhérent, avec borrower.read : son historique', async () => {
    asUser('B. Morel');
    const user = userEvent.setup();
    renderAt('/adherents');
    await user.click(await screen.findByRole('button', { name: /Léa Bernard/ }));
    const list = await screen.findByRole('list', { name: "Historique d'emprunt" });
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(list.textContent).toMatch(/Emprunté le/);
  });
});

describe('Licence notée par le trésorier (H160)', () => {
  it('décision du 08/12 : L. Henry, non majeure, sans bouton pour la cotisation (H171)', async () => {
    asUser('B. Morel');
    const user = userEvent.setup();
    renderAt('/adherents');
    await user.click(await screen.findByRole('button', { name: /Louise Henry/ }));
    expect(await screen.findByText(/la cotisation emprunt ne peut pas être notée/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Noter la cotisation payée' })).toBeNull();
  });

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
