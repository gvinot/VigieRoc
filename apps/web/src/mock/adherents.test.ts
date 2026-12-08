/**
 * Phase B, section 11 (validée le 07/12) : le rôle Adhérent et son interface, l'inscription sur
 * invitation, la licence et la cotisation saisies par le trésorier, et P11, réserver pour une
 * sortie perso, étapes 1 à 6. Les profils adhérents sont ceux de H158 : N. Girard (à jour),
 * S. Vidal (sans cotisation), P. Dumas (sans licence), L. Henry (majorité non confirmée).
 */
import {
  AvailabilitySchema,
  EquipmentPageSchema,
  EventPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  InvitationAcceptedSchema,
  InvitationCreatedSchema,
  InvitationSchema,
  LoanCreatedSchema,
  MeSchema,
  MembersSchema,
  MembershipPaymentRecordedSchema,
  MyAccountSchema,
  PersonalAvailabilitySchema,
  PersonalReservationCreatedSchema,
  PersonalReservationSchema,
  ProblemSchema,
  QualificationTypeListSchema,
  ROUTES,
  ReservationDecidedSchema,
  ReservationRequestsSchema,
  ReservedQuantitiesSchema,
  BorrowerSearchResultSchema,
  BorrowerLoansSchema,
  OutingsSchema,
  ScanResponseSchema,
  route,
  type PersonalReservationCreate,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T09:00:00.000Z');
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
const newKey = () => `01938ddd-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function get(path: string, params: Record<string, string> = {}) {
  const search = new URLSearchParams(params).toString();
  const response = await fetch(`${BASE}${path}${search ? `?${search}` : ''}`);
  return { status: response.status, json: (await response.json()) as unknown };
}
async function post(path: string, body: unknown, key = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: key },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const code = (json: unknown) => ProblemSchema.parse(json).code;

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
  return user;
}
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s.id;
};
const borrowerOf = (name: string) => {
  const b = store.dataset.borrowers.find((x) => `${x.firstName} ${x.lastName}` === name);
  if (!b) throw new Error(name);
  return b;
};

/** Une sortie perso loin de la sortie initiation (09/12 au 10/12) et de la sortie falaise. */
const period = { startOn: isoDate('2026-12-19'), endOn: isoDate('2026-12-20') };

async function availability(siteName = 'Louis Blanc', dates = period) {
  const { status, json } = await get(ROUTES.personalAvailability, {
    ...dates,
    siteId: site(siteName),
  });
  expect(status).toBe(200);
  return PersonalAvailabilitySchema.parse(json);
}

/** Une demande d'un casque à Louis Blanc, le type réservable du Placard sortie (Q59). */
async function requestBody(
  overrides: Partial<PersonalReservationCreate> = {},
): Promise<PersonalReservationCreate> {
  const items = (await availability()).items;
  const helmet = items.find((i) => i.typeName === 'Casque');
  if (!helmet || helmet.available < 2) throw new Error('Casques');
  return {
    ...period,
    siteId: site('Louis Blanc'),
    outingPlace: 'Calanques de Marseille',
    lines: [{ typeId: helmet.typeId, quantity: 2 }],
    ...overrides,
  };
}

async function request(as = 'N. Girard', overrides: Partial<PersonalReservationCreate> = {}) {
  asUser(as);
  const body = await requestBody(overrides);
  const { status, json } = await post(ROUTES.personalReservations, body);
  return { status, json, body };
}

describe('Le rôle Adhérent et son interface (section 11, H156)', () => {
  it.each([
    // interface adhérent, fiche reliée, entrée Réserver (H169), onglet Contrôles (H170)
    ['N. Girard', true, true, true, false],
    // Décision du 08/12 : J. Durand a sa fiche (H173).
    ['J. Durand', true, true, true, false],
    // Décision du 08/12 : sans majorité confirmée, pas d'entrée Réserver (H169).
    ['L. Henry', true, true, false, false],
    ['B. Morel', false, false, false, false],
    ['A. Leroy', false, false, false, false],
    ['A. Roux', false, false, false, true],
    ['C. Martin', false, false, false, true],
  ] as const)(
    '%s : interface adhérent %s, fiche reliée %s, Réserver %s, Contrôles %s',
    async (name, member, linked, reserve, inspections) => {
      asUser(name);
      const me = MeSchema.parse((await get(ROUTES.me)).json);
      expect(me.memberInterface).toBe(member);
      expect(me.borrowerId !== undefined).toBe(linked);
      expect(me.reserveEntry).toBe(reserve);
      expect(me.inspectionQueue).toBe(inspections);
    },
  );

  it('un adhérent ne voit ni le nom d’un emprunteur, ni un prix, dans la liste ou sur la fiche', async () => {
    asUser('N. Girard');
    const page = EquipmentPageSchema.parse(
      (await get(ROUTES.equipmentList, { availability: 'on_loan', limit: '200' })).json,
    );
    expect(page.items.length).toBeGreaterThan(0);
    for (const item of page.items) {
      expect(item.loanBorrowerShortName).toBeUndefined();
      // « emprunté, retour le JJ/MM/AA » : la date reste.
      if (item.loanDueOn === undefined) continue;
      expect(item.loanDueOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const onLoan = page.items[0];
    if (!onLoan) throw new Error('emprunté');
    const scan = ScanResponseSchema.parse(
      (await get(route(ROUTES.scan, { code: onLoan.code }))).json,
    );
    expect(scan.equipment.currentLoan?.borrowerName).toBeUndefined();
    expect(scan.equipment.purchasePriceCents).toBeUndefined();
    expect(scan.actions).toContain('report_anomaly');
    expect(scan.actions).not.toContain('loan');
    const events = EventPageSchema.parse(
      (await get(route(ROUTES.equipmentEvents, { id: onLoan.id }), { limit: '200' })).json,
    );
    const names = store.dataset.borrowers.map((b) => b.lastName);
    for (const e of events.items) {
      for (const n of names) expect(e.summary ?? '').not.toContain(n);
    }
  });

  it('l’annuaire et la file d’acceptation lui sont refusés', async () => {
    asUser('N. Girard');
    expect((await get(ROUTES.borrowers, { q: 'Bernard' })).status).toBe(403);
    expect((await get(ROUTES.personalReservations)).status).toBe(403);
    expect((await get(ROUTES.members)).status).toBe(403);
  });

  it('l’auteur adhérent d’un signalement s’affiche « Adhérent » pour un autre adhérent', async () => {
    asUser('N. Girard');
    const eq = store.dataset.equipment.find((e) => e.internalCode === 'BAU-00004');
    if (!eq) throw new Error('BAU-00004');
    const reported = await post(ROUTES.anomalies, {
      equipmentId: eq.id,
      accessMode: 'scan',
      problem: {
        description: 'Sangle effilochée',
        severity: 'minor',
        nature: 'other',
        immobilize: false,
      },
    });
    expect(reported.status).toBe(201);
    asUser('S. Vidal');
    const vidal = ScanResponseSchema.parse(
      (await get(route(ROUTES.scan, { code: 'BAU-00004' }))).json,
    );
    expect(vidal.equipment.openAnomalies.at(-1)?.reportedBy.displayName).toBe('Adhérent');
    asUser('A. Roux');
    const roux = ScanResponseSchema.parse(
      (await get(route(ROUTES.scan, { code: 'BAU-00004' }))).json,
    );
    expect(roux.equipment.openAnomalies.at(-1)?.reportedBy.displayName).toBe('N. Girard');
  });
});

describe('P11, étapes 1 à 4 : la demande (section 11)', () => {
  it('le réservable : les types des sites qui prêtent, avec leur disponibilité, sans prix', async () => {
    asUser('N. Girard');
    const a = await availability();
    expect(a.siteName).toBe('Louis Blanc');
    expect(a.items.map((i) => i.typeName)).toContain('Casque');
    expect(Object.keys(a.items[0] ?? {}).sort()).toEqual(['available', 'typeId', 'typeName']);
    const refused = await get(ROUTES.personalAvailability, {
      ...period,
      siteId: site('Descartes'),
    });
    expect(refused.status).toBe(422);
    expect(code(refused.json)).toBe('reservation.site_not_lending');
  });

  it('S10 : un baudrier réservé aux sorties officielles n’est pas réservable en perso', async () => {
    asUser('N. Girard');
    const items = (await availability('Aplemont')).items;
    const official = store.dataset.equipment.filter((eq) =>
      store.dataset.scenarios.S10.equipmentCodes.includes(eq.internalCode),
    );
    expect(official.length).toBeGreaterThan(0);
    const harness = items.find((i) => i.typeName === 'Baudrier');
    const loanableHarnesses = store.dataset.equipment.filter(
      (eq) => eq.siteId === site('Aplemont') && store.verdictOf(eq, 'personal').loanable,
    );
    expect(harness?.available ?? 0).toBeLessThanOrEqual(loanableHarnesses.length);
  });

  it('adhérent à jour : la demande part, « En attente d’acceptation », expire au bout de 7 jours', async () => {
    const { status, json } = await request('N. Girard');
    expect(status).toBe(201);
    const created = PersonalReservationCreatedSchema.parse(json);
    expect(created.notices).toEqual(['awaiting_approval']);
    expect(created.reservation).toMatchObject({
      status: 'requested',
      borrower: { displayName: 'Nina Girard' },
      outingPlace: 'Calanques de Marseille',
      requestedSite: { name: 'Louis Blanc' },
      expiresOn: '2026-12-09',
      email: null,
    });
    expect(created.reservation.history.map((e) => e.eventType)).toEqual(['reservation_requested']);
  });

  it('adhérent sans cotisation : la demande part, avec le rappel de la cotisation', async () => {
    const created = PersonalReservationCreatedSchema.parse((await request('S. Vidal')).json);
    expect(created.notices).toEqual(['awaiting_approval', 'contribution_reminder']);
  });

  it.each([
    [
      'P. Dumas',
      'reservation.licence_unpaid',
      /licence n’est pas enregistrée pour l’exercice 2026-2027/,
    ],
    ['L. Henry', 'reservation.not_adult', /majorité n’est pas confirmée/],
  ] as const)('%s : refusée avec la raison, rien n’est écrit', async (name, expected, detail) => {
    const before = store.dataset.reservations.length;
    const { status, json } = await request(name);
    expect(status).toBe(422);
    expect(code(json)).toBe(expected);
    expect(ProblemSchema.parse(json).detail).toMatch(detail);
    expect(store.dataset.reservations).toHaveLength(before);
  });

  it.each([
    ['plus que le disponible', 'reservation.quantity_unavailable'],
    ['un site qui ne prête pas', 'reservation.site_not_lending'],
    ['une sortie déjà commencée', 'reservation.start_in_past'],
    ['un type sans unité réservable en perso', 'reservation.type_not_reservable'],
  ] as const)('refusée : %s', async (label, expected) => {
    asUser('N. Girard');
    const body = await requestBody();
    const line = body.lines[0];
    if (!line) throw new Error('ligne');
    const official = store.dataset.types.find((t) => t.code === 'COR');
    const changed: PersonalReservationCreate =
      label === 'plus que le disponible'
        ? { ...body, lines: [{ ...line, quantity: 500 }] }
        : label === 'un site qui ne prête pas'
          ? { ...body, siteId: site('Descartes') }
          : label === 'une sortie déjà commencée'
            ? { ...body, startOn: isoDate('2026-12-01') }
            : { ...body, lines: [{ typeId: official?.id ?? '', quantity: 1 }] };
    const { status, json } = await post(ROUTES.personalReservations, changed);
    expect(status).toBe(422);
    expect(code(json)).toBe(expected);
  });

  it('décision du 08/12 : J. Durand réserve avec sa seule fiche, créée pour son compte (H173)', async () => {
    const { status, json } = await request('J. Durand');
    expect(status).toBe(201);
    const created = PersonalReservationCreatedSchema.parse(json);
    expect(created.reservation.borrower.displayName).toBe('Jeanne Durand');
    expect(created.notices).toEqual(['awaiting_approval', 'contribution_reminder']);
  });

  it('décision du 08/12 : un bénévole sans fiche choisit l’adhérent (H173)', async () => {
    const { status, json } = await request('A. Roux');
    expect(status).toBe(400);
    expect(code(json)).toBe('reservation.borrower_required');
  });

  it('un adhérent ne réserve pas pour un autre emprunteur', async () => {
    const { status } = await request('N. Girard', { borrowerId: borrowerOf('Léa Bernard').id });
    expect(status).toBe(403);
  });

  it('qui a reservation.write réserve pour un emprunteur, sans passer par l’acceptation', async () => {
    const { status, json } = await request('C. Martin', {
      borrowerId: borrowerOf('Léa Bernard').id,
    });
    expect(status).toBe(201);
    const created = PersonalReservationCreatedSchema.parse(json);
    expect(created.notices).toEqual(['approved']);
    expect(created.reservation).toMatchObject({
      status: 'approved',
      pickupSite: { name: 'Louis Blanc' },
      decidedBy: { displayName: 'C. Martin' },
    });
    expect(created.reservation.email?.text).toContain("Lieu d'emprunt : Louis Blanc.");
    expect(created.reservation.history.map((e) => e.eventType)).toEqual([
      'reservation_requested',
      'reservation_approved',
    ]);
  });

  it('la même clé d’idempotence ne réserve qu’une fois', async () => {
    asUser('N. Girard');
    const body = await requestBody();
    const key = newKey();
    const first = await post(ROUTES.personalReservations, body, key);
    const second = await post(ROUTES.personalReservations, body, key);
    expect(second.json).toEqual(first.json);
    expect(store.dataset.reservations.filter((r) => r.kind === 'personal')).toHaveLength(1);
  });
});

describe('P11, étape 5 : accepter ou refuser (Q68)', () => {
  async function requested() {
    return PersonalReservationCreatedSchema.parse((await request('N. Girard')).json).reservation;
  }

  it('la file : la demande, la situation et la disponibilité par site qui prête', async () => {
    const r = await requested();
    asUser('A. Roux');
    const queue = ReservationRequestsSchema.parse((await get(ROUTES.personalReservations)).json);
    expect(queue.items.map((i) => i.id)).toEqual([r.id]);
    const item = queue.items[0];
    expect(item?.borrower.displayName).toBe('Nina Girard');
    expect(item?.contributionPaid).toBe(true);
    expect(item?.availability.map((a) => a.siteName)).toEqual(['Aplemont', 'Louis Blanc']);
  });

  it('l’encadrant ne voit pas la file (reservation.approve)', async () => {
    await requested();
    asUser('C. Martin');
    expect((await get(ROUTES.personalReservations)).status).toBe(403);
  });

  it('accepter : le lieu d’emprunt choisi, l’email, et la réservation compte dans la disponibilité', async () => {
    const r = await requested();
    asUser('A. Roux');
    const helmet = r.lines[0];
    if (!helmet) throw new Error('ligne');
    const officialBefore = AvailabilitySchema.parse(
      (await get(ROUTES.availability, period)).json,
    ).items.find((i) => i.typeId === helmet.typeId && i.siteName === 'Louis Blanc');
    const { status, json } = await post(route(ROUTES.personalReservationDecision, { id: r.id }), {
      decision: 'approve',
      pickupSiteId: site('Louis Blanc'),
    });
    expect(status).toBe(200);
    const decided = ReservationDecidedSchema.parse(json);
    expect(decided.reservation).toMatchObject({
      status: 'approved',
      pickupSite: { name: 'Louis Blanc' },
      decidedBy: { displayName: 'A. Roux' },
    });
    expect(decided.email?.to).toBe('nina.girard@exemple.invalid');
    expect(decided.email?.text).toContain("Lieu d'emprunt : Louis Blanc.");
    expect(decided.email?.text).toContain('2 × Casque');
    const officialAfter = AvailabilitySchema.parse(
      (await get(ROUTES.availability, period)).json,
    ).items.find((i) => i.typeId === helmet.typeId && i.siteName === 'Louis Blanc');
    expect((officialBefore?.available ?? 0) - (officialAfter?.available ?? 0)).toBe(2);
    // La tuile Réservés ne nomme pas l'adhérent.
    asUser('N. Girard');
    const reserved = ReservedQuantitiesSchema.parse((await get(ROUTES.reservedQuantities)).json);
    const line = reserved.items.find((i) => i.title === 'Sortie perso');
    expect(line?.quantity).toBe(2);
  });

  it('refuser : le motif, l’email ; une deuxième décision est refusée', async () => {
    const r = await requested();
    asUser('A. Roux');
    const path = route(ROUTES.personalReservationDecision, { id: r.id });
    const decided = ReservationDecidedSchema.parse(
      (await post(path, { decision: 'refuse', reason: 'Casques prévus pour le stage' })).json,
    );
    expect(decided.reservation).toMatchObject({
      status: 'refused',
      refusalReason: 'Casques prévus pour le stage',
    });
    expect(decided.email?.text).toContain('Motif : Casques prévus pour le stage');
    expect(decided.reservation.history.map((e) => e.eventType)).toEqual([
      'reservation_requested',
      'reservation_refused',
    ]);
    const again = await post(path, { decision: 'approve', pickupSiteId: site('Aplemont') });
    expect(again.status).toBe(409);
    expect(code(again.json)).toBe('reservation.not_requested');
  });

  it('un lieu d’emprunt qui ne prête pas est refusé', async () => {
    const r = await requested();
    asUser('A. Roux');
    const { status, json } = await post(route(ROUTES.personalReservationDecision, { id: r.id }), {
      decision: 'approve',
      pickupSiteId: site('Descartes'),
    });
    expect(status).toBe(422);
    expect(code(json)).toBe('reservation.site_not_lending');
  });

  it('Mon compte : l’adhérent voit l’acceptation et le lieu d’emprunt', async () => {
    const r = await requested();
    asUser('A. Roux');
    await post(route(ROUTES.personalReservationDecision, { id: r.id }), {
      decision: 'approve',
      pickupSiteId: site('Aplemont'),
    });
    asUser('N. Girard');
    const account = MyAccountSchema.parse((await get(ROUTES.myAccount)).json);
    expect(account.borrower?.membership).toMatchObject({ adultConfirmed: true });
    expect(account.reservations[0]).toMatchObject({
      status: 'approved',
      pickupSite: { name: 'Aplemont' },
      decidedBy: { displayName: 'A. Roux' },
    });
    expect(account.reservations[0]?.email?.subject).toContain('réservation acceptée');
  });
});

describe('Q67 : une demande sans réponse expire (H164)', () => {
  it('le lendemain de son dernier jour : expirée, au journal sans auteur, et l’email', async () => {
    await request('N. Girard');
    const later = new MockStore(isoDate('2026-12-10'), () => new Date('2026-12-10T08:00:00.000Z'));
    later.restore(store.snapshot());
    const girard = later.dataset.users.find((u) => u.displayName === 'N. Girard');
    if (!girard) throw new Error('N. Girard');
    later.setUser(girard.id);
    const account = later.myAccount();
    const r = account.reservations[0];
    expect(r?.status).toBe('expired');
    expect(r?.history.at(-1)).toEqual({
      eventType: 'reservation_expired',
      occurredAt: '2026-12-10T08:00:00.000Z',
    });
    expect(r?.email?.subject).toContain('demande de réservation expirée');
    // Relire ne l'expire pas deux fois.
    expect(later.myAccount().reservations[0]?.history).toHaveLength(2);
  });

  it('le dernier jour, le responsable peut encore répondre', async () => {
    await request('N. Girard');
    const lastDay = new MockStore(isoDate('2026-12-09'), () => now);
    lastDay.restore(store.snapshot());
    const roux = lastDay.dataset.users.find((u) => u.displayName === 'A. Roux');
    if (!roux) throw new Error('A. Roux');
    lastDay.setUser(roux.id);
    expect(lastDay.reservationRequests().items).toHaveLength(1);
  });
});

describe('P11, étape 6 : le retrait rattache l’emprunt à la réservation (P5, H166)', () => {
  it('la réservation acceptée se propose au prêt, puis passe « retirée »', async () => {
    const r = PersonalReservationCreatedSchema.parse((await request('N. Girard')).json).reservation;
    asUser('A. Roux');
    await post(route(ROUTES.personalReservationDecision, { id: r.id }), {
      decision: 'approve',
      pickupSiteId: site('Louis Blanc'),
    });
    const found = BorrowerSearchResultSchema.parse(
      (await get(ROUTES.borrowers, { q: 'Girard' })).json,
    );
    expect(found.items[0]?.acceptedReservations).toEqual([
      expect.objectContaining({ id: r.id, pickupSiteName: 'Louis Blanc' }),
    ]);
    const helmet = store.dataset.equipment.find(
      (eq) =>
        eq.siteId === site('Louis Blanc') &&
        store.dataset.models.find((m) => m.id === eq.modelId)?.typeId === r.lines[0]?.typeId &&
        store.verdictOf(eq, 'personal').loanable,
    );
    if (!helmet) throw new Error('casque');
    const loan = await post(ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrowerOf('Nina Girard').id },
      lines: [{ equipmentId: helmet.id, accessMode: 'scan' }],
      dueOn: '2026-12-20',
      reservationId: r.id,
    });
    expect(loan.status).toBe(201);
    expect(LoanCreatedSchema.parse(loan.json).loan.reservationId).toBe(r.id);
    expect(store.dataset.reservations.find((x) => x.id === r.id)?.status).toBe('fulfilled');
  });

  it('une réservation d’un autre emprunteur ne se rattache pas', async () => {
    const r = PersonalReservationCreatedSchema.parse((await request('N. Girard')).json).reservation;
    asUser('A. Roux');
    await post(route(ROUTES.personalReservationDecision, { id: r.id }), {
      decision: 'approve',
      pickupSiteId: site('Louis Blanc'),
    });
    const helmet = store.dataset.equipment.find(
      (eq) => eq.siteId === site('Louis Blanc') && store.verdictOf(eq, 'personal').loanable,
    );
    const loan = await post(ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrowerOf('Léa Bernard').id },
      lines: [{ equipmentId: helmet?.id, accessMode: 'scan' }],
      dueOn: '2026-12-20',
      reservationId: r.id,
    });
    expect(loan.status).toBe(422);
    expect(code(loan.json)).toBe('loan.reservation_not_attachable');
  });
});

describe('Licence et cotisation, saisies par le trésorier (section 11, H160)', () => {
  const pay = (name: string, kind: 'licence' | 'contribution', paidOn = '2026-12-01') =>
    post(route(ROUTES.membershipPayments, { id: borrowerOf(name).id }), { kind, paidOn });

  it('la liste des adhérents et leur situation de l’exercice', async () => {
    asUser('B. Morel');
    const members = MembersSchema.parse((await get(ROUTES.members)).json);
    expect(members.fiscalYear).toBe(2026);
    const dumas = members.items.find((m) => m.lastName === 'Dumas');
    expect(dumas).toMatchObject({ account: 'active', membership: { adultConfirmed: true } });
    expect(dumas?.membership.licencePaidOn).toBeUndefined();
    expect(members.items.find((m) => m.lastName === 'Bernard')?.account).toBe('none');
  });

  it('la licence notée, P. Dumas peut réserver', async () => {
    asUser('B. Morel');
    const { status, json } = await pay('Pierre Dumas', 'licence');
    expect(status).toBe(201);
    const recorded = MembershipPaymentRecordedSchema.parse(json);
    expect(recorded.member.membership.licencePaidOn).toBe('2026-12-01');
    expect(recorded.recordedBy.displayName).toBe('B. Morel');
    expect((await request('P. Dumas')).status).toBe(201);
  });

  it('la cotisation notée, plus de rappel pour S. Vidal', async () => {
    asUser('B. Morel');
    expect((await pay('Samuel Vidal', 'contribution')).status).toBe(201);
    const created = PersonalReservationCreatedSchema.parse((await request('S. Vidal')).json);
    expect(created.notices).toEqual(['awaiting_approval']);
  });

  it.each([
    ['déjà enregistrée', 'Nina Girard', 'licence', '2026-12-01', 409, 'licence.already_recorded'],
    ['dans le futur', 'Pierre Dumas', 'licence', '2026-12-03', 422, 'licence.paid_in_future'],
    [
      'cotisation déjà enregistrée',
      'Nina Girard',
      'contribution',
      '2026-12-01',
      409,
      'participation.already_recorded',
    ],
  ] as const)('refusée : %s', async (_label, name, kind, paidOn, status, expected) => {
    asUser('B. Morel');
    const result = await pay(name, kind, paidOn);
    expect(result.status).toBe(status);
    expect(code(result.json)).toBe(expected);
  });

  it('décision du 08/12 : la cotisation d’un adhérent non majeur est refusée, sa licence non (H171)', async () => {
    asUser('B. Morel');
    const members = MembersSchema.parse((await get(ROUTES.members)).json);
    const henry = members.items.find((m) => m.lastName === 'Henry');
    expect(henry?.contributionRefusal).toBe('not_adult');
    expect(henry?.membership.contributionPaidOn).toBeUndefined();
    expect(members.items.find((m) => m.lastName === 'Girard')?.contributionRefusal).toBeUndefined();
    const before = store.dataset.participations.length;
    const refused = await pay('Louise Henry', 'contribution');
    expect(refused.status).toBe(422);
    expect(code(refused.json)).toBe('participation.not_adult');
    expect(ProblemSchema.parse(refused.json).detail).toMatch(/majorité de Louise Henry/);
    expect(store.dataset.participations).toHaveLength(before);
    // Au prêt perso (P5), la même participation : même refus.
    asUser('A. Roux');
    const atLoan = await post(
      route(ROUTES.borrowerParticipations, { id: borrowerOf('Louise Henry').id }),
      { paidOn: '2026-12-01' },
    );
    expect(atLoan.status).toBe(422);
    expect(code(atLoan.json)).toBe('participation.not_adult');
  });

  it.each([
    ['A. Leroy', 201],
    ['B. Morel', 201],
    ['A. Roux', 403],
    ['C. Martin', 403],
    ['N. Girard', 403],
  ] as const)('%s : %i (membership.write)', async (name, status) => {
    asUser(name);
    expect((await pay('Pierre Dumas', 'licence')).status).toBe(status);
  });
});

describe('L’inscription sur invitation (section 11, H159)', () => {
  async function invite(borrower?: string) {
    asUser('A. Leroy');
    const { status, json } = await post(ROUTES.invitations, {
      email: 'lea.bernard@exemple.invalid',
      ...(borrower ? { borrowerId: borrowerOf(borrower).id } : {}),
    });
    expect(status).toBe(201);
    return InvitationCreatedSchema.parse(json);
  }

  it('l’administrateur invite depuis la fiche ; l’email donne le lien', async () => {
    const created = await invite('Léa Bernard');
    expect(created.link).toBe(`/inscription/${created.invitation.token}`);
    expect(created.email.to).toBe('lea.bernard@exemple.invalid');
    expect(created.email.text).toContain(created.link);
    const opened = InvitationSchema.parse(
      (await get(route(ROUTES.invitation, { token: created.invitation.token }))).json,
    );
    expect(opened).toMatchObject({ status: 'pending', borrower: { firstName: 'Léa' } });
  });

  it('l’adhérent s’inscrit : un compte Adhérent relié à sa fiche, qui garde ses emprunts', async () => {
    const { invitation } = await invite('Léa Bernard');
    const qualifications = QualificationTypeListSchema.parse(
      (await get(ROUTES.qualificationTypes)).json,
    );
    const first = qualifications[0];
    if (!first) throw new Error('diplôme');
    const path = route(ROUTES.invitationAcceptance, { token: invitation.token });
    const body = {
      firstName: 'Léa',
      lastName: 'Bernard',
      adultConfirmed: true,
      qualificationIds: [first.id],
      password: 'grimpe-2026',
    };
    const { status, json } = await post(path, body);
    expect(status).toBe(201);
    const accepted = InvitationAcceptedSchema.parse(json);
    expect(accepted).toMatchObject({
      displayName: 'L. Bernard',
      borrowerId: borrowerOf('Léa Bernard').id,
    });
    store.setUser(accepted.userId);
    const me = MeSchema.parse((await get(ROUTES.me)).json);
    expect(me).toMatchObject({
      roles: ['member'],
      memberInterface: true,
      borrowerId: accepted.borrowerId,
    });
    const account = MyAccountSchema.parse((await get(ROUTES.myAccount)).json);
    expect(account.borrower?.qualifications).toEqual([first.name]);
    // Léa Bernard a un emprunt en cours dans le jeu fictif : il reste le sien.
    expect(account.loans.length).toBeGreaterThan(0);
    expect(store.profiles().some((p) => p.id === accepted.userId)).toBe(true);
    const again = await post(path, body);
    expect(again.status).toBe(409);
  });

  it('sans fiche : une fiche d’emprunteur est créée, majorité non confirmée si la case est vide', async () => {
    asUser('A. Leroy');
    const created = InvitationCreatedSchema.parse(
      (await post(ROUTES.invitations, { email: 'nouvel.adherent@exemple.invalid' })).json,
    );
    const accepted = InvitationAcceptedSchema.parse(
      (
        await post(route(ROUTES.invitationAcceptance, { token: created.invitation.token }), {
          firstName: 'Jules',
          lastName: 'Martel',
          adultConfirmed: false,
          qualificationIds: [],
          password: 'grimpe-2026',
        })
      ).json,
    );
    const borrower = store.dataset.borrowers.find((b) => b.id === accepted.borrowerId);
    expect(borrower).toMatchObject({
      firstName: 'Jules',
      lastName: 'Martel',
      email: 'nouvel.adherent@exemple.invalid',
      userId: accepted.userId,
    });
    expect(borrower?.adultConfirmedOn).toBeUndefined();
  });

  it.each([
    ['le trésorier ne gère pas les comptes', 'B. Morel', undefined, 403],
    ['une adresse déjà prise par un compte', 'A. Leroy', 'nina.girard@exemple.invalid', 409],
  ] as const)('refusée : %s', async (_label, who, email, status) => {
    asUser(who);
    const result = await post(ROUTES.invitations, { email: email ?? 'x@exemple.invalid' });
    expect(result.status).toBe(status);
  });

  it('un mot de passe trop court est refusé', async () => {
    const { invitation } = await invite();
    const result = await post(route(ROUTES.invitationAcceptance, { token: invitation.token }), {
      firstName: 'Léa',
      lastName: 'Bernard',
      adultConfirmed: true,
      qualificationIds: [],
      password: 'court',
    });
    expect(result.status).toBe(400);
  });
});

describe('Décision du 08/12 : l’historique d’emprunt (H172)', () => {
  it('la fiche d’un emprunteur : ses emprunts en cours et passés, le plus récent d’abord', async () => {
    asUser('A. Roux');
    // L'emprunteur du jeu qui a le plus d'emprunts, dont au moins un rendu.
    const count = (id: string) => store.dataset.loans.filter((l) => l.borrowerId === id).length;
    const borrower = store.dataset.borrowers
      .filter((b) =>
        store.dataset.loans.some((l) => l.borrowerId === b.id && l.status === 'closed'),
      )
      .toSorted((a, b) => count(b.id) - count(a.id))[0];
    if (!borrower) throw new Error('emprunteur');
    const history = BorrowerLoansSchema.parse(
      (await get(route(ROUTES.borrowerLoans, { id: borrower.id }))).json,
    ).items;
    const loans = store.dataset.loans.filter((l) => l.borrowerId === borrower.id);
    expect(history).toHaveLength(loans.length);
    expect(history.some((l) => l.status === 'closed')).toBe(true);
    const dates = history.map((l) => l.loanedOn);
    expect(dates).toEqual(dates.toSorted().reverse());
    for (const l of history) {
      // Rendu : le jour du dernier retour ; en cours : pas de date de rendu.
      if (l.status === 'closed') {
        expect(l.returnedOn).toBe(
          l.items
            .map((i) => i.returnedOn ?? '')
            .sort()
            .at(-1),
        );
      } else {
        expect(l.returnedOn).toBeUndefined();
        expect(l.items.some((i) => i.returnedOn === undefined)).toBe(true);
      }
    }
  });

  it('Mon compte d’un adhérent : le même historique, le sien', async () => {
    asUser('N. Girard');
    const account = MyAccountSchema.parse((await get(ROUTES.myAccount)).json);
    const own = store.dataset.loans.filter((l) => l.borrowerId === account.borrower?.id);
    expect(account.loans.map((l) => l.loanId).sort()).toEqual(own.map((l) => l.id).sort());
  });

  it.each([
    ['A. Roux', 200],
    ['B. Morel', 200],
    ['M. Garnier', 200],
    ['N. Girard', 403],
  ] as const)('la fiche d’un emprunteur : %s, %i (borrower.read)', async (name, status) => {
    asUser(name);
    const result = await get(route(ROUTES.borrowerLoans, { id: borrowerOf('Léa Bernard').id }));
    expect(result.status).toBe(status);
  });
});

describe('Décision du 08/12 : l’onglet Sorties, officielles et perso (H174)', () => {
  const personal = (json: unknown) =>
    OutingsSchema.parse(json).items.flatMap((e) => (e.kind === 'personal' ? [e] : []));

  it('une demande, puis acceptée : dans la liste, avec son état et son matériel', async () => {
    const { json } = await request('N. Girard');
    const id = PersonalReservationCreatedSchema.parse(json).reservation.id;
    asUser('A. Roux');
    const listed = await get(ROUTES.outings);
    const entry = personal(listed.json).find((e) => e.reservation.id === id);
    expect(entry).toMatchObject({ toApprove: true, reservation: { status: 'requested' } });
    expect(entry?.reservation.borrower.displayName).toBe('Nina Girard');
    expect(OutingsSchema.parse(listed.json).toApprove).toBe(1);
    const decided = await post(route(ROUTES.personalReservationDecision, { id }), {
      decision: 'approve',
      pickupSiteId: site('Louis Blanc'),
    });
    expect(decided.status).toBe(200);
    const after = await get(ROUTES.outings);
    expect(personal(after.json).find((e) => e.reservation.id === id)).toMatchObject({
      toApprove: false,
      reservation: { status: 'approved', pickupSite: { name: 'Louis Blanc' } },
    });
    expect(OutingsSchema.parse(after.json).toApprove).toBe(0);
  });

  it('la liste suit le premier jour, officielles et perso mêlées', async () => {
    await request('N. Girard');
    asUser('A. Roux');
    const items = OutingsSchema.parse((await get(ROUTES.outings)).json).items;
    const starts = items.map((e) =>
      e.kind === 'official' ? e.outing.startOn : e.reservation.startOn,
    );
    expect(starts).toEqual(starts.toSorted());
    expect(items.some((e) => e.kind === 'official')).toBe(true);
    expect(items.some((e) => e.kind === 'personal')).toBe(true);
  });

  it('sans reservation.approve : rien à accepter, et pas de nombre', async () => {
    await request('N. Girard');
    asUser('C. Martin');
    const outings = OutingsSchema.parse((await get(ROUTES.outings)).json);
    expect(outings.toApprove).toBeUndefined();
    expect(personal(outings).every((e) => !e.toApprove)).toBe(true);
    expect(personal(outings).length).toBeGreaterThan(0);
  });

  it('sans borrower.read : seulement ses propres sorties perso (minimisation)', async () => {
    await request('S. Vidal');
    await request('N. Girard');
    const entries = personal((await get(ROUTES.outings)).json);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.reservation.borrower.displayName).toBe('Nina Girard');
  });
});

/** Un équipement prêtable en perso à Louis Blanc. */
const loanableAtLouisBlanc = () => {
  const eq = store.dataset.equipment.find(
    (e) => e.siteId === site('Louis Blanc') && store.verdictOf(e, 'personal').loanable,
  );
  if (!eq) throw new Error('prêtable');
  return eq;
};

describe('Décision du 08/12 (Q76) : un mineur n’emprunte pas pour une sortie perso', () => {
  it('POST /loans refuse L. Henry, sans rien écrire', async () => {
    asUser('A. Roux');
    const eq = loanableAtLouisBlanc();
    const loans = store.dataset.loans.length;
    const refused = await post(ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrowerOf('Louise Henry').id },
      lines: [{ equipmentId: eq.id, accessMode: 'scan' }],
      dueOn: '2026-12-05',
    });
    expect(refused.status).toBe(422);
    expect(code(refused.json)).toBe('loan.borrower_not_adult');
    expect(ProblemSchema.parse(refused.json).detail).toMatch(/majorité de Louise Henry/);
    expect(store.dataset.loans).toHaveLength(loans);
    expect(store.verdictOf(eq, 'personal').loanable).toBe(true);
  });

  it('un majeur emprunte, et un emprunteur créé au prêt aussi', async () => {
    asUser('A. Roux');
    for (const borrower of [
      { mode: 'existing', id: borrowerOf('Nina Girard').id },
      { mode: 'new', firstName: 'Paul', lastName: 'Nouveau' },
    ]) {
      const loan = await post(ROUTES.loans, {
        kind: 'personal',
        borrower,
        lines: [{ equipmentId: loanableAtLouisBlanc().id, accessMode: 'scan' }],
        dueOn: '2026-12-05',
      });
      expect(loan.status).toBe(201);
    }
  });

  it('la recherche le dit à l’écran, et se fait aussi par identifiant', async () => {
    asUser('A. Roux');
    const henry = BorrowerSearchResultSchema.parse(
      (await get(ROUTES.borrowers, { q: 'Henry' })).json,
    );
    expect(henry.items.map((b) => b.personalLoanRefusal)).toEqual(['not_adult']);
    const girard = BorrowerSearchResultSchema.parse(
      (await get(ROUTES.borrowers, { id: borrowerOf('Nina Girard').id })).json,
    );
    expect(girard.items).toHaveLength(1);
    expect(girard.items[0]).toMatchObject({ lastName: 'Girard' });
    expect(girard.items[0]?.personalLoanRefusal).toBeUndefined();
  });
});

describe('Q78 : la fiche d’une sortie perso (GET /personal-reservations/{id})', () => {
  const fiche = (id: string) => get(route(ROUTES.personalReservation, { id }));

  it('le responsable du matériel la lit, avec son état, puis acceptée', async () => {
    const { json } = await request('N. Girard');
    const id = PersonalReservationCreatedSchema.parse(json).reservation.id;
    asUser('A. Roux');
    const requested = await fiche(id);
    expect(requested.status).toBe(200);
    expect(PersonalReservationSchema.parse(requested.json)).toMatchObject({
      status: 'requested',
      borrower: { displayName: 'Nina Girard' },
      outingPlace: 'Calanques de Marseille',
      requestedSite: { name: 'Louis Blanc' },
    });
    await post(route(ROUTES.personalReservationDecision, { id }), {
      decision: 'refuse',
      reason: 'Casques en révision',
    });
    expect(PersonalReservationSchema.parse((await fiche(id)).json)).toMatchObject({
      status: 'refused',
      refusalReason: 'Casques en révision',
    });
  });

  it('sans borrower.read : la sienne seulement ; une autre n’existe pas pour lui', async () => {
    const { json } = await request('N. Girard');
    const id = PersonalReservationCreatedSchema.parse(json).reservation.id;
    expect((await fiche(id)).status).toBe(200);
    asUser('S. Vidal');
    const other = await fiche(id);
    expect(other.status).toBe(404);
    expect(code(other.json)).toBe('reservation.not_found');
    asUser('A. Roux');
    expect((await fiche('inconnue')).status).toBe(404);
  });
});

describe('Correction du 08/12 : la liste des contrôles à faire demande une habilitation EPI', () => {
  it.each([
    // profil → statut, code du refus
    ['A. Roux', 200, undefined],
    ['B. Morel', 403, 'inspection.not_qualified'],
    ['J. Durand', 403, 'auth.forbidden'],
  ] as const)('%s : %s', async (profile, status, refusal) => {
    asUser(profile);
    const me = MeSchema.parse((await get(ROUTES.me)).json);
    const due = await get(ROUTES.inspectionsDue);
    expect(due.status).toBe(status);
    expect(me.inspectionQueue).toBe(status === 200);
    if (refusal) expect(code(due.json)).toBe(refusal);
  });
});
