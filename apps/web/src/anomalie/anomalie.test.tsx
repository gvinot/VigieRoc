// @vitest-environment jsdom
/**
 * P8 · Décider après une anomalie, sur l'API simulée : la file des anomalies (OPS-11), la décision
 * (OPS-09) et ses quatre suites, la validation d'un rebut par l'administrateur, les droits, la
 * confirmation avant de quitter une saisie et l'envoi répété. Le verdict affiché vient de l'API.
 */
import { IDEMPOTENCY_KEY_HEADER, ROUTES } from '@app/contracts';
import { isoDate } from '@app/domain';
import type { InspectionRow } from '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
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
  server.events.removeAllListeners();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

/** V8 : le mousqueton MOU-00064 de la dégaine DEG-00063, immobilisé (anomalie majeure). */
const V8_SET = 'DEG-00063';
const V8_BOLT = 'MOU-00064';
/** S5 : la dégaine immobilisée par un contrôle non conforme. */
const S5_SET = 'DEG-00059';
/** Anomalie mineure, sans immobilisation : étiquette presque illisible. */
const MINOR = 'BAU-00019';
/** S12 : le casque fêlé, rebut proposé par C. Martin. */
const S12 = 'CAS-00024';
/** Les deux mousquetons libres en réserve à Aplemont. */
const FREE = 'MOU-00253';

