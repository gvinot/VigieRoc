// @vitest-environment jsdom
/**
 * P5 · Prêter pour une sortie perso (OPS-03), sur l'API simulée : refus d'un équipement réservé
 * aux sorties officielles, participation manquante, adhérent créé sur place, confirmation avant de
 * quitter. La caméra n'existe pas sous jsdom : les équipements s'ajoutent par la saisie du code.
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
const now = new Date('2026-12-02T10:15:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  // L'écran prend la date du jour sur le téléphone : la même que celle de l'API simulée.
  vi.useFakeTimers({ toFake: ['Date'], now });
  // jsdom ne fait pas défiler : l'appel suffit.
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

/** V2 : Fin de vie proche, date limite le 14/12/2026 ; prêtable en perso. */
const V2 = 'BAU-00001';
/** S10 : réservé aux sorties officielles par son modèle. */
const S10 = 'BAU-00230';

function renderAt(entries: readonly string[], state: unknown = { access: 'scan' }) {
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

const startLoan = async () => {
  const router = renderAt([`/fiche/${V2}`, `/equipement/${V2}/pret`]);
  await screen.findByText('Étape 1 sur 3 · Matériel');
  await lineOf(V2);
  return router;
};

/** Le geste retour du téléphone : un retour dans l'historique. */
const gestureBack = async (router: ReturnType<typeof renderAt>) => {
  await act(async () => {
    await router.navigate(-1);
  });
};

const lineOf = async (code: string) => {
  const list = await screen.findByRole('list', { name: 'Matériel du prêt' });
  return within(list)
    .findByText(code)
    .then((el) => el.closest('li') as HTMLElement);
};

/** Un scan dans la caméra ouverte : « Saisir le code », sans caméra sous jsdom (H7). */
async function scanCode(user: UserEvent, code: string) {
  await user.click(await screen.findByRole('button', { name: /Saisir le code/ }));
  await user.type(screen.getByLabelText("Code de l'équipement"), code);
  await user.click(screen.getByRole('button', { name: 'Ajouter au prêt' }));
}

/** Depuis la liste : ouvrir la rafale, scanner, puis « Voir le prêt » (décision du 07/12). */
async function addByCode(user: UserEvent, code: string) {
  await user.click(screen.getByRole('button', { name: /Scanner un autre équipement/ }));
  await scanCode(user, code);
  await user.click(await screen.findByRole('button', { name: /^Voir le prêt/ }));
}

async function chooseBorrower(user: UserEvent, search: string, name: string) {
  await screen.findByText('Étape 2 sur 3 · Emprunteur');
  await user.type(screen.getByLabelText('Adhérent'), search);
  await user.click(await screen.findByRole('radio', { name: new RegExp(name) }));
}

const continueButton = () => screen.getByRole('button', { name: 'Continuer' });

/** RM-20, modifiée le 05/12 : un prêt perso a une date de retour. */
const setDueOn = (value = '2026-12-10') => {
  fireEvent.change(screen.getByLabelText('Date de retour'), { target: { value } });
};

describe('Étape 1 : le matériel', () => {
  it('BAU-00230 est refusé avec sa raison, puis retiré avant de continuer (S10, H11)', async () => {
    const user = userEvent.setup();
    await startLoan();
    expect(within(await lineOf(V2)).getByText('Fin de vie proche')).toBeTruthy();

    await addByCode(user, S10);
    const refused = await lineOf(S10);
    expect(within(refused).getByText(/Refusé : réservé aux sorties officielles/)).toBeTruthy();
    expect(screen.getByText(`${S10} ne sera pas prêté.`)).toBeTruthy();
    // Le verdict affiché est celui de l'API pour un prêt perso : sur la fiche, il reste Prêtable.
    expect(store.scan(S10).equipment.verdict.title).toBe('loanable');

    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');
    expect(screen.queryByText(new RegExp(S10))).toBeNull();

    // RM-20, modifiée le 05/12 : sans date de retour, rien n'est enregistré.
    const loansBefore = store.dataset.loans.length;
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(screen.getByText('Choisissez la date de retour.')).toBeTruthy();
    expect(store.dataset.loans.length).toBe(loansBefore);
    setDueOn();
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(await screen.findByText('1 équipement prêté à Léa Bernard')).toBeTruthy();
    expect(store.dataset.loans.at(-1)?.lines).toHaveLength(1);
    // Léa a une adresse : l'aperçu de l'email renvoyé par l'API.
    const email = screen.getByRole('region', { name: "Email à l'emprunteur" });
    expect(within(email).getByText('lea.bernard@exemple.invalid')).toBeTruthy();
    expect(within(email).getByText(/BAU-00001 · Baudrier/)).toBeTruthy();
  });

  it('[PROPOSITION] H112 : un baudrier d’Aplemont rendu pendant la sortie initiation du jeu fictif avertit, sans bloquer (H114)', async () => {
    const user = userEvent.setup();
    const d = store.dataset;
    const aplemont = d.sites.find((x) => x.name === 'Aplemont')?.id;
    const bau = d.types.find((t) => t.code === 'BAU')?.id;
    const harness = d.equipment.find(
      (e) =>
        e.siteId === aplemont &&
        d.models.find((m) => m.id === e.modelId)?.typeId === bau &&
        store.verdictOf(e, 'personal').loanable,
    );
    const initiation = d.outings.find((o) => o.title === 'Sortie initiation');
    const quantity = d.reservations.find((r) => r.outingId === initiation?.id)?.lines[0]?.quantity;
    if (!harness || !quantity) throw new Error('jeu fictif');
    const code = harness.internalCode;

    renderAt([`/fiche/${code}`, `/equipement/${code}/pret`]);
    await screen.findByText('Étape 1 sur 3 · Matériel');
    await lineOf(code);
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');
    // Retour le 08/12 : la veille de la sortie, rien à dire (marge du club : 0, H113).
    setDueOn('2026-12-08');
    await screen.findByLabelText('Date de retour');
    expect(screen.queryByText('Sortie réservée pendant le prêt')).toBeNull();
    // Retour le 09/12, premier jour de la sortie initiation.
    setDueOn('2026-12-09');
    const message = (await screen.findByText('Sortie réservée pendant le prêt')).closest(
      '[role="status"]',
    ) as HTMLElement;
    expect(
      within(message).getByText(
        `Sortie initiation, le 09/12/2026, réserve ${String(quantity)} baudriers à Aplemont. Prêtables après ce prêt : ${String(quantity - 1)}.`,
      ),
    ).toBeTruthy();
    expect(within(message).getByText('Le prêt reste possible.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(await screen.findByText('1 équipement prêté à Léa Bernard')).toBeTruthy();
  });

  it('le lieu de retour, facultatif : sur l’emprunt et dans l’email (OPS-03, modifiée le 05/12)', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');
    setDueOn();
    const place = screen.getByRole('group', { name: 'Lieu de retour (facultatif)' });
    const location = within(place).getByLabelText('Emplacement');
    // Pas d'emplacement sans site.
    expect(location).toHaveProperty('disabled', true);
    await user.selectOptions(await within(place).findByLabelText('Site'), 'Louis Blanc');
    expect(location).toHaveProperty('disabled', false);

    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(await screen.findByText('1 équipement prêté à Léa Bernard')).toBeTruthy();
    expect(screen.getByText('Lieu de retour')).toBeTruthy();
    expect(store.dataset.loans.at(-1)?.returnPlace?.siteId).toBeTruthy();
    const email = screen.getByRole('region', { name: "Email à l'emprunteur" });
    expect(within(email).getByText(/Lieu d'emprunt : /)).toBeTruthy();
    expect(within(email).getByText(/Lieu de retour : Louis Blanc\./)).toBeTruthy();
  });

  it('un code déjà dans la liste n’est pas ajouté deux fois', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: /Scanner un autre équipement/ }));
    await scanCode(user, 'bau 1');
    expect(await screen.findByText(`${V2} est déjà dans le prêt.`)).toBeTruthy();
  });

  it('le matériel se scanne en rafale : la caméra reste ouverte, chaque scan répond (07/12)', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: /Scanner un autre équipement/ }));

    // Accepté : le verdict de l'API pour un prêt perso, et la caméra reste ouverte.
    await scanCode(user, 'CAS-00030');
    const accepted = await screen.findByText('CAS-00030 · Prêtable');
    expect(accepted.closest('.ep-retour-scan')?.getAttribute('role')).toBe('status');
    expect(screen.getByText('2 équipements')).toBeTruthy();

    // Refusé : la raison, et il ne sera pas prêté (H11).
    await scanCode(user, S10);
    const refused = await screen.findByRole('alert');
    expect(within(refused).getByText(`${S10} refusé`)).toBeTruthy();
    expect(
      within(refused).getByText('Réservé aux sorties officielles. Il ne sera pas prêté.'),
    ).toBeTruthy();
    expect(screen.queryByText('Étape 1 sur 3 · Matériel')).toBeNull();

    // « Voir le prêt » ramène à la liste, avec les trois lignes.
    await user.click(screen.getByRole('button', { name: 'Voir le prêt (3)' }));
    await screen.findByText('Étape 1 sur 3 · Matériel');
    expect(await lineOf('CAS-00030')).toBeTruthy();
    expect(
      within(await lineOf(S10)).getByText(/Refusé : réservé aux sorties officielles/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuer avec 2 équipements' })).toBeTruthy();
  });

  it('la barre du bas reste masquée pendant la saisie', async () => {
    await startLoan();
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();
  });
});

