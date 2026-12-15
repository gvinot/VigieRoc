// @vitest-environment jsdom
/**
 * P3 · Préparer une sortie officielle et P4 · Remettre le matériel, sur l'API simulée : la file
 * des sorties, la création en deux étapes avec la réservation et ses manques (SortieCreer,
 * SortieReserver, SortieReservee), la sortie (RemiseSortie), la remise en rafale avec ses refus
 * (RemiseRafale, RemiseRefus), la validation et la remise enregistrée (RemiseValider,
 * RemiseEnregistree), et la confirmation avant de quitter, geste retour compris. La caméra
 * n'existe pas sous jsdom : les codes se saisissent.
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
import { installImageStubs } from '../test/images';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T15:20:00.000Z');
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

/** S8 : la Sortie falaise, du 06/12 au 07/12, 6 cordes et 24 dégaines réservées à Aplemont. */
const falaiseId = () => store.dataset.scenarios.S8.outingIds?.[0] ?? '';

/** Les équipements d'un type à Aplemont, prêtables ou non pour une sortie officielle. */
function units(typeCode: string, loanable: boolean): string[] {
  const d = store.dataset;
  const site = d.sites.find((s) => s.name === 'Aplemont')?.id;
  const type = d.types.find((t) => t.code === typeCode)?.id;
  return d.equipment
    .filter((eq) => eq.parentEquipmentId === undefined && eq.siteId === site)
    .filter((eq) => d.models.find((m) => m.id === eq.modelId)?.typeId === type)
    .filter((eq) => store.verdictOf(eq, 'official_outing').loanable === loanable)
    .map((eq) => eq.internalCode)
    .sort();
}

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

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

/**
 * Le geste retour du téléphone. On l'appelle une fois l'écran dans l'état voulu, jamais après un
 * délai : la garde suit ce qui est affiché.
 */
const gestureBack = async (router: ReturnType<typeof renderAt>) => {
  await act(async () => {
    await router.navigate(-1);
  });
};

// --- P3 ----------------------------------------------------------------------------------------

async function fillOuting(user: UserEvent, { approved = true } = {}) {
  await user.type(await screen.findByLabelText('Nom de la sortie'), 'Sortie grandes voies');
  fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-06' } });
  fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-12-07' } });
  await user.type(screen.getByLabelText('Lieu'), 'Falaise (lieu de démonstration)');
  const leader = screen.getByLabelText('Responsable de sortie');
  await within(leader).findByRole('option', { name: 'Paul Lemoine' });
  await user.selectOptions(leader, 'Paul Lemoine');
  if (approved) {
    await user.click(screen.getByRole('switch', { name: 'Validée par le président' }));
    await user.type(screen.getByLabelText('Par'), 'M. Garnier');
    fireEvent.change(screen.getByLabelText('Le'), { target: { value: '2026-11-25' } });
  }
}