function equipment(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
function anomalyOf(code: string) {
  const eq = equipment(code);
  const a = store.dataset.anomalies.find((x) => x.equipmentId === eq.id && x.status === 'open');
  if (!a) throw new Error(`${code} sans anomalie ouverte`);
  return a;
}
function disposalOf(code: string) {
  const d = store.dataset.disposals.find((x) => x.equipmentId === equipment(code).id);
  if (!d) throw new Error(`${code} sans rebut`);
  return d;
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

const nav = () => screen.queryByRole('navigation', { name: 'Navigation principale' });
const decisionPath = (code: string, step = '') =>
  `/anomalies/${anomalyOf(code).id}${step ? `/${step}` : ''}`;

/** Le contrôle lié à l'anomalie : « Conforme » partout, sauf le premier point si demandé. */
async function inspect(user: UserEvent, nonCompliant = false) {
  await screen.findByText(/Étape 1 sur 2/);
  const groups = screen.getAllByRole('group').filter((g) => within(g).queryByText('Conforme'));
  for (const [i, group] of groups.entries()) {
    const choice = nonCompliant && i === 0 ? 'Non conforme' : 'Conforme';
    await user.click(within(group).getByRole('button', { name: choice }));
  }
  await user.click(screen.getByRole('button', { name: 'Continuer' }));
  await screen.findByText('Étape 2 sur 2 · État et résultat');
  // Non conforme : un état parmi ceux que l'API permet (05/12 ; Q69, répondue le 07/12).
  const condition = nonCompliant ? 'Endommagé' : 'Bon';
  await user.click(await screen.findByRole('button', { name: condition }));
  // H43 : lié à l'anomalie, le contrôle n'en ouvre pas d'autre ; pas de gravité à choisir.
  expect(screen.queryByText("Gravité de l'anomalie")).toBeNull();
  await user.click(await screen.findByRole('button', { name: 'Enregistrer le contrôle' }));
}

// --- La file (OPS-11) ------------------------------------------------------------------------

describe('OPS-11 : la file des anomalies', () => {
  it('les plus graves d’abord, avec la gravité en toutes lettres et l’ensemble d’un composant', async () => {
    renderAt(['/operations/anomalies']);
    const list = await screen.findByRole('list', { name: 'Anomalies ouvertes' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent.slice(0, 9))).toEqual([S5_SET, V8_BOLT, MINOR]);
    expect(rows[1]?.textContent).toContain('Majeure');
    expect(rows[1]?.textContent).toContain('immobilisé · dans DEG-00063');
    expect(rows[2]?.textContent).toContain('Mineure');
    expect(rows[2]?.textContent).toContain('reste utilisable');
    expect(nav()).not.toBeNull();
  });

  it.each([
    // Validé le 07/12 (H144) : l'onglet Rebuts, pour l'administrateur et le responsable du
    // matériel ; les sorties ont leur file (H53). Décision du 08/12 : l'onglet Contrôles demande
    // une habilitation EPI valide ce jour (H170) ; « Réservations » devient le filtre « À
    // accepter » de l'onglet Sorties (H174).
    ['A. Roux', ['Contrôles', 'Anomalies', 'Rebuts', 'Sorties']],
    ['A. Leroy', ['Anomalies', 'Rebuts', 'Sorties']],
    ['C. Martin', ['Contrôles', 'Anomalies', 'Sorties']],
    ['B. Morel', ['Anomalies', 'Sorties']],
    ['M. Garnier', ['Anomalies', 'Sorties']],
    ['J. Durand', ['Anomalies', 'Sorties']],
  ])(
    '%s : les files en onglets %o, avec la pastille de ce qui attend son action (12/12)',
    async (name, files) => {
      asUser(name);
      renderAt(['/operations/anomalies']);
      const tabs = await screen.findByRole('tablist', { name: 'Files de travail' });
      const anomalies = await within(tabs).findByRole('tab', { name: /^Anomalies/ });
      const labels = within(tabs)
        .getAllByRole('tab')
        .map((b) => b.firstChild?.textContent);
      expect(labels).toEqual(files);
      // L'onglet ouvert, son nombre, et son panneau titré du nom complet de la file. Décision du
      // 12/12 : le nombre est ce qui attend l'action de l'utilisateur, dans le nom de l'onglet ; une
      // personne habilitée qui décide (H188), sinon rien (rien à 0).
      expect(anomalies.getAttribute('aria-selected')).toBe('true');
      const open = store.listAnomalies().items.length;
      const decides = name === 'A. Roux' || name === 'C. Martin';
      await within(tabs).findByRole('tab', {
        name: decides ? `Anomalies, ${String(open)} à traiter` : 'Anomalies',
      });
      const panel = screen.getByRole('tabpanel', { name: /^Anomalies/ });
      expect(anomalies.getAttribute('aria-controls')).toBe(panel.id);
      expect(within(panel).getByRole('heading', { name: 'Anomalies ouvertes' })).toBeTruthy();
    },
  );

  it.each([
    ['/operations', 'Contrôles', 'Contrôles à faire'],
    ['/operations/rebuts', 'Rebuts', 'Rebuts à valider'],
    ['/operations/sorties', 'Sorties', 'Sorties'],
  ])('%s : l’onglet %s, la liste « %s »', async (path, tab, title) => {
    asUser('A. Roux');
    renderAt([path]);
    const tabs = await screen.findByRole('tablist', { name: 'Files de travail' });
    // L'onglet Rebuts attend le profil (disposal.approve).
    await within(tabs).findByRole('tab', { name: /^Rebuts/ });
    const selected = within(tabs)
      .getAllByRole('tab')
      .filter((t) => t.getAttribute('aria-selected') === 'true');
    expect(selected.map((t) => t.firstChild?.textContent)).toEqual([tab]);
    const panel = screen.getByRole('tabpanel');
    expect(await within(panel).findByRole('heading', { name: title })).toBeTruthy();
  });

  it('les flèches passent d’un onglet à l’autre, et bouclent', async () => {
    asUser('A. Roux');
    const user = userEvent.setup();
    const router = renderAt(['/operations/anomalies']);
    await screen.findByRole('tab', { name: /^Rebuts/ });
    const tab = screen.getByRole('tab', { name: /^Anomalies/ });
    tab.focus();
    await user.keyboard('{ArrowRight}');
    expect(router.state.location.pathname).toBe('/operations/rebuts');
    await user.keyboard('{ArrowLeft}');
    await user.keyboard('{ArrowLeft}');
    expect(router.state.location.pathname).toBe('/operations');
    await user.keyboard('{ArrowLeft}');
    expect(router.state.location.pathname).toBe('/operations/sorties');
  });

  it.each([['A. Leroy'], ['B. Morel'], ['M. Garnier']])(
    '%s, sans habilitation EPI : Opérations s’ouvre sur les anomalies (décision du 08/12, H170)',
    async (name) => {
      asUser(name);
      const router = renderAt(['/operations']);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/operations/anomalies');
      });
      const tabs = await screen.findByRole('tablist', { name: 'Files de travail' });
      await within(tabs).findByRole('tab', { name: /^Anomalies/ });
      expect(within(tabs).queryByRole('tab', { name: /^Contrôles/ })).toBeNull();
    },
  );

  it('A. Leroy : la file des rebuts ouvre la validation', async () => {
    asUser('A. Leroy');
    const user = userEvent.setup();
    renderAt(['/operations/anomalies']);
    await user.click(await screen.findByRole('tab', { name: /^Rebuts/ }));
    await user.click(await screen.findByRole('button', { name: new RegExp(S12) }));
    expect(await screen.findByText('Le rebut est définitif')).toBeTruthy();
  });

  it('A. Roux, responsable du matériel : la file des rebuts, sans « Valider » ni « Refuser »', async () => {
    asUser('A. Roux');
    const user = userEvent.setup();
    renderAt(['/operations/anomalies']);
    await user.click(await screen.findByRole('tab', { name: /^Rebuts/ }));
    await user.click(await screen.findByRole('button', { name: new RegExp(S12) }));
    expect(await screen.findByText('Validation impossible')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Valider le rebut/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Refuser/ })).toBeNull();
  });

  it('un adhérent voit la file, sans pouvoir ouvrir une anomalie', async () => {
    asUser('J. Durand');
    renderAt(['/operations/anomalies']);
    await screen.findByText('Étiquette presque illisible');
    expect(screen.queryByRole('button', { name: /Étiquette/ })).toBeNull();
  });
});

