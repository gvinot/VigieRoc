// @vitest-environment jsdom
/**
 * OPS-08 · Signaler une anomalie depuis la fiche, sur l'API simulée : le formulaire du retour
 * (maquette RetourProbleme), le nouveau verdict renvoyé par l'API, les refus ([HYPOTHÈSE H55]), le
 * lecteur ([VALIDÉ H56, 04/12]), les photos et la confirmation avant de quitter.
 */
import { isoDate } from '@app/domain';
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
import { installImageStubs } from '../test/images';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
  Element.prototype.scrollIntoView = () => undefined;
  installImageStubs();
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

/** V2 : un baudrier autorisé et disponible. */
const V2 = 'BAU-00001';
/** Le baudrier à l'étiquette presque illisible : une anomalie mineure déjà ouverte. */
const MINOR = 'BAU-00019';
/** Une raquette en maintenance. */
const IN_MAINTENANCE = 'RAQ-00214';
/** S12 : le casque fêlé, rebut proposé. */
const S12 = 'CAS-00024';

function equipment(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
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

/** Depuis la fiche ouverte par glissement, « Signaler une anomalie ». */
async function openReport(user: UserEvent, code: string) {
  const router = renderAt([`/fiche/${code}`]);
  await user.click(await screen.findByRole('button', { name: 'Signaler une anomalie' }));
  await screen.findByRole('heading', { name: 'Signaler une anomalie' });
  return router;
}

describe('OPS-08 depuis la fiche : le formulaire du retour, le verdict de l’API', () => {
  it.each([
    {
      name: 'majeure, avec une photo : immobilisé',
      nature: 'Dégât constaté',
      who: 'A. Roux',
      code: V2,
      severity: 'Majeure',
      minorImmobilize: false,
      photos: ['coque-4000x3000.jpg'],
      status: 'immobilized',
    },
    {
      name: 'mineure, sans immobiliser : reste autorisé',
      nature: 'Autre',
      who: 'A. Roux',
      code: V2,
      severity: 'Mineure',
      minorImmobilize: false,
      photos: [],
      status: 'authorized',
    },
    {
      name: 'mineure, immobilisée au choix',
      nature: 'Autre',
      who: 'A. Roux',
      code: V2,
      severity: 'Mineure',
      minorImmobilize: true,
      photos: [],
      status: 'immobilized',
    },
    {
      name: 'un lecteur signale et immobilise (H56)',
      nature: 'Événement subi',
      who: 'J. Durand',
      code: V2,
      severity: 'Critique',
      minorImmobilize: false,
      photos: [],
      status: 'immobilized',
    },
    {
      name: 'une anomalie déjà ouverte : une autre s’ajoute (H55)',
      nature: 'Dégât constaté',
      who: 'A. Roux',
      code: MINOR,
      severity: 'Majeure',
      minorImmobilize: false,
      photos: [],
      status: 'immobilized',
    },
  ] as const)('$name', async ({ who, code, nature, severity, minorImmobilize, photos, status }) => {
    asUser(who);
    const before = store.dataset.anomalies.length;
    const user = userEvent.setup();
    const router = await openReport(user, code);

    // Rien n'est choisi d'avance : la gravité est un point de sécurité.
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(screen.getByText('Décrivez ce qui ne va pas.')).toBeTruthy();
    expect(screen.getByText('Choisissez la nature.')).toBeTruthy();
    expect(screen.getByText('Choisissez la gravité.')).toBeTruthy();

    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Sangle entaillée');
    await user.click(screen.getByRole('button', { name: nature }));
    await user.click(screen.getByRole('button', { name: severity }));
    // [PROPOSITION du 07/12] Un dégât constaté demande l'état physique constaté.
    if (nature === 'Dégât constaté') {
      await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
      expect(screen.getByText("Choisissez l'état physique constaté.")).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Endommagé' }));
    }
    if (minorImmobilize) {
      await user.click(screen.getByRole('switch', { name: 'Immobiliser maintenant' }));
    }
    for (const name of photos) {
      await user.upload(
        screen.getByLabelText('Ajouter une photo'),
        new File(['x'], name, { type: 'image/jpeg' }),
      );
    }
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le signalement' }));

    expect(
      await screen.findByRole('heading', { name: `Anomalie signalée sur ${code}` }),
    ).toBeTruthy();
    expect(screen.getByText(`Sangle entaillée · ${severity}`)).toBeTruthy();
    const shown = screen.queryByRole('list', { name: 'Photos du signalement' });
    expect(shown ? within(shown).getAllByRole('img').length : 0).toBe(photos.length);
    expect(equipment(code).safetyStatus).toBe(status);
    expect(store.dataset.anomalies.length).toBe(before + 1);
    // R22 : la fiche a été ouverte par glissement ; l'événement nomme la personne qui signale.
    const event = store.dataset.events.find(
      (e) => e.anomalyId === store.dataset.anomalies.at(-1)?.id,
    );
    expect(event).toMatchObject({ eventType: 'anomaly_reported', accessMode: 'swipe' });
    expect(store.dataset.users.find((u) => u.id === event?.actorUserId)?.displayName).toBe(who);

    await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe(`/fiche/${code}`);
  });
});

describe('Les refus ([HYPOTHÈSE H55])', () => {
  it.each([['en maintenance', IN_MAINTENANCE]])(
    '%s : pas d’action sur la fiche ; l’adresse le dit',
    async (_label, code) => {
      renderAt([`/fiche/${code}`]);
      // La fiche est chargée : le nom du modèle est là.
      await screen.findByRole('heading', { level: 2 });
      expect(screen.queryByRole('button', { name: 'Signaler une anomalie' })).toBeNull();
      cleanup();
      renderAt([`/equipement/${code}/signalement`]);
      expect(await screen.findByText('Signalement impossible')).toBeTruthy();
      expect(
        screen.getByText(
          `Votre profil ou l'état de ${code} ne permet pas de signaler une anomalie.`,
        ),
      ).toBeTruthy();
    },
  );

  it('rebut proposé (S12) : accepté, refuser cacherait un défaut', async () => {
    const user = userEvent.setup();
    await openReport(user, S12);
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Jugulaire déchirée');
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    await user.click(screen.getByRole('button', { name: 'Majeure' }));
    await user.click(screen.getByRole('button', { name: 'Endommagé' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(
      await screen.findByRole('heading', { name: `Anomalie signalée sur ${S12}` }),
    ).toBeTruthy();
  });

  it('l’API refuse : la raison s’affiche, rien n’est écrit', async () => {
    const user = userEvent.setup();
    await openReport(user, V2);
    // Entre l'ouverture et l'envoi, l'équipement part en maintenance.
    equipment(V2).availability = 'in_maintenance';
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Sangle entaillée');
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    await user.click(screen.getByRole('button', { name: 'Majeure' }));
    await user.click(screen.getByRole('button', { name: 'Endommagé' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/BAU-00001 est en maintenance/)).toBeTruthy();
    expect(equipment(V2).safetyStatus).toBe('authorized');
  });
});

describe('Immobiliser une anomalie mineure : l’action « Immobiliser » ([VALIDÉ H56, 04/12])', () => {
  it.each([
    // qui, gravité choisie, interrupteur proposé, coché, imposé
    ['A. Roux', 'Mineure', true, false, false],
    ['A. Roux', 'Majeure', true, true, true],
    // Le lecteur n'a pas safety.restrict : pas de choix pour une mineure.
    ['J. Durand', 'Mineure', false, false, false],
    // Q39 impose l'immobilisation : c'est une règle, le lecteur la voit et ne la change pas.
    ['J. Durand', 'Majeure', true, true, true],
    ['J. Durand', 'Critique', true, true, true],
  ] as const)('%s, %s : interrupteur %s', async (who, severity, shown, checked, imposed) => {
    asUser(who);
    const user = userEvent.setup();
    await openReport(user, V2);
    await user.click(screen.getByRole('button', { name: severity }));
    const toggle = screen.queryByRole('switch', { name: 'Immobiliser maintenant' });
    expect(toggle !== null).toBe(shown);
    if (!toggle) return;
    expect(toggle.getAttribute('aria-checked')).toBe(String(checked));
    expect(toggle.getAttribute('aria-disabled') === 'true').toBe(imposed);
  });

  it('un lecteur, avant de choisir la gravité : l’aide ne parle pas du choix', async () => {
    asUser('J. Durand');
    const user = userEvent.setup();
    await openReport(user, V2);
    expect(screen.getByText('Imposé pour une gravité majeure ou critique.')).toBeTruthy();
    expect(screen.queryByText(/au choix pour une mineure/)).toBeNull();
  });
});

describe('Quitter une saisie (validé le 02/12)', () => {
  it('une description saisie demande confirmation ; sans rien, Retour quitte', async () => {
    const user = userEvent.setup();
    const router = await openReport(user, V2);
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Sangle');
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(await screen.findByText('Quitter la saisie ?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Continuer la saisie' }));
    await user.clear(screen.getByLabelText('Ce qui ne va pas'));
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Retour' }));
    });
    expect(screen.queryByText('Quitter la saisie ?')).toBeNull();
    expect(router.state.location.pathname).toBe(`/fiche/${V2}`);
  });
});

describe('[PROPOSITION du 07/12] la nature d’une anomalie, et l’état physique constaté', () => {
  it.each([
    // nature, états proposés (aucun : l'état ne change pas)
    ['Dégât constaté', ['Usé', 'Endommagé', "Hors d'usage"]],
    ['Événement subi', []],
    ['Autre', []],
  ] as const)('%s : %j', async (nature, choices) => {
    const user = userEvent.setup();
    await openReport(user, V2);
    // Le champ vient avec la nature, pas avec la gravité.
    expect(screen.queryByRole('group', { name: /État physique/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Majeure' }));
    expect(screen.queryByRole('group', { name: /État physique/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: nature }));
    const group = screen.queryByRole('group', { name: 'État physique constaté' });
    expect(
      group
        ? within(group)
            .getAllByRole('button')
            .map((b) => b.textContent)
        : [],
    ).toEqual(choices);
  });

  it('dégât constaté : l’état est demandé, devient celui de l’équipement, et le journal le note', async () => {
    const user = userEvent.setup();
    await openReport(user, V2);
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Sangle entaillée');
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    // La gravité décide seule de l'immobilisation (Q39) : une mineure reste au choix.
    await user.click(screen.getByRole('button', { name: 'Mineure' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(screen.getByText("Choisissez l'état physique constaté.")).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "Hors d'usage" }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(
      await screen.findByRole('heading', { name: `Anomalie signalée sur ${V2}` }),
    ).toBeTruthy();
    expect(equipment(V2).physicalCondition).toBe('unusable');
    expect(equipment(V2).safetyStatus).toBe('authorized');
    const anomaly = store.dataset.anomalies.at(-1);
    expect(anomaly).toMatchObject({ nature: 'damage', declaredCondition: 'unusable' });
    const event = store.dataset.events.find((e) => e.anomalyId === anomaly?.id);
    expect(event?.payload).toMatchObject({
      nature: 'damage',
      physicalCondition: { from: 'good', to: 'unusable' },
    });
  });

  it('un état choisi pour un dégât ne part pas avec un événement subi : l’état ne change pas', async () => {
    const user = userEvent.setup();
    const before = equipment(V2).physicalCondition;
    await openReport(user, V2);
    await user.type(screen.getByLabelText('Ce qui ne va pas'), 'Chute de 10 m sur la dalle');
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    await user.click(screen.getByRole('button', { name: 'Endommagé' }));
    await user.click(screen.getByRole('button', { name: 'Événement subi' }));
    await user.click(screen.getByRole('button', { name: 'Critique' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer le signalement' }));
    expect(
      await screen.findByRole('heading', { name: `Anomalie signalée sur ${V2}` }),
    ).toBeTruthy();
    // Critique : immobilisé (Q39), quelle que soit la nature.
    expect(equipment(V2).safetyStatus).toBe('immobilized');
    expect(equipment(V2).physicalCondition).toBe(before);
    const anomaly = store.dataset.anomalies.at(-1);
    expect(anomaly?.nature).toBe('event');
    expect(anomaly?.declaredCondition).toBeUndefined();
  });
});