describe('Étape 2 : participation manquante (RM-18, modifiée le 03/12)', () => {
  it.each([
    {
      name: 'Continuer : l’emprunt est enregistré sans participation, avec l’alerte',
      record: false,
    },
    {
      name: 'Enregistrer la participation : elle part avec l’emprunt, plus d’alerte',
      record: true,
    },
  ])('$name', async ({ record }) => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Robin', 'Inès Robin');

    const warning = await screen.findByRole('status', { name: 'Participation non enregistrée' });
    expect(
      within(warning).getByText(/Inès Robin n'a pas de participation pour l'exercice 2026-2027/),
    ).toBeTruthy();
    expect(within(warning).getByText(/30,00/)).toBeTruthy();

    if (record) {
      await user.click(screen.getByRole('button', { name: 'Enregistrer la participation' }));
      expect(
        await screen.findByRole('status', { name: 'Participation à enregistrer' }),
      ).toBeTruthy();
    }
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');

    // Q34 : un retour après la date limite avertit, sans bloquer.
    fireEvent.change(screen.getByLabelText('Date de retour'), {
      target: { value: '2026-12-20' },
    });
    expect(
      screen.getByText(/BAU-00001 atteint sa date limite le 14\/12\/2026, avant le retour prévu/),
    ).toBeTruthy();

    const participationsBefore = store.dataset.participations.length;
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(await screen.findByText('1 équipement prêté à Inès Robin')).toBeTruthy();
    expect(screen.getByText('Retour prévu le 20/12/2026')).toBeTruthy();

    const alert = screen.queryByRole('status', { name: 'Participation non enregistrée' });
    expect(alert === null).toBe(record);
    expect(store.dataset.participations.length).toBe(participationsBefore + (record ? 1 : 0));
    expect(store.dataset.events.at(-1)?.payload['participationMissing']).toEqual(
      record ? undefined : { fiscalYear: 2026 },
    );
    // Inès n'a pas d'adresse : pas d'aperçu d'email.
    expect(screen.queryByRole('region', { name: "Email à l'emprunteur" })).toBeNull();
  });

  it('un adhérent créé sur place, avec la mention sur l’email', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await user.click(await screen.findByRole('button', { name: /Créer un adhérent/ }));
    await user.type(screen.getByLabelText('Prénom'), 'Nina');
    await user.type(screen.getByLabelText('Nom'), 'Garnier');
    const email = screen.getByLabelText('Email (facultatif)');
    expect(email.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(/son adresse sert seulement/)).toBeTruthy();
    // Q28, validée le 03/12 : la durée de conservation est annoncée.
    expect(screen.getByText(/au plus tard 3 ans après son dernier emprunt\./)).toBeTruthy();

    await user.type(email, 'nina');
    await user.click(continueButton());
    expect(await screen.findByText(/Adresse email invalide/)).toBeTruthy();
    await user.type(email, '.garnier@exemple.invalid');
    await user.click(screen.getByRole('button', { name: 'Enregistrer la participation' }));
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');
    fireEvent.change(screen.getByLabelText('Date de retour'), {
      target: { value: '2026-12-10' },
    });
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));

    expect(await screen.findByText('1 équipement prêté à Nina Garnier')).toBeTruthy();
    const preview = screen.getByRole('region', { name: "Email à l'emprunteur" });
    expect(within(preview).getByText('nina.garnier@exemple.invalid')).toBeTruthy();
    // Validé le 03/12 : la date de retour fixée figure dans l'email.
    expect(within(preview).getByText(/Date de retour prévue : 10\/12\/2026\./)).toBeTruthy();
    expect(store.dataset.borrowers.at(-1)).toMatchObject({ lastName: 'Garnier' });
  });
});