// --- La décision (OPS-09) -------------------------------------------------------------------

describe('OPS-09 : chaque décision n’apparaît qu’avec sa permission', () => {
  it.each([
    // Audit du club du 12/12 : une anomalie mineure n'immobilise pas, rien à remettre en service.
    // [PROPOSITION du 15/12] Q80 : elle se clôt, l'équipement reste en service.
    ['A. Roux', MINOR, ['Clore, reste en service', 'Envoyer en maintenance', 'Proposer le rebut']],
    [
      'A. Roux',
      V8_BOLT,
      ['Remettre en service', 'Remplacer un composant', 'Envoyer en maintenance'],
    ],
    // H45 : sans habilitation EPI, seul le rebut se propose.
    ['B. Morel', MINOR, ['Proposer le rebut']],
    ['J. Durand', MINOR, []],
  ])('%s, %s : %o', async (name, code, labels) => {
    asUser(name);
    renderAt([decisionPath(code)]);
    await screen.findByText(anomalyOf(code).description);
    const radios = screen.queryAllByRole('radio');
    expect(
      radios.map((r) => r.closest('label')?.querySelector('.corps-fort')?.textContent),
    ).toEqual(labels);
    if (labels.length === 0) {
      expect(screen.getByText(/Votre profil ne permet pas de décider/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();
    }
    expect(nav()).toBeNull();
  });

  it('Continuer sans choix : la suite est demandée', async () => {
    const user = userEvent.setup();
    renderAt([decisionPath(MINOR)]);
    await user.click(await screen.findByRole('button', { name: 'Continuer' }));
    expect(screen.getByRole('alert').textContent).toBe('Choisissez la suite à donner.');
  });

  it('« Traiter l’anomalie » depuis la fiche ouvre la décision', async () => {
    renderAt([`/equipement/${MINOR}/anomalie`]);
    expect(await screen.findByText('Étiquette presque illisible')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: `Que faire de ${MINOR} ?` })).toBeTruthy();
  });
});

describe('P8 : une décision bloquée par un rebut en attente ([HYPOTHÈSE H55])', () => {
  /** L'anomalie mineure de BAU-00019 propose le rebut ; une autre est signalée ensuite. */
  function secondAfterDisposal(): string {
    store.decideAnomaly(
      anomalyOf(MINOR).id,
      {
        decision: 'propose_disposal',
        reason: 'Étiquette illisible, baudrier ancien.',
        physicalCondition: 'damaged',
      },
      'rebut-minor',
    );
    return store.reportAnomaly(
      {
        equipmentId: equipment(MINOR).id,
        accessMode: 'scan',
        problem: {
          description: 'Sangle entaillée',
          nature: 'damage',
          severity: 'major',
          immobilize: true,
          physicalCondition: 'damaged',
        },
      },
      'signalement-minor',
    ).anomaly.id;
  }

  it.each([
    // qui, le message mène à la validation du rebut (disposal.approve)
    ['A. Roux', false],
    ['A. Leroy', true],
  ])(
    '%s : l’anomalie le dit en haut, avec sa raison ; aucune suite proposée',
    async (name, link) => {
      const id = secondAfterDisposal();
      asUser(name);
      renderAt([`/anomalies/${id}`]);
      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText('Décision en attente du rebut')).toBeTruthy();
      expect(alert.textContent).toContain(
        `Le rebut de ${MINOR} est proposé par A. Roux le 02/12/2026 : Étiquette illisible, baudrier ancien. Un administrateur le valide ou le refuse d'abord`,
      );
      // Avant tout choix : le message précède la carte de l'anomalie.
      const card = screen.getByText('Sangle entaillée');
      expect(alert.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryAllByRole('radio')).toEqual([]);
      expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();
      expect(screen.queryByText(/Votre profil ne permet pas/)).toBeNull();
      const toDisposal = within(alert).queryByRole('link', { name: 'Valider ou refuser le rebut' });
      expect(toDisposal !== null).toBe(link);
      if (toDisposal) {
        await userEvent.setup().click(toDisposal);
        expect(await screen.findByText('Le rebut est définitif')).toBeTruthy();
      }
    },
  );

  it('la file signale l’anomalie bloquée, et elle seule', async () => {
    secondAfterDisposal();
    renderAt(['/operations/anomalies']);
    const list = await screen.findByRole('list', { name: 'Anomalies ouvertes' });
    const blocked = within(list)
      .getAllByRole('listitem')
      .filter((r) => within(r).queryByText('Rebut en attente'));
    expect(blocked.map((r) => r.textContent.slice(0, 9))).toEqual([MINOR]);
    expect(within(blocked[0] as HTMLElement).getByText('Sangle entaillée')).toBeTruthy();
  });

  it('l’API garde sa garde : une suite demandée par l’adresse est refusée', () => {
    const id = secondAfterDisposal();
    expect(() =>
      store.decideAnomaly(
        id,
        { decision: 'send_to_maintenance', reason: 'Réparation.', physicalCondition: 'damaged' },
        'k',
      ),
    ).toThrow(/est proposé : un administrateur le valide ou le refuse d'abord/);
  });

  it('rebut refusé : les suites reviennent', async () => {
    const id = secondAfterDisposal();
    asUser('A. Leroy');
    store.approveDisposal(
      disposalOf(MINOR).id,
      { decision: 'refuse', reason: 'Encore en bon état.' },
      'refus-minor',
    );
    asUser('A. Roux');
    renderAt([`/anomalies/${id}`]);
    await screen.findByRole('radiogroup', { name: `Que faire de ${MINOR} ?` });
    expect(screen.queryByText('Décision en attente du rebut')).toBeNull();
  });
});

