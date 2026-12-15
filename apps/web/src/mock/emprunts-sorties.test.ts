/**
 * Décisions du 12/12 (phase B, fin de la section 11, « Emprunts sans sortie » et « Pastilles de
 * nombre ») : tout prêt perso est une sortie perso ; l'état de chaque sortie, calculé par l'API ;
 * les tris Sortie et Emprunteur de l'inventaire ; les emprunts en cours de l'Accueil ; les
 * pastilles de nombre, ce qui attend une action de l'utilisateur.
 *
 * Jeu fictif au 02/12 : la sortie couenne (finie le 30/11, matériel pas rendu), la sortie falaise
 * (06/12) et la sortie initiation (09/12), validées, rien de remis ; trois prêts perso sans
 * réservation, qui ont reçu leur sortie : H. Lambert (retour le 26/11, en retard), L. Bernard
 * (retour le 14/12) et J. Roche (sans date de retour).
 */
import {
  EquipmentPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  LoanCreatedSchema,
  OpenLoansSchema,
  OutingsSchema,
  PersonalReservationCreatedSchema,
  PersonalReservationSchema,
  ProblemSchema,
  ROUTES,
  TaskCountsSchema,
  route,
  type OutingEntry,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T10:15:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));
const BASE = 'http://demo.invalid';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  store.reset(today);
});

