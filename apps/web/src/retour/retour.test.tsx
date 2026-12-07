// @vitest-environment jsdom
/**
 * P6 · Enregistrer un retour, sur l'API simulée : scan en rafale (OPS-01), récapitulatif « ce qui
 * revient, ce qui manque » (OPS-04), problème signalé (OPS-08), alerte de participation, email des
 * manquants, « Retour enregistré », et confirmation avant de quitter, geste retour compris. La
 * caméra n'existe pas sous jsdom : les codes se saisissent.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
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

/** Les codes encore empruntés d'un emprunteur, dans l'ordre de son emprunt. */
function openCodes(name: string): string[] {
  const d = store.dataset;
  const borrower = d.borrowers.find((b) => `${b.firstName} ${b.lastName}` === name);
  const loan = d.loans.find((l) => l.status === 'open' && l.borrowerId === borrower?.id);
  return (loan?.lines ?? [])
    .filter((l) => l.returnedOn === undefined)
    .map((l) => d.equipment.find((e) => e.id === l.equipmentId)?.internalCode ?? '');
}
/** Prêt perso de Léa Bernard (29/11/2026) : un baudrier et un casque, adresse connue. */
const lea = () => openCodes('Léa Bernard');
/** Sortie couenne (28/11/2026), responsable Paul Lemoine : 12 dégaines et 2 cordes. */
const couenne = () => openCodes('Paul Lemoine');
/** V2 : prêtable, pas emprunté. */
const V2 = 'BAU-00001';