describe('Demande du 07/12 : la fiche d’un équipement dont le rebut est en attente', () => {
  it.each([
    // qui, « Valider ou refuser le rebut » (disposal.approve)
    ['C. Martin', false],
    ['A. Roux', false],
    ['A. Leroy', true],
  ])('%s : « Rebut en attente », sans « Traiter l’anomalie »', async (name, approve) => {
    asUser(name);
    const router = renderAt([`/fiche/${S12}`]);
    const waiting = (await screen.findByText('Rebut en attente')).closest('[role="status"]');
    expect(waiting?.textContent).toContain('Proposé par C. Martin le');
    expect(waiting?.textContent).toContain('Un administrateur le valide ou le refuse.');
    expect(screen.queryByRole('button', { name: "Traiter l'anomalie" })).toBeNull();
    const button = screen.queryByRole('button', { name: 'Valider ou refuser le rebut' });
    expect(button !== null).toBe(approve);
    if (button) {
      await userEvent.setup().click(button);
      expect(router.state.location.pathname).toBe(`/rebuts/${disposalOf(S12).id}`);
      expect(await screen.findByText('Le rebut est définitif')).toBeTruthy();
    }
  });

  it('l’API le dit : le rebut en attente, et ni « Traiter l’anomalie » ni impasse', () => {
    for (const [name, approve] of [
      ['C. Martin', false],
      ['A. Leroy', true],
    ] as const) {
      asUser(name);
      const { equipment: detail, actions } = store.scan(S12);
      expect(detail.pendingDisposal).toMatchObject({
        id: disposalOf(S12).id,
        proposedBy: { displayName: 'C. Martin' },
      });
      expect(actions).not.toContain('decide_anomaly');
      expect(actions.includes('approve_disposal')).toBe(approve);
    }
    // Une anomalie ouverte sans rebut en attente garde « Traiter l’anomalie ».
    asUser('C. Martin');
    expect(store.scan(MINOR).equipment.pendingDisposal).toBeUndefined();
    expect(store.scan(MINOR).actions).toContain('decide_anomaly');
  });
});

// --- Remettre en service (RM-05) ------------------------------------------------------------

