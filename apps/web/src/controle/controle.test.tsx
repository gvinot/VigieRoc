// @vitest-environment jsdom
/**
 * P7 · Contrôler un équipement, sur l'API simulée : la file des contrôles à faire (OPS-11), le
 * contrôle depuis le scan, la grille, l'état et le résultat renvoyé par l'API, « Contrôle
 * enregistré » (OPS-07), et la confirmation avant de quitter, geste retour compris. La caméra
 * n'existe pas sous jsdom : les codes se saisissent.
 */
import { ROUTES } from '@app/contracts';
import { isoDate } from '@app/domain';
import { HARNESS_POINTS, type InspectionTemplateRow } from '@app/fixtures';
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

/** S1 : baudrier d'Aplemont, échéance dépassée le 14/11/2026. */
const S1 = 'BAU-00011';
/** S1 : l'échéance la plus ancienne de la file, le 04/11/2026. */
const OLDEST = 'BAU-00015';
/** S13 : casque neuf, à contrôler avant sa mise en service (RM-26). */
const NEW_HELMET = 'CAS-00232';
/** Une dégaine autorisée et ses trois composants (P7, étape 5). */
const QUICKDRAW = 'DEG-00067';

/** Q22 : toutes les listes sont fournies ; ces tests vident celle du casque pour voir le refus. */
function emptyHelmetChecklist() {
  const helmet = store.dataset.types.find((t) => t.code === 'CAS');
  const template = store.dataset.inspectionTemplates.find(
    (t) => t.id === helmet?.inspectionTemplateId,
  ) as { items: InspectionTemplateRow['items'] } | undefined;
  if (!template) throw new Error('CAS');
  template.items = [];
}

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

const gestureBack = async (router: ReturnType<typeof renderAt>) => {
  await act(async () => {
    await router.navigate(-1);
  });
};

/** Les sept points du baudrier (FFME, « Harnais »). */
const POINTS = HARNESS_POINTS;
const [, LOAD_STRAPS, SEAMS, BUCKLES] = HARNESS_POINTS;
type Choice = 'Conforme' | 'À surveiller' | 'Non conforme';

/** Répond aux points de la grille ; « Conforme » pour ceux que le cas ne change pas. */
async function answer(user: UserEvent, over: Readonly<Record<string, Choice>> = {}) {
  await screen.findByText(/Étape 1 sur 2/);
  for (const point of POINTS) {
    const group = screen.getByRole('group', { name: point });
    await user.click(within(group).getByRole('button', { name: over[point] ?? 'Conforme' }));
  }
}

/** Depuis la file, ouvre le contrôle d'un équipement. */
async function openFromQueue(user: UserEvent, code: string) {
  const router = renderAt(['/operations']);
  await user.click(await screen.findByRole('button', { name: new RegExp(code) }));
  await screen.findByText('Étape 1 sur 2 · Grille, 0 sur 7');
  return router;
}

async function toResult(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Continuer' }));
  await screen.findByText('Étape 2 sur 2 · État et résultat');
}