// Testing Library compare au texte affiché, espaces insécables ramenées à des espaces.
describe('P3 : préparer une sortie officielle', () => {
  it('la file des sorties, puis « Nouvelle sortie »', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/operations/sorties']);
    const list = await screen.findByRole('list', { name: 'Sorties' });
    const falaise = within(list).getByText('Sortie falaise').closest('li') as HTMLElement;
    // Décision du 12/12 : la pastille d'état, calculée par l'API ; validée, rien encore remis.
    expect(within(falaise).getByText('À remettre')).toBeTruthy();
    // Demande du club du 05/12 : la période de la réservation.
    expect(within(falaise).getByText('Réservé du 06/12 au 07/12/2026')).toBeTruthy();
    // La sortie initiation du jeu fictif (H114) suit, la plus proche d'abord.
    expect(within(list).getByText('Réservé du 09/12 au 10/12/2026')).toBeTruthy();
    // Décision du 08/12 : la pastille de type ; un seul bouton, « Nouvelle sortie ».
    expect(within(falaise).getByText('Officielle')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Réserver pour une sortie perso' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Nouvelle sortie' }));
    expect(router.state.location.pathname).toBe('/sorties/nouvelle');
    expect(await screen.findByText('Étape 1 sur 2 · La sortie')).toBeTruthy();
    // La case « Sortie officielle », cochée (outing.write, H175).
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: /Sortie officielle/ }).checked,
    ).toBe(true);
  });

  it('réservation avec manque : la carte le signale, l’API l’enregistre et envoie le récapitulatif', async () => {
    const user = userEvent.setup();
    renderAt(['/operations/sorties', '/sorties/nouvelle']);
    await fillOuting(user);
    await user.click(screen.getByRole('button', { name: 'Continuer : réserver le matériel' }));

    // La falaise réserve 6 des 8 cordes d'Aplemont sur la même période (RM-27).
    await screen.findByRole('list', { name: 'Quantités à réserver' });
    const sites = screen.getByRole('group', { name: 'Site' });
    // Décision du club du 06/12 : les sites qui ne prêtent pas ne sont pas proposés (H119).
    expect(
      within(sites)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Aplemont', 'Louis Blanc']);
    await user.click(within(sites).getByRole('button', { name: 'Aplemont' }));
    expect(within(sites).getByRole('button', { name: 'Aplemont', pressed: true })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Quantités à réserver' });
    const cords = within(list).getByText('Cordes à simple').closest('li');
    if (!cords) throw new Error('Cordes à simple');
    expect(within(cords).getByText('2 disponibles')).toBeTruthy();
    for (let i = 0; i < 4; i += 1) {
      await user.click(within(cords).getByRole('button', { name: /Cordes à simple.*ajouter/ }));
    }
    expect(within(cords).getByText('2 disponibles : il en manque 2')).toBeTruthy();
    expect(
      screen.getByText(
        // Décision du 06/12 : seuls les sites qui prêtent (H119).
        '1 corde à simple est disponible à Louis Blanc sur la période.',
      ),
    ).toBeTruthy();
    const harnesses = within(list).getByText('Baudriers').closest('li');
    if (!harnesses) throw new Error('Baudriers');
    await user.click(within(harnesses).getByRole('button', { name: /Baudriers.*ajouter/ }));

    await user.click(screen.getByRole('button', { name: 'Réserver 5 équipements' }));
    expect(
      await screen.findByRole('heading', { name: 'Sortie grandes voies, matériel réservé' }),
    ).toBeTruthy();
    expect(screen.getByText('4, Aplemont · 2 manquent')).toBeTruthy();
    expect(screen.getByText('1, Aplemont')).toBeTruthy();
    expect(screen.getByText('Récapitulatif envoyé à P. Lemoine par email')).toBeTruthy();
    expect(screen.getByText('Validée par M. Garnier, président, le 25/11/2026')).toBeTruthy();
    expect(screen.getByText(/sortie créée le 02\/12\/2026 à/)).toBeTruthy();
    expect(store.outbox.at(-1)?.to).toBe('paul.lemoine@exemple.invalid');
    expect(store.dataset.outings.at(-1)?.title).toBe('Sortie grandes voies');
  });

  it('une période fausse est refusée par l’API, sous « Au »', async () => {
    const user = userEvent.setup();
    renderAt(['/sorties/nouvelle']);
    await fillOuting(user, { approved: false });
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-12-05' } });
    await user.click(screen.getByRole('button', { name: 'Continuer : réserver le matériel' }));
    expect(
      await screen.findByText('La fin de la sortie ne peut pas précéder son début.'),
    ).toBeTruthy();
    expect(screen.getByText('Étape 1 sur 2 · La sortie')).toBeTruthy();
  });

  it('une sortie déjà finie est refusée sous « Au » : elle se perdrait hors de la file (H123)', async () => {
    const user = userEvent.setup();
    renderAt(['/sorties/nouvelle']);
    await fillOuting(user, { approved: false });
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-11-28' } });
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-11-29' } });
    await user.click(screen.getByRole('button', { name: 'Continuer : réserver le matériel' }));
    expect(
      await screen.findByText('Cette sortie est déjà finie : vérifiez ses dates.'),
    ).toBeTruthy();
    expect(screen.getByText('Étape 1 sur 2 · La sortie')).toBeTruthy();
  });

  it('quitter la saisie demande confirmation, geste retour compris ; l’étape 2 revient à l’étape 1', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/operations/sorties', '/sorties/nouvelle']);
    await fillOuting(user, { approved: false });
    await user.click(screen.getByRole('button', { name: 'Continuer : réserver le matériel' }));
    await screen.findByRole('list', { name: 'Quantités à réserver' });

    // Depuis l'étape 2, le geste retour revient à l'étape 1 sans rien perdre.
    await gestureBack(router);
    expect(await screen.findByText('Étape 1 sur 2 · La sortie')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Nom de la sortie').value).toBe(
      'Sortie grandes voies',
    );

    // Depuis l'étape 1, il demande confirmation.
    await gestureBack(router);
    const sheet = await screen.findByRole('dialog', { name: 'Quitter la saisie ?' });
    await user.click(within(sheet).getByRole('button', { name: 'Continuer la saisie' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(router.state.location.pathname).toBe('/sorties/nouvelle');

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await user.click(await screen.findByRole('button', { name: 'Quitter sans créer' }));
    await screen.findByRole('button', { name: 'Nouvelle sortie' });
    expect(router.state.location.pathname).toBe('/operations/sorties');
  });

  it('sans outing.write ni reservation.request, pas de sortie à créer', async () => {
    asUser('M. Garnier');
    renderAt(['/sorties/nouvelle']);
    expect(await screen.findByText('Création impossible')).toBeTruthy();
  });

  it('décision du 08/12 : un adhérent garde son entrée Réserver', async () => {
    asUser('J. Durand');
    const router = renderAt(['/sorties/nouvelle']);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/reserver');
    });
  });
});