let keyCounter = 0;
const newKey = () => `01938eee-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function get(path: string, params: Record<string, string> = {}) {
  const search = new URLSearchParams(params).toString();
  const response = await fetch(`${BASE}${path}${search ? `?${search}` : ''}`);
  return { status: response.status, json: (await response.json()) as unknown };
}
async function post(path: string, body: unknown) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: newKey() },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const code = (json: unknown) => ProblemSchema.parse(json).code;

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s.id;
};
const borrower = (name: string) => {
  const b = store.dataset.borrowers.find((x) => `${x.firstName} ${x.lastName}` === name);
  if (!b) throw new Error(name);
  return b;
};

/** Un baudrier d'Aplemont prêtable en perso, pas encore emprunté. */
function harness() {
  const d = store.dataset;
  const bau = d.types.find((t) => t.code === 'BAU')?.id;
  const eq = d.equipment.find(
    (e) =>
      e.parentEquipmentId === undefined &&
      e.siteId === site('Aplemont') &&
      d.models.find((m) => m.id === e.modelId)?.typeId === bau &&
      store.verdictOf(e, 'personal').loanable,
  );
  if (!eq) throw new Error('Baudrier');
  return eq;
}

async function lend(borrowerName: string, dueOn = '2026-12-09') {
  const eq = harness();
  const { status, json } = await post(ROUTES.loans, {
    kind: 'personal',
    borrower: { mode: 'existing', id: borrower(borrowerName).id },
    lines: [{ equipmentId: eq.id, accessMode: 'scan' }],
    dueOn,
  });
  expect(status).toBe(201);
  return { eq, created: LoanCreatedSchema.parse(json) };
}

async function outings() {
  const { status, json } = await get(ROUTES.outings);
  expect(status).toBe(200);
  return OutingsSchema.parse(json).items;
}
const titleOf = (e: OutingEntry) => (e.kind === 'official' ? e.outing.title : e.reservation.title);
const stateOf = (e: OutingEntry) => (e.kind === 'official' ? e.outing.state : e.reservation.state);

async function tasks() {
  const { status, json } = await get(ROUTES.myTasks);
  expect(status).toBe(200);
  return TaskCountsSchema.parse(json);
}

describe('Tout emprunt est dans une sortie (décision du 12/12)', () => {
  it('le jeu fictif : les emprunts perso en cours ont leur sortie, avec son état', async () => {
    const items = await outings();
    expect(items.map((e) => [titleOf(e), stateOf(e)])).toEqual([
      // Sans date de retour (H186) : en cours ; la sortie d'un jour du prêt (H191).
      ['Sortie perso de J. Roche', 'in_progress'],
      ['Sortie perso de H. Lambert', 'to_collect'],
      ['Sortie couenne', 'to_collect'],
      ['Sortie perso de L. Bernard', 'in_progress'],
      ['Sortie falaise', 'to_hand_over'],
      ['Sortie initiation', 'to_hand_over'],
    ]);
  });

  it('un prêt sans réservation crée « Sortie perso de P. Nom », retirée, aux dates du prêt', async () => {
    const { created } = await lend('Thomas Perrin');
    const id = created.loan.reservationId;
    expect(id).toBeDefined();
    const { status, json } = await get(route(ROUTES.personalReservation, { id: id ?? '' }));
    expect(status).toBe(200);
    const outing = PersonalReservationSchema.parse(json);
    expect(outing).toMatchObject({
      title: 'Sortie perso de T. Perrin',
      createdByLoan: true,
      status: 'fulfilled',
      state: 'in_progress',
      startOn: '2026-12-02',
      endOn: '2026-12-09',
      pickupSite: { name: 'Aplemont' },
      lines: [{ typeName: 'Baudrier', quantity: 1 }],
      borrower: { displayName: 'Thomas Perrin' },
    });
    // Sans champ de plus au formulaire : pas de lieu de la sortie, ni rien à annuler.
    expect(outing.outingPlace).toBeUndefined();
    expect(outing.cancellation).toBeUndefined();
    const listed = (await outings()).find((e) => e.kind === 'personal' && e.reservation.id === id);
    expect(listed && stateOf(listed)).toBe('in_progress');
  });

  it('un prêt qui retire une réservation acceptée ne crée pas d’autre sortie', async () => {
    asUser('N. Girard');
    const availability = await get(ROUTES.personalAvailability, {
      startOn: '2026-12-02',
      endOn: '2026-12-03',
      siteIds: site('Aplemont'),
    });
    const bau = (availability.json as { items: { typeId: string; typeName: string }[] }).items.find(
      (i) => i.typeName === 'Baudrier',
    );
    const requested = await post(ROUTES.personalReservations, {
      startOn: '2026-12-02',
      endOn: '2026-12-03',
      siteIds: [site('Aplemont')],
      outingPlace: 'Varengeville',
      lines: [{ typeId: bau?.typeId, quantity: 1 }],
    });
    const reservation = PersonalReservationCreatedSchema.parse(requested.json).reservation;
    asUser('A. Roux');
    const decided = await post(route(ROUTES.personalReservationDecision, { id: reservation.id }), {
      decision: 'approve',
      pickupSiteId: site('Aplemont'),
    });
    expect(decided.status).toBe(200);
    const count = store.dataset.reservations.length;
    const { status, json } = await post(ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrower('Nina Girard').id },
      lines: [{ equipmentId: harness().id, accessMode: 'scan' }],
      dueOn: '2026-12-03',
      reservationId: reservation.id,
    });
    expect(status).toBe(201);
    expect(LoanCreatedSchema.parse(json).loan.reservationId).toBe(reservation.id);
    expect(store.dataset.reservations).toHaveLength(count);
    const fiche = PersonalReservationSchema.parse(
      (await get(route(ROUTES.personalReservation, { id: reservation.id }))).json,
    );
    expect(fiche).toMatchObject({
      title: 'Varengeville',
      status: 'fulfilled',
      state: 'in_progress',
    });
    expect(fiche.createdByLoan).toBeUndefined();
  });

  it('tout rendu avant la date de retour : « Terminée », encore dans la liste', async () => {
    const { eq, created } = await lend('Thomas Perrin');
    const back = await post(ROUTES.returns, { lines: [{ code: eq.internalCode }] });
    expect(back.status).toBe(201);
    const listed = (await outings()).find(
      (e) => e.kind === 'personal' && e.reservation.id === created.loan.reservationId,
    );
    expect(listed && stateOf(listed)).toBe('finished');
  });

  it('une sortie finie disparaît une fois tout rendu', async () => {
    const couenne = store.dataset.outings.find((o) => o.title === 'Sortie couenne');
    const loan = store.dataset.loans.find((l) => l.outingId === couenne?.id);
    const codes = (loan?.lines ?? []).map(
      (l) => store.dataset.equipment.find((e) => e.id === l.equipmentId)?.internalCode ?? '',
    );
    const back = await post(ROUTES.returns, { lines: codes.map((c) => ({ code: c })) });
    expect(back.status).toBe(201);
    expect((await outings()).map(titleOf)).not.toContain('Sortie couenne');
  });

  it('sans borrower.read, ni le nom ni la sortie perso d’un autre adhérent', async () => {
    asUser('J. Durand');
    const titles = (await outings()).map(titleOf);
    expect(titles).toEqual(['Sortie couenne', 'Sortie falaise', 'Sortie initiation']);
  });

  it('Mon compte montre aussi la sortie d’un prêt, avec son état (Q89, remplace H193)', async () => {
    asUser('N. Girard');
    await post(ROUTES.personalReservations, {
      startOn: '2026-12-19',
      endOn: '2026-12-20',
      siteIds: [site('Aplemont')],
      outingPlace: 'Varengeville',
      lines: [{ typeId: store.dataset.types.find((t) => t.code === 'BAU')?.id, quantity: 1 }],
    });
    asUser('A. Roux');
    await lend('Nina Girard');
    asUser('N. Girard');
    const account = (await get(ROUTES.myAccount)).json as {
      reservations: { title: string; state: string }[];
      loans: unknown[];
    };
    expect(account.reservations.map((r) => [r.title, r.state])).toEqual([
      ['Sortie perso de N. Girard', 'in_progress'],
      ['Varengeville', 'requested'],
    ]);
    expect(account.loans).toHaveLength(1);
  });
});

describe('Les tris Sortie et Emprunteur de l’inventaire (décision du 12/12)', () => {
  async function sorted(sort: string) {
    const { status, json } = await get(ROUTES.equipmentList, { sort, limit: '200' });
    expect(status).toBe(200);
    return EquipmentPageSchema.parse(json).items;
  }
  /** Les intitulés de section, dans l'ordre de la liste. */
  const sections = (items: Awaited<ReturnType<typeof sorted>>) => [
    ...new Set(items.map((i) => i.loanSection?.title ?? 'Non emprunté')),
  ];

  it('par sortie : une section par sortie, par titre (H189), puis les autres', async () => {
    const items = await sorted('outing');
    expect(sections(items)).toEqual([
      'Sortie couenne',
      'Sortie perso de H. Lambert',
      'Sortie perso de J. Roche',
      'Sortie perso de L. Bernard',
      'Non emprunté',
    ]);
    // Seuls les équipements empruntés ont une section.
    for (const i of items) expect(i.loanSection !== undefined).toBe(i.availability === 'on_loan');
  });

  it('par emprunteur : une section par emprunteur, puis les autres', async () => {
    const items = await sorted('borrower');
    expect(sections(items)).toEqual([
      'Hugo Lambert',
      'Julien Roche',
      'Léa Bernard',
      'Paul Lemoine',
      'Non emprunté',
    ]);
  });

  it('sans borrower.read : pas de tri Emprunteur (403), et la sortie perso d’un autre sans nom (H192)', async () => {
    asUser('J. Durand');
    const refused = await get(ROUTES.equipmentList, { sort: 'borrower' });
    expect(refused.status).toBe(403);
    const items = await sorted('outing');
    expect(sections(items)).toEqual(['Sortie couenne', 'Sortie perso', 'Non emprunté']);
  });
});

describe('Les emprunts en cours de l’Accueil (décision du 12/12)', () => {
  it('par sortie : l’état, le retour le plus proche, les équipements pas rendus (H187, H190)', async () => {
    const { status, json } = await get(ROUTES.openLoans, { by: 'outing' });
    expect(status).toBe(200);
    const items = OpenLoansSchema.parse(json).items;
    expect(
      items.map((g) => [g.kind, g.kind === 'borrower' ? g.name : g.title, g.state, g.dueOn]),
    ).toEqual([
      ['personal', 'Sortie perso de H. Lambert', 'to_collect', '2026-11-26'],
      ['official', 'Sortie couenne', 'to_collect', '2026-11-30'],
      ['personal', 'Sortie perso de L. Bernard', 'in_progress', '2026-12-14'],
      // Sans date de retour, à la fin.
      ['personal', 'Sortie perso de J. Roche', 'in_progress', undefined],
    ]);
    expect(items.find((g) => g.kind === 'official')?.count).toBe(14);
  });

  it('par emprunteur, avec borrower.read seulement', async () => {
    const { json } = await get(ROUTES.openLoans, { by: 'borrower' });
    expect(
      OpenLoansSchema.parse(json).items.map((g) => (g.kind === 'borrower' ? g.name : '')),
    ).toEqual(['Hugo Lambert', 'Paul Lemoine', 'Léa Bernard', 'Julien Roche']);
    asUser('J. Durand');
    const refused = await get(ROUTES.openLoans, { by: 'borrower' });
    expect(refused.status).toBe(403);
    expect(code(refused.json)).toBe('auth.forbidden');
    // Par sortie, seulement les sorties de l'onglet Sorties : aucune sortie perso d'un autre.
    const { json: mine } = await get(ROUTES.openLoans, { by: 'outing' });
    expect(OpenLoansSchema.parse(mine).items.map((g) => g.kind)).toEqual(['official']);
  });
});

describe('Les pastilles de nombre (décision du 12/12)', () => {
  it('le responsable du matériel : les sorties à récupérer, les anomalies, les contrôles', async () => {
    const counts = await tasks();
    // La sortie couenne et la sortie de H. Lambert ; falaise et initiation ne commencent pas
    // encore (H196).
    expect(counts.outings).toBe(2);
    expect(counts.anomalies).toBe(store.listAnomalies().items.length);
    expect(counts.inspections).toBe(store.inspectionsDue().items.length);
    expect(counts.total).toBe(counts.outings + counts.anomalies + counts.inspections);
  });

  it('une demande à accepter compte, puis l’acceptation la retire (H196)', async () => {
    const before = await tasks();
    asUser('N. Girard');
    const requested = await post(ROUTES.personalReservations, {
      startOn: '2026-12-19',
      endOn: '2026-12-20',
      siteIds: [site('Aplemont')],
      outingPlace: 'Varengeville',
      lines: [{ typeId: store.dataset.types.find((t) => t.code === 'BAU')?.id, quantity: 1 }],
    });
    const id = PersonalReservationCreatedSchema.parse(requested.json).reservation.id;
    asUser('A. Roux');
    expect((await tasks()).outings).toBe(before.outings + 1);
    await post(route(ROUTES.personalReservationDecision, { id }), {
      decision: 'approve',
      pickupSiteId: site('Aplemont'),
    });
    expect(await tasks()).toEqual(before);
  });

  it('sans habilitation EPI : ni anomalies ni contrôles (A. Leroy)', async () => {
    asUser('A. Leroy');
    // Q86 (15/12) : il valide les rebuts, et CAS-00024 attend sa validation (S12).
    expect(await tasks()).toMatchObject({
      anomalies: 0,
      inspections: 0,
      outings: 2,
      disposals: 1,
      total: 3,
    });
  });

  it('le président : les sorties à valider seulement', async () => {
    asUser('A. Roux');
    await post(ROUTES.outings, {
      title: 'Sortie bloc',
      startOn: '2026-12-12',
      endOn: '2026-12-13',
      place: 'Fontainebleau',
      leaderBorrowerId: borrower('Paul Lemoine').id,
    });
    asUser('M. Garnier');
    expect(await tasks()).toEqual({
      outings: 1,
      anomalies: 0,
      inspections: 0,
      disposals: 0,
      total: 1,
    });
  });

  it('l’adhérent : rien à traiter', async () => {
    asUser('J. Durand');
    expect(await tasks()).toEqual({
      outings: 0,
      anomalies: 0,
      inspections: 0,
      disposals: 0,
      total: 0,
    });
  });
});