describe('OPS-11 : la file des contrôles à faire', () => {
  it('les plus anciennes échéances d’abord ; la barre du bas est là', async () => {
    renderAt(['/operations']);
    await screen.findByRole('heading', { name: 'Files de travail' });
    // Décision du 12/12 : la pastille de nombre fait partie du nom de l'onglet.
    const tab = await screen.findByRole('tab', { name: 'Contrôles, 18 à traiter' });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Contrôles à faire' })).toBeTruthy();
    expect(screen.getByText("Les plus anciennes échéances d'abord.")).toBeTruthy();

    // La pastille et la liste sont deux lectures : attendre la liste.
    const rows = await screen.findAllByRole('listitem');
    expect(within(rows[0] as HTMLElement).getByText(OLDEST)).toBeTruthy();
    expect(
      within(rows[0] as HTMLElement).getByText('Échéance du 04/11/2026 dépassée'),
    ).toBeTruthy();
    // S13 : le casque neuf passe son contrôle de mise en service, sur la liste FFME.
    const helmet = screen.getByText(NEW_HELMET).closest('li') as HTMLElement;
    expect(within(helmet).getByText('Contrôle de mise en service')).toBeTruthy();

    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    // Décision du 12/12 : l'entrée Opérations dit ce qui attend l'utilisateur.
    expect(
      within(nav)
        .getByRole('link', { name: /^Opérations, \d+ à traiter$/ })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByRole('button', { name: 'Scanner pour contrôler' })).toBeTruthy();
  });

  it('un rebut proposé : la ligne reste, avec « Rebut en attente », sans ouvrir le contrôle', async () => {
    // S1 reçoit une anomalie mineure, sans immobilisation, qui propose son rebut.
    const reported = store.reportAnomaly(
      {
        equipmentId: equipment(S1).id,
        accessMode: 'scan',
        problem: {
          description: 'Sangle décolorée',
          nature: 'other',
          severity: 'minor',
          immobilize: false,
        },
      },
      'signalement-s1',
    );
    store.decideAnomaly(
      reported.anomaly.id,
      {
        decision: 'propose_disposal',
        reason: 'Baudrier trop ancien.',
        physicalCondition: 'damaged',
      },
      'rebut-s1',
    );
    renderAt(['/operations']);
    const row = (await screen.findByText(S1)).closest('li') as HTMLElement;
    expect(within(row).getByText('Rebut en attente')).toBeTruthy();
    expect(within(row).getByText('Échéance du 14/11/2026 dépassée')).toBeTruthy();
    expect(within(row).queryByRole('button')).toBeNull();
    // Les autres lignes s'ouvrent toujours.
    expect(screen.getByRole('button', { name: new RegExp(OLDEST) })).toBeTruthy();
    expect(screen.getAllByText('Rebut en attente')).toHaveLength(1);
  });

  it('D-11, décision du 08/12 : sans habilitation EPI, la file des contrôles est masquée (H170)', async () => {
    asUser('B. Morel');
    const router = renderAt(['/operations']);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/operations/anomalies');
    });
    await screen.findByRole('heading', { name: 'Anomalies ouvertes' });
    expect(screen.queryByText(OLDEST)).toBeNull();
    expect(screen.queryByRole('tab', { name: /^Contrôles/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Scanner pour contrôler' })).toBeNull();
  });
});

describe('Le contrôle depuis le scan', () => {
  async function scanFor(user: UserEvent, code: string) {
    await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
    const field = screen.getByLabelText("Code de l'équipement");
    await user.clear(field);
    await user.type(field, code);
    await user.click(screen.getByRole('button', { name: 'Contrôler' }));
  }

  it('Q22 : un type sans liste de points est refusé dès le scan, avec sa raison', async () => {
    emptyHelmetChecklist();
    const user = userEvent.setup();
    renderAt(['/operations']);
    await user.click(await screen.findByRole('button', { name: 'Scanner pour contrôler' }));
    await scanFor(user, NEW_HELMET);
    // Code saisi : la raison du refus s'affiche sous le champ.
    const sheet = screen.getByRole('dialog', { name: 'Saisir le code' });
    expect(
      await within(sheet).findByText(
        /liste de points du type Casque.*attendue et l'application.*aucun critère/,
      ),
    ).toBeTruthy();
    expect(store.dataset.inspections.some((i) => i.inspectedOn === today)).toBe(false);
  });

  it('un équipement contrôlable ouvre sa grille ; le contrôle note le scan (R22)', async () => {
    const user = userEvent.setup();
    renderAt(['/operations', '/controle']);
    await scanFor(user, S1.toLowerCase());
    await answer(user);
    await toResult(user);
    await user.click(screen.getByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    const inspected = store.dataset.events.at(-1);
    expect(inspected).toMatchObject({ eventType: 'inspected', accessMode: 'scan' });
  });

  it('depuis la fiche scannée, « Contrôler » ouvre la grille', async () => {
    const user = userEvent.setup();
    renderAt([`/fiche/${S1}`], { access: 'scan' });
    await user.click(await screen.findByRole('button', { name: 'Contrôler' }));
    expect(await screen.findByText('Étape 1 sur 2 · Grille, 0 sur 7')).toBeTruthy();
  });

  it('Q22 : depuis la fiche d’un casque neuf, le contrôle est refusé avec sa raison', async () => {
    emptyHelmetChecklist();
    renderAt([`/fiche/${NEW_HELMET}`, `/equipement/${NEW_HELMET}/controle`], { access: 'scan' });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Contrôle impossible')).toBeTruthy();
    expect(
      within(alert).getByText(/grille FFME est attendue et l'application n'invente aucun critère/),
    ).toBeTruthy();
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('OPS-07 : la grille', () => {
  it('chaque point se répond ; on continue quand les sept ont une réponse', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    expect(screen.getByRole('heading', { name: 'Contrôle' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();
    expect(screen.getByText('Recommandations EPI FFME 2009.')).toBeTruthy();
    const blocked = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Répondre aux 7 points pour continuer',
    });
    expect(blocked.disabled).toBe(true);
    // Aucun point n'a de valeur par défaut.
    for (const point of POINTS) {
      const pressed = within(screen.getByRole('group', { name: point })).queryAllByRole('button', {
        pressed: true,
      });
      expect(pressed).toHaveLength(0);
    }

    const coutures = screen.getByRole('group', { name: SEAMS });
    await user.click(within(coutures).getByRole('button', { name: 'À surveiller' }));
    expect(screen.getByText('Étape 1 sur 2 · Grille, 1 sur 7')).toBeTruthy();
    expect(screen.getByLabelText(`Précision sur « ${SEAMS} » (facultatif)`)).toBeTruthy();

    await answer(user, { [SEAMS]: 'À surveiller' });
    expect(screen.getByText('Étape 1 sur 2 · Grille, 7 sur 7')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Continuer' }).disabled).toBe(
      false,
    );
  });
});

describe('Décisions du 05/12 : « Tout conforme », date du contrôle, état physique', () => {
  it('« Tout conforme » coche les points sans réponse ; chacun reste modifiable ; le journal le garde', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    const coutures = screen.getByRole('group', { name: SEAMS });
    await user.click(within(coutures).getByRole('button', { name: 'À surveiller' }));
    await user.click(screen.getByRole('button', { name: 'Tout conforme · 6 points sans réponse' }));
    expect(screen.getByText('Étape 1 sur 2 · Grille, 7 sur 7')).toBeTruthy();
    // La réponse déjà donnée n'est pas écrasée.
    expect(
      within(coutures).getByRole('button', { name: 'À surveiller' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.queryByRole('button', { name: /^Tout conforme/ })).toBeNull();
    // Un point coché d'un coup se change avant l'enregistrement : il n'est plus compté.
    const boucles = screen.getByRole('group', { name: BUCKLES });
    await user.click(within(boucles).getByRole('button', { name: 'À surveiller' }));

    await toResult(user);
    await user.click(await screen.findByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    expect(store.dataset.inspections.at(-1)?.bulkCompliant).toEqual([1, 2, 5, 6, 7]);
  });

  it('la date du contrôle : aujourd’hui, antidatée ; future, refusée par l’API', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user);
    await toResult(user);
    const date = screen.getByLabelText<HTMLInputElement>('Date du contrôle');
    expect(date.value).toBe('2026-12-02');
    expect(date.max).toBe('2026-12-02');

    fireEvent.change(date, { target: { value: '2026-12-03' } });
    expect(
      await screen.findByText('La date du contrôle ne peut pas être dans le futur.'),
    ).toBeTruthy();

    fireEvent.change(date, { target: { value: '2026-11-20' } });
    // L'échéance suivante part de la date du contrôle, d'après l'API.
    expect(await screen.findByText('20/11/2027')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    expect(store.dataset.inspections.at(-1)?.inspectedOn).toBe('2026-11-20');
  });

  it('non conforme : l’état physique proposé est celui de l’API, et suit la nature (Q69, 07/12)', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user, { [LOAD_STRAPS]: 'Non conforme' });
    await toResult(user);
    const group = screen.getByRole('group', { name: 'État physique' });
    const states = () =>
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent);
    // « Bon » reste possible tant que le contrôle n'ouvre pas un dégât constaté ; « Neuf », jamais
    // hors mise en service.
    await within(group).findByRole('button', { name: 'Bon' });
    expect(states()).toEqual(['Bon', 'Usé', 'Endommagé', "Hors d'usage"]);
    await user.click(within(group).getByRole('button', { name: 'Bon' }));
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    await waitFor(() => {
      expect(states()).toEqual(['Usé', 'Endommagé', "Hors d'usage"]);
    });
    // « Bon » n'est plus permis : l'état est à choisir de nouveau.
    expect(within(group).queryByRole('button', { pressed: true })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Événement subi' }));
    await within(group).findByRole('button', { name: 'Bon' });
  });

  it('« Ajouter une photo » sur un point non conforme : jointe au contrôle avec son point', async () => {
    installImageStubs();
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    expect(screen.queryByLabelText('Ajouter une photo')).toBeNull();
    await answer(user, { [LOAD_STRAPS]: 'Non conforme' });
    // Seul le point non conforme propose la photo.
    await user.upload(
      screen.getByLabelText('Ajouter une photo'),
      new File(['x'], 'entaille.jpg', { type: 'image/jpeg' }),
    );
    await toResult(user);
    await user.click(await screen.findByRole('button', { name: 'Endommagé' }));
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    const severity = screen.getByRole('group', { name: "Gravité de l'anomalie" });
    await user.click(within(severity).getByRole('button', { name: 'Majeure' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer et immobiliser' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    const rows = store.snapshot().photoRows;
    expect(rows.at(-1)).toMatchObject({ name: 'entaille.jpg', inspectionPointOrder: 2 });
  });
});

describe('P7, étape 5 : le contrôle d’une dégaine couvre ses trois composants', () => {
  const FINGER = "Doigt : revient seul et s'accroche bien au corps";
  const ROPE_SIDE = 'MOU-00069 · Mousqueton côté corde';

  it('les points de chaque composant, sous son code ; le résultat nomme le composant', async () => {
    const user = userEvent.setup();
    renderAt(['/operations', `/equipement/${QUICKDRAW}/controle`], { access: 'scan' });
    expect(await screen.findByText('Étape 1 sur 2 · Grille, 0 sur 11')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'MOU-00068 · Mousqueton côté point',
      ROPE_SIDE,
      'SAN-00070 · Sangle de dégaine 12 cm',
    ]);

    // Deux mousquetons, les mêmes points : chaque point porte aussi le code de son composant.
    const groups = screen.getAllByRole('group');
    expect(groups).toHaveLength(11);
    for (const group of groups) {
      await user.click(within(group).getByRole('button', { name: 'Conforme' }));
    }
    const finger = screen.getByRole('group', { name: `${ROPE_SIDE} ${FINGER}` });
    await user.click(within(finger).getByRole('button', { name: 'Non conforme' }));
    expect(
      screen.getByLabelText(`Précision sur « ${FINGER} », MOU-00069 (facultatif)`),
    ).toBeTruthy();

    await toResult(user);
    const message = (await screen.findByText('Contrôle non conforme')).closest(
      '.ep-message',
    ) as HTMLElement;
    expect(
      within(message).getByText(
        `Le point « ${FINGER} » de MOU-00069 est non conforme. À l'enregistrement, ${QUICKDRAW} et MOU-00069 passent Immobilisé et une anomalie est ouverte.`,
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Usé' }));
    await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
    await user.click(screen.getByRole('button', { name: 'Majeure' }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer et immobiliser' }));
    await screen.findByRole('heading', { name: `${QUICKDRAW} est immobilisé` });
    expect(equipment('MOU-00069').safetyStatus).toBe('immobilized');
  });
});

describe('OPS-07 : le résultat de l’API, puis « Contrôle enregistré »', () => {
  it('Q40 : « à surveiller » seulement, le contrôle est conforme', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user, { [SEAMS]: 'À surveiller' });
    await user.type(
      screen.getByLabelText(`Précision sur « ${SEAMS} » (facultatif)`),
      'Fil un peu pelucheux, à revoir.',
    );
    await toResult(user);
    expect(screen.getByText('Contrôle par A. Roux · habilitation EPI')).toBeTruthy();

    // Le résultat est celui de l'API.
    const result = await screen.findByText('Résultat');
    const list = result.closest('dl') as HTMLElement;
    expect(within(list).getByText('Conforme')).toBeTruthy();
    expect(within(list).getByText('Autorisé')).toBeTruthy();
    expect(within(list).getByText('02/12/2027')).toBeTruthy();
    expect(within(list).getByText("1 point, noté dans l'historique")).toBeTruthy();

    // L'état physique n'a pas de valeur par défaut.
    await user.click(screen.getByRole('button', { name: 'Enregistrer le contrôle' }));
    expect(screen.getByText("Choisissez l'état physique.")).toBeTruthy();
    expect(store.dataset.inspections.some((i) => i.inspectedOn === today)).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Bon' }));
    await user.type(screen.getByLabelText('Observations (facultatif)'), 'Coutures à revoir.');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le contrôle' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });

    expect(screen.getByRole('heading', { name: `${S1} est de nouveau prêtable` })).toBeTruthy();
    const verdict = screen.getByRole('region', { name: 'Verdict' });
    expect(within(verdict).getByText('Prêtable')).toBeTruthy();
    expect(within(verdict).getByText(/contrôle conforme le 02\/12\/2026/)).toBeTruthy();
    expect(
      within(verdict).getByText("Valable jusqu'au 02/12/2027, date du prochain contrôle"),
    ).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();

    const row = store.dataset.inspections.at(-1);
    expect(row).toMatchObject({
      result: 'compliant',
      physicalCondition: 'good',
      notes: 'Coutures à revoir.',
    });
    expect(row?.results[2]).toEqual({
      item: SEAMS,
      result: 'watch',
      comment: 'Fil un peu pelucheux, à revoir.',
    });
    expect(store.dataset.events.at(-1)?.accessMode).toBe('search');
  });

  it('non conforme : la gravité se choisit, l’équipement est immobilisé', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user, { [LOAD_STRAPS]: 'Non conforme' });
    await toResult(user);

    const stop = await screen.findByText('Contrôle non conforme');
    const message = stop.closest('.ep-message') as HTMLElement;
    expect(
      within(message).getByText(
        `Le point « ${LOAD_STRAPS} » est non conforme. À l'enregistrement, ${S1} passe Immobilisé et une anomalie est ouverte.`,
      ),
    ).toBeTruthy();
    const save = screen.getByRole('button', { name: 'Enregistrer et immobiliser' });
    await user.click(screen.getByRole('button', { name: 'Endommagé' }));
    await user.click(save);
    expect(screen.getByText('Choisissez la nature.')).toBeTruthy();
    expect(screen.getByText('Choisissez la gravité.')).toBeTruthy();

    // [VALIDÉ le 07/12] La nature, sans valeur par défaut, avec la gravité.
    const nature = screen.getByRole('group', { name: "Nature de l'anomalie" });
    await user.click(within(nature).getByRole('button', { name: 'Dégât constaté' }));
    // H23 : majeure ou critique, sans valeur par défaut.
    const severity = screen.getByRole('group', { name: "Gravité de l'anomalie" });
    expect(within(severity).queryByRole('button', { name: 'Mineure' })).toBeNull();
    await user.click(within(severity).getByRole('button', { name: 'Majeure' }));
    await user.type(
      screen.getByLabelText('Observations (facultatif)'),
      'Sangle de cuisse entaillée sur 1 cm.',
    );
    await user.click(save);
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });

    expect(screen.getByRole('heading', { name: `${S1} est immobilisé` })).toBeTruthy();
    expect(screen.getByText('Anomalie ouverte · Majeure')).toBeTruthy();
    expect(
      screen.getByText(
        `Contrôle non conforme : « ${LOAD_STRAPS} ». Sangle de cuisse entaillée sur 1 cm.`,
      ),
    ).toBeTruthy();
    expect(equipment(S1).safetyStatus).toBe('immobilized');
    // [VALIDÉ le 07/12, H147] La nature choisie ; pour un dégât constaté, l'état du contrôle est
    // l'état déclaré.
    expect(store.dataset.anomalies.at(-1)).toMatchObject({
      nature: 'damage',
      declaredCondition: 'damaged',
    });
  });

  it('« Contrôle suivant » ouvre le contrôle suivant de la file', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user);
    await toResult(user);
    await user.click(screen.getByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await user.click(await screen.findByRole('button', { name: 'Contrôle suivant · 17 restants' }));
    expect(await screen.findByText('Étape 1 sur 2 · Grille, 0 sur 7')).toBeTruthy();
    expect(screen.getByText(OLDEST)).toBeTruthy();
  });

  it('« Retour à la file » : le contrôle enregistré en est sorti', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await answer(user);
    await toResult(user);
    await user.click(screen.getByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await user.click(await screen.findByRole('button', { name: 'Retour à la file' }));
    await screen.findByRole('tab', { name: 'Contrôles, 17 à traiter' });
    expect(screen.queryByText(S1)).toBeNull();
  });
});

describe('Quitter une saisie (validé le 02/12), geste retour compris', () => {
  it('Retour demande confirmation dès qu’une réponse serait perdue', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    const group = screen.getByRole('group', { name: LOAD_STRAPS });
    await user.click(within(group).getByRole('button', { name: 'Conforme' }));
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    const sheet = await screen.findByRole('dialog', { name: 'Quitter le contrôle ?' });
    expect(within(sheet).getByText(`La réponse à 1 point de ${S1} sera perdue.`)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Continuer le contrôle' }));
    expect(screen.getByText('Étape 1 sur 2 · Grille, 1 sur 7')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Quitter sans enregistrer',
      }),
    );
    await screen.findByRole('heading', { name: 'Files de travail' });
  });

  it('le geste retour du téléphone demande la même confirmation', async () => {
    const user = userEvent.setup();
    const router = await openFromQueue(user, S1);
    await answer(user);
    await gestureBack(router);
    const sheet = await screen.findByRole('dialog', { name: 'Quitter le contrôle ?' });
    expect(
      within(sheet).getByText(`Les réponses à 7 points de ${S1} seront perdues.`),
    ).toBeTruthy();
  });

  it('depuis le résultat, le geste retour revient à la grille sans rien perdre', async () => {
    const user = userEvent.setup();
    const router = await openFromQueue(user, S1);
    await answer(user, { [BUCKLES]: 'À surveiller' });
    await toResult(user);
    await gestureBack(router);
    expect(await screen.findByText('Étape 1 sur 2 · Grille, 7 sur 7')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    const pontet = screen.getByRole('group', { name: BUCKLES });
    expect(
      within(pontet).getByRole('button', { name: 'À surveiller', pressed: true }),
    ).toBeTruthy();
  });

  it('sans réponse, Retour quitte sans demander', async () => {
    const user = userEvent.setup();
    await openFromQueue(user, S1);
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await screen.findByRole('heading', { name: 'Files de travail' });
  });

  it('une fois le contrôle enregistré, le geste retour quitte sans demander', async () => {
    const user = userEvent.setup();
    const router = await openFromQueue(user, S1);
    await answer(user);
    await toResult(user);
    await user.click(screen.getByRole('button', { name: 'Bon' }));
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    await gestureBack(router);
    await screen.findByRole('heading', { name: 'Files de travail' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('P7, étape 3 : les photos du contrôle ([HYPOTHÈSE H57])', () => {
  beforeAll(() => {
    // jsdom ne lit pas les images : un faux lecteur, qui suit ce que fait le navigateur.
    installImageStubs();
  });
  afterEach(() => {
    server.events.removeAllListeners();
  });

  it.each([
    // cas, réponses, photos, bouton
    ['conforme, une photo', {}, ['sangles.jpg'], 'Enregistrer le contrôle'],
    [
      'non conforme, deux photos',
      { [LOAD_STRAPS]: 'Non conforme' },
      ['entaille.jpg', 'cuisse.jpg'],
      'Enregistrer et immobiliser',
    ],
  ] as const)('%s : jointes au contrôle', async (_label, over, names, save) => {
    const sent: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith(ROUTES.inspections)) {
        void request
          .clone()
          .json()
          .then((body: unknown) => sent.push(body));
      }
    });
    const user = userEvent.setup();
    const router = await openFromQueue(user, S1);
    await answer(user, over);
    await toResult(user);
    const condition = save === 'Enregistrer et immobiliser' ? 'Endommagé' : 'Bon';
    await user.click(await screen.findByRole('button', { name: condition }));
    if (save === 'Enregistrer et immobiliser') {
      await user.click(screen.getByRole('button', { name: 'Dégât constaté' }));
      const severity = screen.getByRole('group', { name: "Gravité de l'anomalie" });
      await user.click(within(severity).getByRole('button', { name: 'Majeure' }));
    }

    // Maquettes ControleResultat et ControleNonConforme : « Ajouter une photo · 2 photos ».
    for (const [i, name] of names.entries()) {
      const label = i === 0 ? 'Ajouter une photo' : `Ajouter une photo · ${String(i)} photo`;
      await user.upload(
        screen.getByLabelText(label),
        new File(['x'], name, { type: 'image/jpeg' }),
      );
    }
    const plural = names.length > 1 ? 's' : '';
    expect(
      screen.getByLabelText(`Ajouter une photo · ${String(names.length)} photo${plural}`),
    ).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: save }));
    await screen.findByRole('heading', { name: 'Contrôle enregistré' });
    expect(sent).toEqual([
      expect.objectContaining({
        photos: names.map(() => ({ storageKey: expect.stringMatching(/^photos\//) as unknown })),
      }),
    ]);

    // P8, étape 1 : l'anomalie ouverte par le contrôle montre ses photos.
    const anomaly = store.dataset.anomalies.find(
      (a) => a.equipmentId === equipment(S1).id && a.status === 'open',
    );
    expect(anomaly !== undefined).toBe(save === 'Enregistrer et immobiliser');
    if (!anomaly) return;
    await act(async () => {
      await router.navigate(`/anomalies/${anomaly.id}`);
    });
    const list = await screen.findByRole('list', { name: 'Photos du signalement' });
    expect(
      within(list)
        .getAllByRole('img')
        .map((img) => img.getAttribute('alt')),
    ).toEqual(names.map((name, i) => `Photo ${String(i + 1)}, ${name}`));
  });
});