// --- P4 ----------------------------------------------------------------------------------------

async function scanCode(user: UserEvent, code: string) {
  await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
  const field = screen.getByLabelText("Code de l'équipement");
  await user.clear(field);
  await user.type(field, code);
  await user.click(screen.getByRole('button', { name: 'Ajouter à la remise' }));
}

async function startHandover(user: UserEvent) {
  const router = renderAt(['/operations/sorties', `/sorties/${falaiseId()}`]);
  await user.click(await screen.findByRole('button', { name: 'Remettre le matériel' }));
  await screen.findByRole('heading', { name: 'Remise · Sortie falaise' });
  return router;
}

describe('P4 : remettre le matériel de la sortie', () => {
  it('la sortie : validée, la réservation comme une liste à compléter', async () => {
    renderAt([`/sorties/${falaiseId()}`]);
    expect(await screen.findByRole('heading', { name: 'Sortie falaise' })).toBeTruthy();
    // Décision du 12/12 : validée, rien encore remis.
    expect(screen.getByText('À remettre')).toBeTruthy();
    // Validée par le président lui-même (07/12, H145).
    expect(screen.getByText(/^le président, M\. Garnier, le /)).toBeTruthy();
    expect(screen.queryByText('Validation notée par')).toBeNull();
    // Aucune source ne fixe de date de retrait (Q54) : seulement le site.
    expect(screen.getByText('Aplemont')).toBeTruthy();
    expect(screen.queryByText(/avant le/)).toBeNull();
    expect(screen.getByText('Matériel à remettre · 0 sur 30')).toBeTruthy();
    expect(screen.getByLabelText(/Cordes à simple.*0 sur 6/)).toBeTruthy();
  });

  it('remise incomplète : acceptés, refusé avec le reste disponible, personne qui retire différente', async () => {
    const user = userEvent.setup();
    await startHandover(user);
    const [cord1 = '', cord2 = ''] = units('COR', true);
    const refused = units('DEG', false)[0] ?? '';

    await scanCode(user, cord1);
    expect(await screen.findByText(`${cord1} · Prêtable`)).toBeTruthy();
    expect(screen.getByText(/· 1 sur 6$/)).toBeTruthy();
    await scanCode(user, cord2);
    await screen.findByText(`${cord2} · Prêtable`);

    // Le refus donne la raison et les dégaines prêtables qui restent à Aplemont.
    await scanCode(user, refused);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(`${refused} refusé`)).toBeTruthy();
    expect(within(alert).getByText('24 autres dégaines prêtables à Aplemont.')).toBeTruthy();
    expect(screen.getByText('Matériel remis · 2 sur 30')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    expect(await screen.findByText('4 cordes à simple et 24 dégaines manquent.')).toBeTruthy();
    const who = screen.getByLabelText<HTMLInputElement>('Personne qui retire');
    expect(who.value).toBe('P. Lemoine');
    expect(screen.getByLabelText<HTMLInputElement>('Date de retour').value).toBe('2026-12-07');
    expect(screen.getByText('Fin de la sortie.')).toBeTruthy();
    await user.clear(who);
    await user.type(who, 'Sarah Leclerc');

    await user.click(screen.getByRole('button', { name: 'Valider la remise de 2 équipements' }));
    expect(
      await screen.findByRole('heading', { name: '2 équipements remis à Sarah Leclerc' }),
    ).toBeTruthy();
    expect(screen.getByText('Retour prévu le 07/12/2026')).toBeTruthy();
    expect(screen.getByText('2, rattachés à la sortie')).toBeTruthy();
    expect(screen.getByText('4 cordes à simple, 24 dégaines')).toBeTruthy();
    expect(screen.getByText(new RegExp(`^${refused}, `))).toBeTruthy();
    const loan = store.dataset.loans.at(-1);
    expect(loan).toMatchObject({ kind: 'official_outing', pickedUpByName: 'Sarah Leclerc' });
  });

  it('audit du 12/12 : « Continuer la remise » revient au scan sans rien perdre', async () => {
    const user = userEvent.setup();
    await startHandover(user);
    const [cord1 = '', cord2 = ''] = units('COR', true);
    await scanCode(user, cord1);
    await screen.findByText(`${cord1} · Prêtable`);
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    const who = await screen.findByLabelText<HTMLInputElement>('Personne qui retire');
    await user.clear(who);
    await user.type(who, 'Sarah Leclerc');

    await user.click(screen.getByRole('button', { name: 'Continuer la remise' }));
    expect(await screen.findByRole('button', { name: 'Terminer les scans' })).toBeTruthy();
    expect(screen.getByText('Matériel remis · 1 sur 30')).toBeTruthy();
    // La liste défile au-dessus du bouton : une région qu'on atteint au clavier.
    expect(screen.getByRole('region', { name: 'Avancement de la remise' }).tabIndex).toBe(0);
    await scanCode(user, cord2);
    await screen.findByText(`${cord2} · Prêtable`);
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    expect(
      await screen.findByRole('button', { name: 'Valider la remise de 2 équipements' }),
    ).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Personne qui retire').value).toBe(
      'Sarah Leclerc',
    );
  });

  it('le lieu de retour, facultatif, à la validation ; la remise et la fiche le montrent ([HYPOTHÈSE H90])', async () => {
    const user = userEvent.setup();
    await startHandover(user);
    const [cord = ''] = units('COR', true);
    await scanCode(user, cord);
    await screen.findByText(`${cord} · Prêtable`);
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));

    const place = await screen.findByRole('group', { name: 'Lieu de retour (facultatif)' });
    const location = within(place).getByLabelText('Emplacement');
    expect(location).toHaveProperty('disabled', true);
    await user.selectOptions(await within(place).findByLabelText('Site'), 'Aplemont');
    await user.selectOptions(location, 'Coffre');
    await user.click(screen.getByRole('button', { name: 'Valider la remise de 1 équipement' }));
    await screen.findByRole('heading', { name: '1 équipement remis à Paul Lemoine' });
    const row = screen.getByText('Lieu de retour').parentElement;
    if (!row) throw new Error('Pas de ligne');
    expect(within(row).getByText('Aplemont · Coffre').closest('.ep-lieu')).toBeTruthy();

    // La fiche de l'équipement emprunté le donne aussi, avec le composant Lieu.
    cleanup();
    renderAt([`/fiche/${cord}`]);
    const text = await screen.findByText(/^Lieu de retour/);
    expect(text.textContent).toBe('Lieu de retour\u00a0: Aplemont · Coffre');
    expect(text.querySelector('.ep-lieu')?.getAttribute('style')).toContain('--lieu-ocre');
  });

  it('sans lieu de retour, ni la remise ni la fiche n’en parlent ([HYPOTHÈSE H90])', async () => {
    const user = userEvent.setup();
    await startHandover(user);
    const [cord = ''] = units('COR', true);
    await scanCode(user, cord);
    await screen.findByText(`${cord} · Prêtable`);
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    await user.click(
      await screen.findByRole('button', { name: 'Valider la remise de 1 équipement' }),
    );
    await screen.findByRole('heading', { name: '1 équipement remis à Paul Lemoine' });
    expect(screen.queryByText('Lieu de retour')).toBeNull();
    cleanup();
    renderAt([`/fiche/${cord}`]);
    await screen.findByRole('heading', { name: cord });
    expect(screen.queryByText(/^Lieu de retour/)).toBeNull();
  });

  // Test d'écran lourd : 30 scans, chacun avec son verdict et son aperçu (3,5 s seul, mesuré le
  // 04/12). Seul ce test dépasse le délai par défaut de 5 s, avec une marge.
  it('remise complète : le responsable retire, la sortie montre sa remise', async () => {
    const user = userEvent.setup();
    const router = await startHandover(user);
    const codes = [...units('COR', true).slice(0, 6), ...units('DEG', true).slice(0, 24)];
    for (const code of codes) {
      await scanCode(user, code);
      await screen.findByText(`${code} · Prêtable`);
    }
    expect(screen.getByText('Matériel remis · 30 sur 30')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    await screen.findByRole('button', { name: 'Valider la remise de 30 équipements' });
    expect(screen.queryByText(/manque/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Valider la remise de 30 équipements' }));
    expect(
      await screen.findByRole('heading', { name: '30 équipements remis à Paul Lemoine' }),
    ).toBeTruthy();
    expect(screen.queryByText('Manquent')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Voir la sortie' }));
    // Décision du 12/12 : le matériel remis, retour à venir.
    expect(await screen.findByText('En cours')).toBeTruthy();
    expect(screen.getByText('30, rattachés à la sortie')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remettre le matériel' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compléter la remise' })).toBeNull();
    expect(router.state.location.pathname).toBe(`/sorties/${falaiseId()}`);
  }, 15_000);

  it('remise incomplète, puis « Compléter la remise » solde les manques ([PROPOSITION] H52)', async () => {
    const cords = units('COR', true).slice(0, 6);
    const quickdraws = units('DEG', true).slice(0, 24);
    const id = (code: string) => store.dataset.equipment.find((e) => e.internalCode === code)?.id;
    store.recordOfficialLoan(
      {
        kind: 'official_outing',
        outingId: falaiseId(),
        lines: [...cords, ...quickdraws.slice(0, 22)].map((c) => ({
          equipmentId: id(c) ?? '',
          accessMode: 'scan' as const,
        })),
      },
      'remise-falaise-1',
    );

    const user = userEvent.setup();
    const router = renderAt([`/sorties/${falaiseId()}`]);
    expect(await screen.findByText('Remise incomplète')).toBeTruthy();
    expect(screen.getByText('2 dégaines')).toBeTruthy();
    expect(screen.getByText('Matériel remis · 28 sur 30')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Compléter la remise' }));
    await screen.findByRole('heading', { name: 'Remise · Sortie falaise' });
    // L'avancement compte la première remise.
    expect(screen.getByText('Matériel remis · 28 sur 30')).toBeTruthy();

    for (const code of quickdraws.slice(22)) {
      await scanCode(user, code);
      await screen.findByText(`${code} · Prêtable`);
    }
    expect(screen.getByText('Matériel remis · 30 sur 30')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    await user.click(
      await screen.findByRole('button', { name: 'Valider la remise de 2 équipements' }),
    );
    expect(
      await screen.findByRole('heading', { name: '2 équipements remis à Paul Lemoine' }),
    ).toBeTruthy();
    expect(screen.queryByText('Manquent')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Voir la sortie' }));
    expect(await screen.findByText('En cours')).toBeTruthy();
    expect(screen.queryByText('Remise incomplète')).toBeNull();
    expect(screen.getByText('Complétée le')).toBeTruthy();
    expect(screen.getByText('30, rattachés à la sortie')).toBeTruthy();
    expect(screen.queryByText('Manquent')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compléter la remise' })).toBeNull();
    expect(router.state.location.pathname).toBe(`/sorties/${falaiseId()}`);
  });

  it('quitter la remise demande confirmation, geste retour compris', async () => {
    const user = userEvent.setup();
    const router = await startHandover(user);
    const [cord = ''] = units('COR', true);
    await scanCode(user, cord);
    await screen.findByText(`${cord} · Prêtable`);

    await gestureBack(router);
    const sheet = await screen.findByRole('dialog', { name: 'Quitter la remise ?' });
    await user.click(within(sheet).getByRole('button', { name: 'Continuer la remise' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(router.state.location.pathname).toBe(`/sorties/${falaiseId()}/remise`);

    // Depuis la validation, le geste retour revient au scan sans rien perdre.
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    await screen.findByRole('button', { name: 'Valider la remise de 1 équipement' });
    await gestureBack(router);
    expect(await screen.findByText('Matériel remis · 1 sur 30')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await user.click(await screen.findByRole('button', { name: 'Quitter sans enregistrer' }));
    await screen.findByRole('heading', { name: 'Sortie falaise' });
    expect(router.state.location.pathname).toBe(`/sorties/${falaiseId()}`);
  });

  it.each([['un lecteur', 'J. Durand', 'Votre profil ne permet pas de remettre du matériel.']])(
    '%s ne remet pas de matériel',
    async (_label, user, text) => {
      asUser(user);
      renderAt([`/sorties/${falaiseId()}`]);
      await screen.findByRole('heading', { name: 'Sortie falaise' });
      expect(screen.queryByRole('button', { name: 'Remettre le matériel' })).toBeNull();
      cleanup();
      renderAt([`/sorties/${falaiseId()}/remise`]);
      expect(await screen.findByText(text)).toBeTruthy();
    },
  );
});

describe('P4 : à la validation, la date limite (Q34) et la photo ([HYPOTHÈSE H54])', () => {
  beforeAll(() => {
    // jsdom ne lit pas les images : un faux lecteur, qui suit ce que fait le navigateur.
    installImageStubs();
  });

  it.each([
    { dueOn: '2026-12-07', warned: false },
    { dueOn: '2045-01-01', warned: true },
  ])('retour prévu le $dueOn : avertissement $warned, sans blocage', async ({ dueOn, warned }) => {
    const user = userEvent.setup();
    await startHandover(user);
    const cord = units('COR', true)[0] ?? '';
    await scanCode(user, cord);
    await screen.findByText(`${cord} · Prêtable`);
    await user.click(screen.getByRole('button', { name: 'Terminer les scans' }));
    await screen.findByRole('button', { name: 'Valider la remise de 1 équipement' });

    fireEvent.change(screen.getByLabelText('Date de retour'), { target: { value: dueOn } });
    const warning = screen.queryByRole('status', { name: 'Date limite avant le retour' });
    expect(warning !== null).toBe(warned);
    if (warning) {
      expect(
        within(warning).getByText(
          new RegExp(`^${cord} atteint sa date limite le .*, avant le retour prévu\\.$`),
        ),
      ).toBeTruthy();
      expect(within(warning).getByText('La remise reste possible.')).toBeTruthy();
    }

    await user.upload(
      screen.getByLabelText('Photographier le matériel remis'),
      new File(['jpeg'], 'cordes.jpg', { type: 'image/jpeg' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Valider la remise de 1 équipement' }),
      ).toHaveProperty('disabled', false);
    });
    await user.click(screen.getByRole('button', { name: 'Valider la remise de 1 équipement' }));
    expect(
      await screen.findByRole('heading', { name: '1 équipement remis à Paul Lemoine' }),
    ).toBeTruthy();
    expect(screen.getByText("1, jointe à l'emprunt")).toBeTruthy();
    const photos = screen.getByRole('list', { name: 'Photos du matériel remis' });
    expect(within(photos).getByRole('img', { name: 'Photo 1, cordes.jpg' })).toBeTruthy();
  });
});

describe('Noter la validation par le président (RM-19, [HYPOTHÈSE H53])', () => {
  /** Une sortie créée sans validation, comme le permet P3. */
  function unapprovedOuting(): string {
    const falaise = store.dataset.outings.find((o) => o.id === falaiseId());
    const { outing } = store.createOuting(
      {
        title: 'Sortie bloc',
        startOn: isoDate('2026-12-12'),
        endOn: isoDate('2026-12-13'),
        place: 'Fontainebleau',
        leaderBorrowerId: falaise?.leaderBorrowerId ?? '',
      },
      'sortie-bloc',
    );
    return outing.id;
  }

  it.each([
    {
      name: 'validée hier : la sortie peut recevoir du matériel',
      by: 'M. Garnier',
      on: '2026-12-01',
      error: undefined,
    },
    {
      name: 'une date future est refusée par l’API',
      by: 'M. Garnier',
      on: '2026-12-03',
      error: 'La validation par le président se note une fois donnée.',
    },
    { name: 'sans nom, rien ne part', by: '', on: '2026-12-01', error: 'Saisissez qui a validé.' },
  ])('$name', async ({ by, on, error }) => {
    const id = unapprovedOuting();
    const user = userEvent.setup();
    renderAt([`/sorties/${id}`]);
    await screen.findByRole('heading', { name: 'Sortie bloc' });
    expect(screen.getByText('En attente de validation')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remettre le matériel' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Noter la validation' }));
    const sheet = screen.getByRole('dialog', { name: 'Noter la validation' });
    // La date du jour est proposée.
    const date = within(sheet).getByLabelText<HTMLInputElement>('Le');
    expect(date.value).toBe('2026-12-02');
    if (by) await user.type(within(sheet).getByLabelText('Par'), by);
    fireEvent.change(date, { target: { value: on } });
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la validation' }));

    if (error) {
      expect(await within(sheet).findByText(error)).toBeTruthy();
      expect(store.dataset.outings.find((o) => o.id === id)?.approvedOn).toBeUndefined();
      return;
    }
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // Décision du 12/12 : validée, rien encore remis.
    expect(await screen.findByText('À remettre')).toBeTruthy();
    expect(screen.getByText('M. Garnier, le 01/12/2026')).toBeTruthy();
    // Validé le 07/12 (H145) : le journal de la sortie dit qui a noté la validation.
    expect(screen.getByText('Validation notée par').nextElementSibling?.textContent).toMatch(
      /^A\. Roux, le 02\/12\/2026/,
    );
    expect(screen.getByRole('button', { name: 'Remettre le matériel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Noter la validation' })).toBeNull();
  });

  it('validé le 07/12 : le président valide lui-même la sortie en attente (H145)', async () => {
    const id = unapprovedOuting();
    asUser('M. Garnier');
    const user = userEvent.setup();
    renderAt([`/sorties/${id}`]);
    await screen.findByRole('heading', { name: 'Sortie bloc' });
    expect(screen.queryByRole('button', { name: 'Noter la validation' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Valider la sortie' }));
    const sheet = screen.getByRole('dialog', { name: 'Valider la sortie' });
    expect(within(sheet).getByText(/en tant que président/)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Valider la sortie' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await screen.findByText('le président, M. Garnier, le 02/12/2026')).toBeTruthy();
    expect(screen.queryByText('Validation notée par')).toBeNull();
    // Le président consulte : il ne remet pas le matériel.
    expect(screen.queryByRole('button', { name: 'Remettre le matériel' })).toBeNull();
    expect(store.dataset.outings.find((o) => o.id === id)?.approvalKind).toBe('president');
  });

  it('audit du 12/12 : le président trouve la sortie à valider dans le filtre « À accepter »', async () => {
    const id = unapprovedOuting();
    asUser('M. Garnier');
    const user = userEvent.setup();
    renderAt(['/operations/sorties?a-accepter']);
    const filtre = await screen.findByRole('button', { name: /À accepter/ });
    expect(filtre.getAttribute('aria-pressed')).toBe('true');
    expect(filtre.textContent).toBe('À accepter1');
    const sorties = await screen.findByRole('list', { name: 'Sorties' });
    expect(within(sorties).getAllByRole('listitem')).toHaveLength(1);
    // La ligne ouvre la fiche de la sortie, et sa validation, comme depuis l'onglet.
    await user.click(within(sorties).getByRole('button', { name: /Sortie bloc/ }));
    await screen.findByRole('heading', { name: 'Sortie bloc' });
    await user.click(await screen.findByRole('button', { name: 'Valider la sortie' }));
    const sheet = screen.getByRole('dialog', { name: 'Valider la sortie' });
    await user.click(within(sheet).getByRole('button', { name: 'Valider la sortie' }));
    expect(await screen.findByText('le président, M. Garnier, le 02/12/2026')).toBeTruthy();
    expect(store.dataset.outings.find((o) => o.id === id)?.approvalKind).toBe('president');
    cleanup();

    renderAt(['/operations/sorties?a-accepter']);
    expect(await screen.findByText('Rien à accepter.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /À accepter/ }).textContent).toBe('À accepter0');
  });

  it('C. Martin, encadrant : il note la validation, il ne valide pas', async () => {
    const id = unapprovedOuting();
    asUser('C. Martin');
    renderAt([`/sorties/${id}`]);
    expect(await screen.findByRole('button', { name: 'Noter la validation' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Valider la sortie' })).toBeNull();
  });

  it.each([
    ['une sortie déjà validée', 'A. Roux', true],
    ['un adhérent', 'J. Durand', false],
  ])('%s : pas de « Noter la validation »', async (_label, name, approved) => {
    const id = approved ? falaiseId() : unapprovedOuting();
    asUser(name);
    renderAt([`/sorties/${id}`]);
    await screen.findByRole('heading', { name: approved ? 'Sortie falaise' : 'Sortie bloc' });
    expect(screen.queryByRole('button', { name: 'Noter la validation' })).toBeNull();
  });
});

describe('Emprunts sans sortie et pastilles de nombre (décisions du 12/12)', () => {
  it('les emprunts perso en cours sont dans Sorties, avec leur état ; la fiche dit le matériel prêté', async () => {
    const user = userEvent.setup();
    renderAt(['/operations/sorties']);
    const list = await screen.findByRole('list', { name: 'Sorties' });
    const late = within(list).getByText('Sortie perso de H. Lambert').closest('li') as HTMLElement;
    expect(within(late).getByText('Perso')).toBeTruthy();
    expect(within(late).getByText('À récupérer')).toBeTruthy();
    expect(within(late).getByText(/Matériel prêté\s: 1 raquette/)).toBeTruthy();
    const couenne = within(list).getByText('Sortie couenne').closest('li') as HTMLElement;
    expect(within(couenne).getByText('À récupérer')).toBeTruthy();
    const lea = within(list).getByText('Sortie perso de L. Bernard').closest('li') as HTMLElement;
    expect(within(lea).getByText('En cours')).toBeTruthy();

    await user.click(within(late).getByRole('button'));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Sortie perso de H. Lambert' }),
    ).toBeTruthy();
    expect(screen.getByText('À récupérer')).toBeTruthy();
    // Sans lieu de la sortie, la ligne n'apparaît pas.
    expect(screen.queryByText('Lieu de la sortie')).toBeNull();
    expect(screen.getByRole('list', { name: 'Matériel prêté' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Annuler/ })).toBeNull();
  });

  it('la barre et les onglets : le nombre de ce qui attend l’action, dans leur nom', async () => {
    renderAt(['/operations/sorties']);
    const counts = store.tasks();
    expect(counts.total).toBeGreaterThan(0);
    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
    expect(
      await within(nav).findByRole('link', {
        name: `Opérations, ${String(counts.total)} à traiter`,
      }),
    ).toBeTruthy();
    const tabs = screen.getByRole('tablist', { name: 'Files de travail' });
    await within(tabs).findByRole('tab', {
      name: `Sorties, ${String(counts.outings)} à traiter`,
    });
    within(tabs).getByRole('tab', { name: `Contrôles, ${String(counts.inspections)} à traiter` });
    // H195 : « Rebuts » n'a pas de pastille.
    expect(within(tabs).getByRole('tab', { name: 'Rebuts' })).toBeTruthy();
  });

  it('rien à 0 : le président sans sortie à valider', async () => {
    asUser('M. Garnier');
    renderAt(['/operations/sorties']);
    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
    await screen.findByRole('list', { name: 'Sorties' });
    await waitFor(() => {
      expect(store.tasks().total).toBe(0);
      expect(within(nav).getByRole('link', { name: 'Opérations' })).toBeTruthy();
    });
    expect(document.querySelector('.nav__nombre, .onglet__nombre')).toBeNull();
  });
});