describe('Remettre en service : la grille de P7, puis le motif', () => {
  it('V8, contrôle conforme : la dégaine est remise en service', async () => {
    const user = userEvent.setup();
    renderAt(['/operations/anomalies', decisionPath(V8_BOLT)]);
    await user.click(await screen.findByRole('radio', { name: /Remettre en service/ }));
    await user.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(await screen.findByText('Contrôle conforme requis')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remettre en service' })).toBeNull();
    await user.click(screen.getByRole('button', { name: `Faire le contrôle de ${V8_SET}` }));
    await inspect(user);

    // Retour à la remise en service : le contrôle vient de l'API.
    expect(await screen.findByText('Contrôle conforme')).toBeTruthy();
    expect(screen.getByText(/A\. Roux · 02\/12\/2026 à/)).toBeTruthy();
    expect(equipment(V8_BOLT).safetyStatus).toBe('immobilized');
    expect(nav()).toBeNull();

    // RM-04 : le motif est obligatoire.
    await user.click(screen.getByRole('button', { name: 'Remettre en service' }));
    expect(screen.getByText('Saisissez le motif de la remise en service.')).toBeTruthy();
    await user.type(
      screen.getByLabelText('Motif de la remise en service (obligatoire)'),
      'Doigt changé, contrôle conforme.',
    );
    await user.click(screen.getByRole('button', { name: 'Remettre en service' }));
    expect(await screen.findByText(`${V8_SET} est remis en service`)).toBeTruthy();
    expect(equipment(V8_BOLT).safetyStatus).toBe('authorized');
    expect(anomalyOfId(V8_BOLT)?.status).toBe('decided');
    // Le verdict est celui de l'API.
    expect(screen.getByRole('region', { name: 'Verdict' })).toBeTruthy();
  });

  it('audit du 12/12 : un équipement qui n’est pas immobilisé n’a rien à remettre en service', async () => {
    renderAt([decisionPath(MINOR, 'remise')]);
    expect(await screen.findByText('Remise en service impossible')).toBeTruthy();
    expect(
      screen.getByText(`${MINOR} n'est pas immobilisé : il n'y a rien à remettre en service.`),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remettre en service' })).toBeNull();
  });

  it('contrôle non conforme : l’anomalie reste ouverte, la remise n’est pas proposée', async () => {
    const user = userEvent.setup();
    renderAt(['/operations/anomalies', decisionPath(V8_BOLT), decisionPath(V8_BOLT, 'remise')]);
    await user.click(await screen.findByRole('button', { name: `Faire le contrôle de ${V8_SET}` }));
    await inspect(user, true);
    // De retour sur la remise en service, avec le dernier contrôle que l'API a enregistré.
    expect(
      await screen.findByRole('button', { name: `Refaire le contrôle de ${V8_SET}` }),
    ).toBeTruthy();
    expect(screen.getByText('Contrôle non conforme')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remettre en service' })).toBeNull();
    expect(anomalyOf(V8_BOLT).status).toBe('open');
  });
});

/** Un contrôle conforme lié à l'anomalie, comme si la grille venait d'être enregistrée (H43). */
function linkCompliantInspection(code: string) {
  const model = store.dataset.inspections.find((i) => i.result === 'compliant');
  if (!model) throw new Error('aucun contrôle conforme');
  (store.dataset.inspections as InspectionRow[]).push({
    ...model,
    id: '01938bbb-0000-7000-8000-000000000001',
    equipmentId: equipment(code).id,
    anomalyId: anomalyOf(code).id,
  });
}

/** L'anomalie d'un équipement, ouverte ou décidée. */
function anomalyOfId(code: string) {
  return store.dataset.anomalies.find((a) => a.equipmentId === equipment(code).id);
}

// --- Remplacer un composant (RM-15) ---------------------------------------------------------

describe('Remplacer un composant : V8', () => {
  it('MOU-00064 rebuté, remplacé par un mousqueton libre', async () => {
    const user = userEvent.setup();
    renderAt([decisionPath(V8_BOLT, 'composant')]);
    const removed = await screen.findByRole('radiogroup', { name: 'Composant à remplacer' });
    // Le composant en cause est choisi d'avance.
    expect(within(removed).getByRole('radio', { name: new RegExp(V8_BOLT) })).toHaveProperty(
      'checked',
      true,
    );
    await user.click(screen.getByRole('button', { name: 'Enregistrer le remplacement' }));
    expect(screen.getByText('Choisissez le nouveau composant.')).toBeTruthy();
    expect(screen.getByText(`Choisissez ce que devient ${V8_BOLT}.`)).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: new RegExp(FREE) }));
    await user.click(screen.getByRole('button', { name: 'Rebuté' }));
    expect(screen.getByText('Un administrateur devra valider le rebut.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Enregistrer le remplacement' }));
    expect(await screen.findByText(`${V8_BOLT} remplacé par ${FREE}`)).toBeTruthy();
    expect(equipment(FREE).parentEquipmentId).toBe(equipment(V8_SET).id);
    expect(disposalOf(V8_BOLT).status).toBe('proposed');
  });
});

// --- Maintenance et rebut (section 4, RM-06) -------------------------------------------------