function renderAt(entries: readonly string[], state?: unknown) {
  const router = createMemoryRouter(appRoutes, {
    initialEntries: entries.map((pathname) => ({ pathname, state })),
    initialIndex: entries.length - 1,
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Depuis le scanner, le mode « En rafale » ouvre le retour. */
async function startReturn(user: UserEvent) {
  const router = renderAt(['/scanner']);
  await user.click(await screen.findByRole('button', { name: 'En rafale' }));
  await screen.findByRole('button', { name: 'En rafale', pressed: true });
  return router;
}

async function scanCode(user: UserEvent, code: string) {
  await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
  const field = screen.getByLabelText("Code de l'équipement");
  // Après un refus, la saisie reste ouverte avec le code refusé, à corriger.
  await user.clear(field);
  await user.type(field, code);
  await user.click(screen.getByRole('button', { name: 'Ajouter au retour' }));
}

async function scanAll(user: UserEvent, codes: readonly string[]) {
  for (const [i, code] of codes.entries()) {
    await scanCode(user, code);
    await screen.findByText(`${String(i + 1)} scanné${i > 0 ? 's' : ''}`);
  }
}

/**
 * Le geste retour du téléphone. On l'appelle une fois l'écran dans l'état voulu (un scan affiché,
 * une feuille ouverte), jamais après un délai : la garde suit ce qui est affiché.
 */
const gestureBack = async (router: ReturnType<typeof renderAt>) => {
  await act(async () => {
    await router.navigate(-1);
  });
};

const openRecap = async (user: UserEvent, n: number) => {
  await user.click(screen.getByRole('button', { name: `Voir le retour (${String(n)})` }));
  await screen.findByText(`${String(n)} équipement${n > 1 ? 's' : ''} scanné${n > 1 ? 's' : ''}`);
};

const validate = async (user: UserEvent, n: number) => {
  await user.click(
    screen.getByRole('button', {
      name: `Valider le retour de ${String(n)} équipement${n > 1 ? 's' : ''}`,
    }),
  );
  await screen.findByRole('heading', { name: 'Retour enregistré' });
};

describe('OPS-01 : scan en rafale pour un retour', () => {
  it('chaque scan répond aussitôt avec son emprunt ; la barre du bas est masquée', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    expect(
      within(screen.getByRole('group', { name: 'Mode de scan' }))
        .getByRole('button', { name: 'En rafale' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();

    const [dégaine] = couenne();
    await scanCode(user, dégaine ?? '');
    const accepted = (await screen.findByText('Dégaine · sortie du 28/11/2026')).closest(
      '.ep-retour-scan',
    ) as HTMLElement;
    expect(within(accepted).getByText(dégaine ?? '')).toBeTruthy();
    expect(screen.getByText('1 scanné')).toBeTruthy();

    await scanCode(user, lea()[0] ?? '');
    expect(await screen.findByText(/· emprunt de Léa Bernard$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Voir le retour (2)' })).toBeTruthy();
  });

  it.each([
    [V2, `${V2} refusé`, "Il n'est pas en cours d'emprunt"],
    // RM-29 : un composant suit son ensemble.
    ['MOU-00152', 'MOU-00152 refusé', 'scannez DEG-00151'],
  ])('%s est refusé avec sa raison, sans être ajouté', async (code, title, reason) => {
    const user = userEvent.setup();
    await startReturn(user);
    await scanCode(user, code);
    const refusal = await screen.findByRole('alert');
    expect(within(refusal).getByText(title)).toBeTruthy();
    expect(within(refusal).getByText(new RegExp(reason))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Voir le retour/ })).toBeNull();
  });

  it('un code déjà scanné n’est pas ajouté deux fois', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const code = lea()[0] ?? '';
    await scanAll(user, [code]);
    await scanCode(user, code.toLowerCase());
    const refusal = await screen.findByRole('alert');
    expect(within(refusal).getByText(`${code} est déjà dans le retour.`)).toBeTruthy();
    expect(screen.getByText('1 scanné')).toBeTruthy();
  });

  it('depuis une fiche scannée, son équipement est déjà dans le retour (RM-21)', async () => {
    const code = lea()[0] ?? '';
    renderAt([`/fiche/${code}`, `/equipement/${code}/retour`], { access: 'scan' });
    expect(await screen.findByText('1 scanné')).toBeTruthy();
    expect(await screen.findByText(/· emprunt de Léa Bernard$/)).toBeTruthy();
  });

  it('depuis une fiche ouverte par glissement, on scanne d’abord (RM-21)', async () => {
    const code = lea()[0] ?? '';
    renderAt([`/fiche/${code}`, `/equipement/${code}/retour`], { access: 'swipe' });
    await screen.findByRole('button', { name: 'En rafale', pressed: true });
    expect(screen.queryByText('1 scanné')).toBeNull();
  });
});

describe('H16 : un code égaré ne bloque pas le retour', () => {
  it('au milieu de la rafale, un code pas emprunté est signalé et n’entre pas dans le retour', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [baudrier, casque] = lea();
    await scanAll(user, [baudrier ?? '']);
    await scanCode(user, V2);
    const refusal = await screen.findByRole('alert');
    expect(within(refusal).getByText(`${V2} refusé`)).toBeTruthy();
    expect(screen.getByText('1 scanné')).toBeTruthy();

    await scanCode(user, casque ?? '');
    await screen.findByText('2 scannés');
    expect(screen.queryByRole('alert')).toBeNull();
    await openRecap(user, 2);
    expect(screen.queryByText(V2)).toBeNull();
    await validate(user, 2);
    expect(screen.getByText('2 équipements de nouveau disponibles')).toBeTruthy();
  });

  it('rendu entre-temps par un autre bénévole, un code est retiré et le retour se valide', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [baudrier, casque] = lea();
    await scanAll(user, [baudrier ?? '', casque ?? '']);
    await openRecap(user, 2);
    store.recordReturn({ lines: [{ code: casque ?? '' }] }, 'autre-benevole');

    await user.click(screen.getByRole('button', { name: 'Valider le retour de 2 équipements' }));
    const notice = await screen.findByRole('alert');
    expect(within(notice).getByText('Retour non enregistré')).toBeTruthy();
    expect(
      within(notice).getByText(new RegExp(`^${casque ?? ''} n'est plus emprunté`)),
    ).toBeTruthy();
    await screen.findByText('1 équipement scanné');
    await validate(user, 1);
    expect(screen.getByText('1 équipement de nouveau disponible')).toBeTruthy();
  });
});

describe('OPS-04 : ce qui revient, ce qui manque', () => {
  it('les scans mélangés sont rattachés à leurs emprunts ; les dégaines se regroupent', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [d1, d2] = couenne();
    const [baudrier, casque] = lea();
    await scanAll(user, [d1 ?? '', casque ?? '', d2 ?? '', baudrier ?? '']);
    await openRecap(user, 4);

    const sortie = await screen.findByRole('list', {
      name: 'Sortie officielle du 28/11/2026 · responsable Paul Lemoine',
    });
    const groupe = within(sortie).getByRole('button', { name: /Dégaine/ });
    expect(within(groupe).getByText('Rendu : 2 sur 12 · sans remarque')).toBeTruthy();
    expect(groupe.getAttribute('aria-expanded')).toBe('false');
    // Les 10 dégaines et les 2 cordes non scannées restent empruntées.
    expect(within(sortie).getAllByText('Manquant')).toHaveLength(12);
    await user.click(groupe);
    expect(within(sortie).getByRole('list', { name: 'Dégaine' })).toBeTruthy();
    expect(within(sortie).getByText(d2 ?? '')).toBeTruthy();

    const perso = screen.getByRole('list', {
      name: 'Emprunt de Léa Bernard · sortie perso du 29/11/2026',
    });
    expect(within(perso).getAllByText('Sans remarque')).toHaveLength(2);
    expect(within(perso).queryByText('Manquant')).toBeNull();
    expect(screen.getByText(/« sans remarque » par défaut/)).toBeTruthy();
  });

  it('un geste suffit pour signaler un problème ; la gravité se choisit (Q39)', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [baudrier, casque] = lea();
    await scanAll(user, [baudrier ?? '', casque ?? '']);
    await openRecap(user, 2);

    await user.click(
      screen.getByRole('button', { name: `Signaler un problème sur ${casque ?? ''}` }),
    );
    const sheet = await screen.findByRole('dialog', { name: `Problème sur ${casque ?? ''}` });
    const toggle = within(sheet).getByRole('switch', { name: 'Immobiliser maintenant' });

    // Pas de gravité par défaut : un point de sécurité se choisit.
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(within(sheet).getByText('Décrivez ce qui ne va pas.')).toBeTruthy();
    expect(within(sheet).getByText('Choisissez la nature.')).toBeTruthy();
    expect(within(sheet).getByText('Choisissez la gravité.')).toBeTruthy();

    await user.type(within(sheet).getByLabelText('Ce qui ne va pas'), 'Fêlure sur la coque');
    await user.click(within(sheet).getByRole('button', { name: 'Dégât constaté' }));
    await user.click(within(sheet).getByRole('button', { name: 'Mineure' }));
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await user.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    await user.click(toggle);

    // Majeure : l'immobilisation est imposée.
    await user.click(within(sheet).getByRole('button', { name: 'Majeure' }));
    expect(
      within(sheet).getByText("Majeure : doute sur la sécurité, l'équipement est mis en retrait."),
    ).toBeTruthy();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    await user.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(within(sheet).getByText('Imposé pour une gravité majeure ou critique.')).toBeTruthy();
    // [PROPOSITION du 07/12] Un dégât constaté : l'état physique constaté, sans « Bon » ni « Neuf ».
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(within(sheet).getByText("Choisissez l'état physique constaté.")).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Bon' })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Endommagé' }));
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer le signalement' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const ligne = screen.getByText(casque ?? '').closest('li') as HTMLElement;
    expect(within(ligne).getByText('Majeure')).toBeTruthy();
    expect(within(ligne).getByText(/Fêlure sur la coque · immobilisé/)).toBeTruthy();

    await validate(user, 2);
    expect(screen.getByText('1 équipement de nouveau disponible')).toBeTruthy();
    expect(screen.getByText('2 équipements scannés')).toBeTruthy();
    const stop = screen.getByRole('status', { name: '1 équipement immobilisé' });
    expect(
      within(stop).getByText(/casque.*Fêlure sur la coque\. Une anomalie est ouverte\./i),
    ).toBeTruthy();
    expect(screen.getByText(/A\. Roux/).parentElement?.textContent).toContain(
      'retour enregistré le 02/12/2026',
    );
    // Rendu en entier : pas d'email.
    expect(screen.queryByRole('region', { name: /^Email à/ })).toBeNull();
    const eq = store.dataset.equipment.find((e) => e.internalCode === casque);
    expect(eq).toMatchObject({ availability: 'available', safetyStatus: 'immobilized' });
    expect(store.dataset.anomalies.at(-1)).toMatchObject({
      equipmentId: eq?.id,
      severity: 'major',
      immobilizing: true,
    });
  });

  it('un signalement se retire avant de valider', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [baudrier] = lea();
    await scanAll(user, [baudrier ?? '']);
    await openRecap(user, 1);
    await user.click(
      screen.getByRole('button', { name: `Signaler un problème sur ${baudrier ?? ''}` }),
    );
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Étiquette décollée');
    await user.click(screen.getByRole('button', { name: 'Autre' }));
    await user.click(screen.getByRole('button', { name: 'Mineure' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    await user.click(
      screen.getByRole('button', { name: `Modifier le problème sur ${baudrier ?? ''}` }),
    );
    await user.click(screen.getByRole('button', { name: 'Retirer le signalement' }));
    expect(screen.getByText('Sans remarque')).toBeTruthy();
  });
});