describe('Quitter une saisie (validé le 02/12)', () => {
  it('Retour demande confirmation dès qu’un équipement est dans le prêt', async () => {
    const user = userEvent.setup();
    await startLoan();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    const sheet = await screen.findByRole('dialog', { name: "Quitter l'emprunt ?" });
    expect(within(sheet).getByText(/BAU-00001/)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: "Continuer l'emprunt" }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Étape 1 sur 3 · Matériel')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await user.click(await screen.findByRole('button', { name: 'Quitter sans prêter' }));
    expect(await screen.findByRole('heading', { name: V2 })).toBeTruthy();
    expect(store.dataset.loans.filter((l) => l.loanedOn === today)).toHaveLength(0);
  });

  it('sans équipement dans le prêt, Retour quitte sans demander', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: `Retirer ${V2} du prêt` }));
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { name: V2 })).toBeTruthy();
  });

  it('le geste retour du téléphone demande la même confirmation', async () => {
    const user = userEvent.setup();
    const router = await startLoan();

    await gestureBack(router);
    const sheet = await screen.findByRole('dialog', { name: "Quitter l'emprunt ?" });
    await user.click(within(sheet).getByRole('button', { name: "Continuer l'emprunt" }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(`/equipement/${V2}/pret`);
    expect(await lineOf(V2)).toBeTruthy();

    await gestureBack(router);
    await user.click(await screen.findByRole('button', { name: 'Quitter sans prêter' }));
    expect(await screen.findByRole('heading', { name: V2 })).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/fiche/${V2}`);
  });

  it('le geste retour revient à l’étape précédente, puis ferme la caméra, sans rien perdre', async () => {
    const user = userEvent.setup();
    const router = await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await screen.findByText('Étape 2 sur 3 · Emprunteur');

    await gestureBack(router);
    expect(await screen.findByText('Étape 1 sur 3 · Matériel')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(`/equipement/${V2}/pret`);

    await user.click(screen.getByRole('button', { name: /Scanner un autre équipement/ }));
    await screen.findByRole('button', { name: /Saisir le code/ });
    await gestureBack(router);
    expect(await lineOf(V2)).toBeTruthy();
  });

  it('une fois l’emprunt enregistré, le geste retour quitte sans demander', async () => {
    const user = userEvent.setup();
    const router = await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');
    setDueOn();
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    await screen.findByText('1 équipement prêté à Léa Bernard');

    await gestureBack(router);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { name: V2 })).toBeTruthy();
  });

  it('aux étapes suivantes, Retour revient à l’étape précédente sans rien perdre', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await screen.findByText('Étape 2 sur 3 · Emprunteur');
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await lineOf(V2)).toBeTruthy();
  });
});

describe('Étape 3 : la photo du matériel remis (section 9, [HYPOTHÈSE H54], [PROPOSITION H58])', () => {
  beforeAll(() => {
    // jsdom ne lit pas les images : un faux lecteur, qui suit ce que fait le navigateur.
    installImageStubs();
  });

  it.each([
    {
      name: 'une photo HEIC est réduite en JPEG, part au stockage et suit l’emprunt',
      file: 'materiel-4032x3024.heic',
      sent: true,
    },
    {
      name: 'une image illisible est refusée avec sa raison ; l’emprunt part sans elle',
      file: 'illisible.jpg',
      sent: false,
    },
  ])('$name', async ({ file, sent }) => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    await user.click(continueButton());
    await screen.findByText('Étape 3 sur 3 · Valider');

    await user.upload(
      screen.getByLabelText('Photographier le matériel remis'),
      new File(['image'], file, { type: 'image/heic' }),
    );
    const taken = screen.getByRole('list', { name: 'Photos prises' });
    expect(within(taken).getByRole('img', { name: 'Photo 1' })).toBeTruthy();
    if (sent) {
      await waitFor(() => {
        expect(screen.getByRole('button', { name: "Valider l'emprunt" })).toHaveProperty(
          'disabled',
          false,
        );
      });
    } else {
      const alert = await screen.findByRole('alert');
      expect(
        within(alert).getByText('Photo 1 refusée : Le téléphone ne sait pas lire cette image.'),
      ).toBeTruthy();
      expect(within(alert).getByText('Retirez-la, puis reprenez la photo.')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Retirer la photo 1' }));
      expect(screen.queryByRole('list', { name: 'Photos prises' })).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    }

    setDueOn();
    await user.click(screen.getByRole('button', { name: "Valider l'emprunt" }));
    expect(await screen.findByText('1 équipement prêté à Léa Bernard')).toBeTruthy();
    const photos = screen.queryByRole('list', { name: 'Photos du matériel remis' });
    if (sent) {
      expect(screen.getByText("1, jointe à l'emprunt")).toBeTruthy();
      const img = within(photos as HTMLElement).getByRole('img', {
        name: 'Photo 1, materiel-4032x3024.jpg',
      });
      // La vignette se lit au stockage : la photo réduite, en JPEG (H58).
      const response = await fetch(new URL(img.getAttribute('src') ?? '', location.origin));
      expect(response.headers.get('Content-Type')).toBe('image/jpeg');
      expect(await response.text()).toBe('jpeg 1600x1200');
    } else {
      expect(photos).toBeNull();
      expect(screen.queryByText('Photos')).toBeNull();
    }
  });
});

describe('Décision du 08/12 (Q76) : un mineur n’emprunte pas pour une sortie perso', () => {
  it('L. Henry, majorité non confirmée : l’étape Emprunteur l’arrête, avec la raison de l’API', async () => {
    const user = userEvent.setup();
    await startLoan();
    await user.click(screen.getByRole('button', { name: 'Continuer avec 1 équipement' }));
    await chooseBorrower(user, 'Henry', 'Louise Henry');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Prêt impossible/);
    expect(alert.textContent).toMatch(/majorité de Louise Henry n’est pas confirmée/);
    expect(continueButton().hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Enregistrer la participation' })).toBeNull();
    expect(screen.queryByText('Participation non enregistrée')).toBeNull();

    // Un autre adhérent, majeur : l'emprunt reprend.
    await user.clear(screen.getByLabelText('Adhérent'));
    await chooseBorrower(user, 'Bernard', 'Léa Bernard');
    expect(screen.queryByText('Prêt impossible')).toBeNull();
    expect(continueButton().hasAttribute('disabled')).toBe(false);
  });
});