describe('Envoyer en maintenance, proposer le rebut : un motif obligatoire', () => {
  it.each([
    [
      'maintenance',
      S5_SET,
      'maintenance',
      "Motif de l'envoi (obligatoire)",
      `Envoyer ${S5_SET} en maintenance`,
      `${S5_SET} part en maintenance`,
    ],
    [
      'rebut',
      MINOR,
      'rebut',
      'Motif du rebut (obligatoire)',
      `Proposer le rebut de ${MINOR}`,
      `Rebut de ${MINOR} proposé`,
    ],
  ])('%s', async (_label, code, step, field, button, done) => {
    const user = userEvent.setup();
    renderAt([decisionPath(code, step)]);
    await user.click(await screen.findByRole('button', { name: button }));
    expect(screen.getByRole('textbox', { name: field }).getAttribute('aria-invalid')).toBe('true');
    await user.type(screen.getByRole('textbox', { name: field }), 'Usure avancée.');
    await user.click(screen.getByRole('button', { name: button }));
    expect(await screen.findByText(done)).toBeTruthy();
    expect(anomalyOfId(code)?.status).toBe('decided');
  });

  it('proposer le rebut montre le verdict de l’API', async () => {
    renderAt([decisionPath(MINOR, 'rebut')]);
    const verdict = await screen.findByRole('region', { name: 'Verdict' });
    expect(verdict.textContent).toContain('Prêtable');
  });

  it.each([['maintenance'], ['rebut'], ['remise']])(
    '%s : quitter avec un motif saisi demande confirmation, geste retour compris',
    async (step) => {
      const user = userEvent.setup();
      const code = S5_SET;
      if (step === 'remise') linkCompliantInspection(code);
      const router = renderAt([decisionPath(code), decisionPath(code, step)]);
      const field = await screen.findByRole('textbox', { name: /Motif/ });
      await user.type(field, 'En cours');
      await user.click(screen.getByRole('button', { name: 'Retour' }));
      const dialog = await screen.findByRole('dialog', { name: 'Quitter la saisie ?' });
      await user.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
      expect(screen.getByRole('textbox', { name: /Motif/ })).toHaveProperty('value', 'En cours');
      await act(async () => {
        await router.navigate(-1);
      });
      await screen.findByRole('dialog', { name: 'Quitter la saisie ?' });
      await user.click(screen.getByRole('button', { name: 'Quitter sans enregistrer' }));
      expect(await screen.findByRole('radiogroup', { name: /Que faire de/ })).toBeTruthy();
    },
  );
});