describe('La photo du problème signalé (maquette RetourProbleme, [HYPOTHÈSE H54])', () => {
  beforeAll(() => {
    // jsdom ne lit pas les images : un faux lecteur, qui suit ce que fait le navigateur.
    installImageStubs();
  });

  it.each([
    { photos: ['coque.jpg'], kept: 1 },
    { photos: ['coque.jpg', 'sangle.png'], kept: 2 },
    { photos: [], kept: 0 },
  ])('$photos : $kept photo(s) jointe(s) à l’anomalie', async ({ photos, kept }) => {
    const user = userEvent.setup();
    await startReturn(user);
    const [, casque = ''] = lea();
    await scanAll(user, [casque]);
    await openRecap(user, 1);
    await user.click(screen.getByRole('button', { name: `Signaler un problème sur ${casque}` }));
    let sheet = await screen.findByRole('dialog', { name: `Problème sur ${casque}` });
    await user.type(within(sheet).getByLabelText('Ce qui ne va pas'), 'Fêlure sur la coque');
    await user.click(within(sheet).getByRole('button', { name: 'Dégât constaté' }));
    await user.click(within(sheet).getByRole('button', { name: 'Majeure' }));
    await user.click(within(sheet).getByRole('button', { name: 'Endommagé' }));
    for (const name of photos) {
      const type = name.endsWith('.png') ? 'image/png' : 'image/jpeg';
      await user.upload(
        within(sheet).getByLabelText('Ajouter une photo'),
        new File(['x'], name, { type }),
      );
    }
    // Pendant l'envoi, le bouton dit « Envoi de la photo… » : on attend qu'il redevienne lui-même.
    const save = await within(sheet).findByRole('button', { name: 'Enregistrer le signalement' });
    expect(save).toHaveProperty('disabled', false);
    await user.click(save);

    // Rouvert, le signalement garde ses photos.
    await user.click(screen.getByRole('button', { name: `Modifier le problème sur ${casque}` }));
    sheet = await screen.findByRole('dialog', { name: `Problème sur ${casque}` });
    expect(within(sheet).queryAllByRole('button', { name: /^Retirer la photo/ })).toHaveLength(
      kept,
    );
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer le signalement' }));

    await validate(user, 1);
    const anomaly = store.dataset.anomalies.at(-1);
    expect(anomaly?.description).toBe('Fêlure sur la coque');
    // Réduites en JPEG avant l'envoi (H58).
    expect(store.anomalyDetail(anomaly?.id ?? '').photos.map((p) => p.name)).toEqual(
      photos.map((name) => name.replace(/\.\w+$/, '.jpg')),
    );
  });
});

describe('Retour enregistré : manquants, email, participation', () => {
  it('un manquant reste emprunté ; l’emprunteur reçoit la liste par email', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    const [baudrier, casque] = lea();
    await scanAll(user, [baudrier ?? '']);
    await openRecap(user, 1);
    await validate(user, 1);

    expect(screen.getByText('1 équipement de nouveau disponible')).toBeTruthy();
    const missing = screen.getByRole('status', { name: '1 équipement manquant' });
    expect(
      within(missing).getByText(/reste emprunté, emprunt de Léa Bernard du 29\/11\/2026\./),
    ).toBeTruthy();
    const email = screen.getByRole('region', { name: 'Email à Léa Bernard' });
    expect(within(email).getByText('lea.bernard@exemple.invalid')).toBeTruthy();
    expect(within(email).getByText(new RegExp(`${casque ?? ''} · Casque`))).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Participation toujours absente' })).toBeNull();
  });

  it('une participation toujours absente est rappelée (RM-18)', async () => {
    store.recordPersonalLoan(
      {
        kind: 'personal',
        borrower: {
          mode: 'existing',
          id: store.dataset.borrowers.find((b) => b.lastName === 'Robin')?.id ?? '',
        },
        lines: [
          {
            equipmentId: store.dataset.equipment.find((e) => e.internalCode === V2)?.id ?? '',
            accessMode: 'scan',
          },
        ],
        dueOn: today,
      },
      '01938aaa-0000-7000-8000-0000000000f0',
    );
    const user = userEvent.setup();
    await startReturn(user);
    await scanAll(user, [V2]);
    await openRecap(user, 1);
    await validate(user, 1);

    const alert = screen.getByRole('status', { name: 'Participation toujours absente' });
    expect(
      within(alert).getByText("Inès Robin n'a pas de participation pour l'exercice 2026-2027."),
    ).toBeTruthy();
    // Rien ne manque, et Inès n'a pas d'adresse : pas d'email.
    expect(screen.queryByRole('region', { name: /^Email à/ })).toBeNull();
  });
});