describe('[VALIDÉ le 07/12] l’état physique de la décision, prérempli (H148)', () => {
  it('une anomalie du jeu fictif : l’état actuel, confirmé ou corrigé', async () => {
    const user = userEvent.setup();
    const target = store.dataset.equipment.find((e) => e.id === anomalyOf(S5_SET).equipmentId);
    renderAt([decisionPath(S5_SET, 'maintenance')]);
    const group = await screen.findByRole('group', { name: 'État physique (obligatoire)' });
    const pressed = within(group)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(screen.getByText("L'état actuel de l'équipement : confirmez ou corrigez.")).toBeTruthy();
    await user.click(within(group).getByRole('button', { name: 'Usé' }));
    await user.type(screen.getByRole('textbox', { name: /Motif/ }), 'Expertise.');
    await user.click(screen.getByRole('button', { name: `Envoyer ${S5_SET} en maintenance` }));
    expect(await screen.findByText(`${S5_SET} part en maintenance`)).toBeTruthy();
    expect(target?.physicalCondition).toBe('worn');
  });

  it('un dégât constaté : l’état déclaré, et qui l’a déclaré', async () => {
    const user = userEvent.setup();
    const code = 'BAU-00001';
    asUser('C. Martin');
    const { anomaly } = store.reportAnomaly(
      {
        equipmentId: equipment(code).id,
        accessMode: 'scan',
        problem: {
          description: 'Sangle entaillée',
          nature: 'damage',
          severity: 'major',
          immobilize: true,
          physicalCondition: 'unusable',
        },
      },
      'signalement-degat',
    );
    asUser('A. Roux');
    renderAt([`/anomalies/${anomaly.id}/maintenance`]);
    expect(await screen.findByText("Dégât constaté, état déclaré : Hors d'usage")).toBeTruthy();
    const group = screen.getByRole('group', { name: 'État physique (obligatoire)' });
    expect(
      within(group).getByRole('button', { name: "Hors d'usage" }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen.getByText("Déclaré Hors d'usage par C. Martin : confirmez ou corrigez."),
    ).toBeTruthy();
    // Confirmé tel quel.
    await user.type(screen.getByRole('textbox', { name: /Motif/ }), 'Expertise.');
    await user.click(screen.getByRole('button', { name: `Envoyer ${code} en maintenance` }));
    expect(await screen.findByText(`${code} part en maintenance`)).toBeTruthy();
    expect(equipment(code).physicalCondition).toBe('unusable');
    expect(store.dataset.anomalies.find((a) => a.id === anomaly.id)?.decidedCondition).toBe(
      'unusable',
    );
  });
});

// --- L'administrateur (RM-06) ---------------------------------------------------------------

describe('Valider un rebut : l’administrateur', () => {
  const path = () => `/rebuts/${disposalOf(S12).id}`;

  it('la proposition, son motif et son anomalie (maquette RebutValidation)', async () => {
    asUser('A. Leroy');
    renderAt([path()]);
    expect(await screen.findByText('C. Martin, le 18/11/2026')).toBeTruthy();
    expect(screen.getByText('Coque fêlée : casque non réparable')).toBeTruthy();
    expect(screen.getByText(/^Critique, signalée le/)).toBeTruthy();
    expect(screen.getByText('A. Leroy, vous')).toBeTruthy();
  });

  it.each([
    ['valider', 'Valider le rebut de CAS-00024', undefined, 'Rebut validé', 'approved', 'disposed'],
    [
      'refuser',
      "Refuser et rouvrir l'anomalie",
      'Coque à changer : réparable.',
      "Rebut refusé, l'anomalie est rouverte",
      'refused',
      'immobilized',
    ],
  ] as const)('%s', async (_label, button, reason, done, status, safety) => {
    asUser('A. Leroy');
    const user = userEvent.setup();
    renderAt([path()]);
    await user.click(await screen.findByRole('button', { name: button }));
    if (reason) {
      const sheet = await screen.findByRole('dialog', { name: 'Refuser le rebut' });
      await user.type(within(sheet).getByRole('textbox'), reason);
      await user.click(within(sheet).getByRole('button', { name: 'Refuser le rebut' }));
    }
    expect(await screen.findByText(done)).toBeTruthy();
    expect(disposalOf(S12).status).toBe(status);
    expect(equipment(S12).safetyStatus).toBe(safety);
    if (status === 'refused') expect(anomalyOfId(S12)?.status).toBe('open');
  });

  it('annuler un rebut validé, avec un motif : le statut d’avant revient', async () => {
    asUser('A. Leroy');
    store.approveDisposal(disposalOf(S12).id, { decision: 'approve' }, crypto.randomUUID());
    const user = userEvent.setup();
    renderAt([path()]);
    await user.click(await screen.findByRole('button', { name: 'Annuler le rebut' }));
    const sheet = await screen.findByRole('dialog', { name: 'Annuler le rebut' });
    await user.click(within(sheet).getByRole('button', { name: 'Annuler le rebut' }));
    expect(within(sheet).getByText('Saisissez le motif.')).toBeTruthy();
    await user.type(within(sheet).getByRole('textbox'), 'Rebuté par erreur.');
    await user.click(within(sheet).getByRole('button', { name: 'Annuler le rebut' }));
    expect(await screen.findByText('Rebut annulé')).toBeTruthy();
    expect(equipment(S12).safetyStatus).toBe('immobilized');
  });

  it('A. Roux, éditeur : la validation n’est pas proposée', async () => {
    renderAt([path()]);
    expect(await screen.findByText('Seul un administrateur valide un rebut.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Valider le rebut/ })).toBeNull();
  });
});

// --- Envoi répété -----------------------------------------------------------------------------

describe('Envoi répété : la même clé, une seule décision', () => {
  it('après un échec réseau, le nouvel envoi garde sa clé', async () => {
    const keys: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') keys.push(request.headers.get(IDEMPOTENCY_KEY_HEADER));
    });
    server.use(http.post(`*${ROUTES.anomalyDecision}`, () => HttpResponse.error(), { once: true }));
    const user = userEvent.setup();
    renderAt([decisionPath(S5_SET, 'maintenance')]);
    await user.type(await screen.findByRole('textbox', { name: /Motif/ }), 'Expertise.');
    const send = screen.getByRole('button', { name: `Envoyer ${S5_SET} en maintenance` });
    await user.click(send);
    expect(await screen.findByText(/n'a pas pu être envoyée/)).toBeTruthy();
    await user.click(send);
    expect(await screen.findByText(`${S5_SET} part en maintenance`)).toBeTruthy();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(
      store.dataset.events.filter(
        (e) => e.eventType === 'sent_to_maintenance' && e.equipmentId === equipment(S5_SET).id,
      ),
    ).toHaveLength(1);
  });
});

describe('Les photos du signalement (P8, étape 1, [HYPOTHÈSE H54])', () => {
  /** Un casque rendu par Léa Bernard avec un problème majeur, photographié ou non. */
  function reportedWith(names: readonly string[]): string {
    const photos = names.map((name) => {
      const { storageKey } = store.authorizePhotoUpload({ name, mimeType: 'image/png', size: 4 });
      store.putStoredObject(storageKey, new Uint8Array([1, 2, 3, 4]).buffer, 'image/png');
      return { storageKey };
    });
    const lea = store.dataset.borrowers.find((b) => b.lastName === 'Bernard');
    const loan = store.dataset.loans.find((l) => l.borrowerId === lea?.id && l.status === 'open');
    const line = loan?.lines.find((l) => l.returnedOn === undefined);
    const code = store.dataset.equipment.find((e) => e.id === line?.equipmentId)?.internalCode;
    const { anomalies } = store.recordReturn(
      {
        lines: [
          {
            code: code ?? '',
            problem: {
              description: 'Fêlure sur la coque',
              nature: 'damage',
              severity: 'major',
              immobilize: true,
              physicalCondition: 'damaged',
              ...(photos.length > 0 ? { photos } : {}),
            },
          },
        ],
      },
      'retour-photo',
    );
    return anomalies[0]?.id ?? '';
  }

  it.each([
    { names: ['fissure.png'], alts: ['Photo 1, fissure.png'] },
    { names: ['fissure.png', 'sangle.png'], alts: ['Photo 1, fissure.png', 'Photo 2, sangle.png'] },
    { names: [], alts: [] },
  ])('$names : affichées sous la description', async ({ names, alts }) => {
    const id = reportedWith(names);
    renderAt([`/anomalies/${id}`]);
    await screen.findByText('Fêlure sur la coque');
    const list = screen.queryByRole('list', { name: 'Photos du signalement' });
    const images = list ? within(list).getAllByRole('img') : [];
    expect(images.map((img) => img.getAttribute('alt'))).toEqual(alts);
    // L'adresse est celle du stockage : la photo s'y lit.
    for (const img of images) {
      const response = await fetch(new URL(img.getAttribute('src') ?? '', location.origin));
      expect(response.status).toBe(200);
    }
  });
});

describe('Retour de maintenance (section 4, [HYPOTHÈSE H46])', () => {
  /** Envoyer l'équipement de l'anomalie en maintenance, comme P8 le fait. */
  function sendToMaintenance(code: string) {
    store.decideAnomaly(
      anomalyOf(code).id,
      { decision: 'send_to_maintenance', reason: 'Réparation.', physicalCondition: 'damaged' },
      `maintenance-${code}`,
    );
  }

  it.each([
    // ce qui part, ce qui revient, statut au retour, anomalie rouverte
    {
      name: 'S5 : la dégaine immobilisée le reste',
      sent: S5_SET,
      target: S5_SET,
      status: 'immobilized',
      reopened: true,
    },
    {
      name: 'V8 : la dégaine au mousqueton immobilisé',
      sent: V8_BOLT,
      target: V8_SET,
      status: 'to_inspect',
      reopened: true,
    },
    {
      name: 'BAU-00019 : un EPI autorisé passe à contrôler',
      sent: MINOR,
      target: MINOR,
      status: 'to_inspect',
      reopened: false,
    },
  ] as const)('$name', async ({ sent, target, status, reopened }) => {
    sendToMaintenance(sent);
    const anomalyId = store.dataset.anomalies.find(
      (a) => a.equipmentId === equipment(sent).id && a.decision === 'sent_to_maintenance',
    )?.id;
    const user = userEvent.setup();
    const router = renderAt([`/fiche/${target}`]);
    await user.click(await screen.findByRole('button', { name: 'Retour de maintenance' }));
    expect(await screen.findByRole('heading', { name: 'Retour de maintenance' })).toBeTruthy();
    expect(
      screen.getByText(/redevient disponible\. Un équipement immobilisé le reste/),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: `Enregistrer le retour de ${target}` }));
    expect(
      await screen.findByRole('heading', { name: `${target} est de retour de maintenance` }),
    ).toBeTruthy();
    expect(equipment(target)).toMatchObject({ availability: 'available', safetyStatus: status });
    const note = screen.queryByText(/L'anomalie est rouverte/);
    expect(note !== null).toBe(reopened);

    if (reopened) {
      await user.click(screen.getByRole('button', { name: "Traiter l'anomalie" }));
      expect(router.state.location.pathname).toBe(`/anomalies/${anomalyId ?? ''}`);
    } else {
      await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
      expect(router.state.location.pathname).toBe(`/fiche/${target}`);
      expect(await screen.findByRole('button', { name: 'Contrôler' })).toBeTruthy();
    }
  });

  it.each([
    [
      'un lecteur',
      'J. Durand',
      'RAQ-00214',
      'Votre profil ne permet pas de noter un retour de maintenance.',
    ],
    ['un équipement disponible', 'A. Roux', MINOR, `${MINOR} n'est pas en maintenance.`],
  ])('%s : pas de retour de maintenance', async (_label, name, code, text) => {
    asUser(name);
    renderAt([`/fiche/${code}`]);
    // La fiche est chargée : son verdict est là.
    await screen.findByText(code === MINOR ? 'Disponible' : 'En maintenance');
    expect(screen.queryByRole('button', { name: 'Retour de maintenance' })).toBeNull();
    cleanup();
    renderAt([`/equipement/${code}/retour-maintenance`]);
    expect(await screen.findByText(text)).toBeTruthy();
  });
});