describe('Quitter une saisie (validé le 02/12), geste retour compris', () => {
  it('Retour demande confirmation dès qu’un scan serait perdu', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await scanAll(user, [lea()[0] ?? '']);

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    const sheet = await screen.findByRole('dialog', { name: 'Quitter le retour ?' });
    expect(within(sheet).getByText(/sera perdu/)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Continuer le retour' }));
    expect(screen.getByText('1 scanné')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await user.click(await screen.findByRole('button', { name: 'Quitter sans enregistrer' }));
    await screen.findByRole('button', { name: 'Unitaire', pressed: true });
    expect(router.state.location.pathname).toBe('/scanner');
  });

  it('le geste retour du téléphone demande la même confirmation', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await scanAll(user, [lea()[0] ?? '']);

    await gestureBack(router);
    const sheet = await screen.findByRole('dialog', { name: 'Quitter le retour ?' });
    await user.click(within(sheet).getByRole('button', { name: 'Continuer le retour' }));
    // La feuille fermée et le scan toujours là : l'écran est revenu à la saisie.
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(router.state.location.pathname).toBe('/retour');
    expect(screen.getByText('1 scanné')).toBeTruthy();

    await gestureBack(router);
    await user.click(await screen.findByRole('button', { name: 'Quitter sans enregistrer' }));
    await screen.findByRole('button', { name: 'Unitaire', pressed: true });
    expect(router.state.location.pathname).toBe('/scanner');
  });

  it('depuis le récapitulatif, le geste retour revient au scan sans rien perdre', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await scanAll(user, lea());
    await openRecap(user, 2);

    await gestureBack(router);
    expect(await screen.findByText('2 scannés')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/retour');
  });

  it('le geste retour ferme d’abord la feuille du signalement', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await scanAll(user, [lea()[0] ?? '']);
    await openRecap(user, 1);
    await user.click(screen.getByRole('button', { name: /Signaler un problème sur/ }));
    await screen.findByRole('dialog', { name: /Problème sur/ });

    await gestureBack(router);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('1 équipement scanné')).toBeTruthy();
  });

  it('passer en mode unitaire demande confirmation', async () => {
    const user = userEvent.setup();
    await startReturn(user);
    await scanAll(user, [lea()[0] ?? '']);
    await user.click(screen.getByRole('button', { name: 'Unitaire' }));
    expect(await screen.findByRole('dialog', { name: 'Quitter le retour ?' })).toBeTruthy();
  });

  it('sans scan, Retour quitte sans demander', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByRole('button', { name: 'Unitaire', pressed: true });
    expect(router.state.location.pathname).toBe('/scanner');
  });

  it('une fois le retour enregistré, le geste retour quitte sans demander', async () => {
    const user = userEvent.setup();
    const router = await startReturn(user);
    await scanAll(user, lea());
    await openRecap(user, 2);
    await validate(user, 2);

    await gestureBack(router);
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByRole('button', { name: 'Unitaire', pressed: true });
  });
});
