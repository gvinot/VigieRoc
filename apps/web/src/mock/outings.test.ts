/**
 * P3 · Préparer une sortie officielle, P4 · Remettre le matériel : la sortie et sa validation
 * (RM-19), la disponibilité et la réservation (RM-16, RM-27), la remise scannée (RM-03, RM-17),
 * l'emprunt rattaché à la sortie (RM-19), la remise incomplète (Q41), le récapitulatif au
 * responsable de sortie (phase B, section 8) et la clé d'idempotence. Tests par tables de cas,
 * sur S8 : la Sortie falaise, du 06/12 au 07/12, avec 6 cordes et 24 dégaines réservées à
 * Aplemont.
 */
import {
  AvailabilitySchema,
  HandoverPreviewSchema,
  IDEMPOTENCY_KEY_HEADER,
  LoanRefusedProblemSchema,
  OfficialLoanCreatedSchema,
  OutingSchema,
  OutingsSchema,
  ProblemSchema,
  ROUTES,
  ReservationCreatedSchema,
  ReservedQuantitiesSchema,
  ScanResponseSchema,
  route,
  type Outings,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T15:20:00.000Z');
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

// --- Données fictives ------------------------------------------------------------------------

/** S8 : la Sortie falaise, validée par M. Garnier, du 06/12 au 07/12. */
const falaise = () => {
  const id = store.dataset.scenarios.S8.outingIds?.[0];
  const outing = store.dataset.outings.find((o) => o.id === id);
  if (!outing) throw new Error('S8');
  return outing;
};
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s.id;
};
const type = (code: string) => {
  const t = store.dataset.types.find((x) => x.code === code);
  if (!t) throw new Error(code);
  return t.id;
};
function borrowerId(name: string): string {
  const b = store.dataset.borrowers.find((x) => `${x.firstName} ${x.lastName}` === name);
  if (!b) throw new Error(name);
  return b.id;
}
function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

/** Les équipements d'un type sur un site, prêtables ou non pour une sortie officielle. */
function units(typeCode: string, siteName: string, loanable: boolean): string[] {
  const d = store.dataset;
  return d.equipment
    .filter((eq) => eq.parentEquipmentId === undefined && eq.siteId === site(siteName))
    .filter((eq) => d.models.find((m) => m.id === eq.modelId)?.typeId === type(typeCode))
    .filter((eq) => store.verdictOf(eq, 'official_outing').loanable === loanable)
    .map((eq) => eq.internalCode)
    .sort();
}
const equipmentId = (code: string) => {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq.id;
};

let keyCounter = 0;
const newKey = () => `01938bbb-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(path: string, body: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  const json: unknown = await response.json();
  if (response.status >= 400) {
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  }
  return { status: response.status, json };
}
async function get(path: string) {
  const response = await fetch(`${BASE}${path}`);
  return { status: response.status, json: (await response.json()) as unknown };
}

const outingBody = (over: Record<string, unknown> = {}) => ({
  title: 'Sortie grandes voies',
  startOn: '2026-12-06',
  endOn: '2026-12-07',
  place: 'Falaise (lieu de démonstration)',
  leaderBorrowerId: borrowerId('Paul Lemoine'),
  approval: { approvedByName: 'M. Garnier', approvedOn: '2026-11-25' },
  ...over,
});

async function createOuting(over: Record<string, unknown> = {}) {
  const { status, json } = await post(ROUTES.outings, outingBody(over));
  expect(status).toBe(201);
  return OutingSchema.parse((json as { outing: unknown }).outing);
}

const line = (typeCode: string, siteName: string, quantity: number) => ({
  typeId: type(typeCode),
  siteId: site(siteName),
  quantity,
});

function loanBody(spec: {
  outingId?: string;
  codes: readonly string[];
  pickedUpByName?: string;
  dueOn?: string;
  returnPlace?: { siteId: string; locationId?: string };
}) {
  return {
    kind: 'official_outing',
    outingId: spec.outingId ?? falaise().id,
    lines: spec.codes.map((c) => ({ equipmentId: equipmentId(c), accessMode: 'scan' })),
    ...(spec.pickedUpByName ? { pickedUpByName: spec.pickedUpByName } : {}),
    ...(spec.dueOn ? { dueOn: spec.dueOn } : {}),
    ...(spec.returnPlace ? { returnPlace: spec.returnPlace } : {}),
  };
}

/** Ce que les écritures laissent : un refus ne doit rien écrire. */
function counts() {
  const d = store.dataset;
  return {
    outings: d.outings.length,
    reservations: d.reservations.length,
    loans: d.loans.length,
    events: d.events.length,
    outbox: store.outbox.length,
  };
}

// --- La sortie (P3, étape 1) -------------------------------------------------------------------

describe('P3, étape 1 : créer une sortie, avec sa validation par le président (RM-19)', () => {
  it('la sortie est créée, avec qui l’a créée et quand', async () => {
    const outing = await createOuting();
    expect(outing).toMatchObject({
      title: 'Sortie grandes voies',
      startOn: '2026-12-06',
      endOn: '2026-12-07',
      leader: { displayName: 'P. Lemoine', hasEmail: true },
      approval: { approvedByName: 'M. Garnier', approvedOn: '2026-11-25' },
      status: 'approved',
      createdBy: { displayName: 'A. Roux' },
      createdAt: now.toISOString(),
      reservations: [],
    });
  });

  it('sans validation, la sortie attend ; la validation se note ensuite', async () => {
    const outing = await createOuting({ approval: undefined });
    expect(outing.status).toBe('planned');
    expect(outing.approval).toBeUndefined();

    const path = route(ROUTES.outingApproval, { id: outing.id });
    const body = { approvedByName: 'M. Garnier', approvedOn: '2026-12-02' };
    const approved = await post(path, body);
    expect(approved.status).toBe(200);
    expect(OutingSchema.parse((approved.json as { outing: unknown }).outing)).toMatchObject({
      status: 'approved',
      // Validé le 07/12 (H145) : la validation notée garde qui l'a notée.
      approval: {
        ...body,
        kind: 'noted',
        notedBy: { displayName: 'A. Roux' },
        notedAt: now.toISOString(),
      },
    });
    // Déjà validée : rien à noter.
    const again = await post(path, body);
    expect(again.status).toBe(409);
    expect(ProblemSchema.parse(again.json).code).toBe('outing.already_approved');
  });

  it('validé le 07/12 : le président valide lui-même la sortie en attente (H145)', async () => {
    const outing = await createOuting({ approval: undefined });
    const path = route(ROUTES.outingPresidentApproval, { id: outing.id });
    // Ni l'encadrant ni le responsable du matériel ne valident à la place du président…
    for (const name of ['C. Martin', 'A. Roux', 'A. Leroy']) {
      asUser(name);
      expect((await post(path, {})).status).toBe(403);
    }
    // … et le président ne « note » pas : il valide.
    asUser('M. Garnier');
    const noted = await post(route(ROUTES.outingApproval, { id: outing.id }), {
      approvedByName: 'M. Garnier',
      approvedOn: '2026-12-02',
    });
    expect(noted.status).toBe(403);
    const approved = await post(path, {});
    expect(approved.status).toBe(200);
    const president = store.dataset.users.find((u) => u.displayName === 'M. Garnier');
    expect(OutingSchema.parse((approved.json as { outing: unknown }).outing)).toMatchObject({
      status: 'approved',
      approval: {
        kind: 'president',
        approvedByName: 'M. Garnier',
        approvedOn: today,
        approvedBy: { id: president?.id, displayName: 'M. Garnier' },
      },
    });
    expect((await post(path, {})).status).toBe(409);
  });

  it('audit du 12/12 : le filtre « À accepter » du président, la sortie officielle à valider', async () => {
    const outing = await createOuting({ approval: undefined });
    const listed = async () => OutingsSchema.parse((await get(ROUTES.outings)).json);
    const entryOf = (outings: Outings) =>
      outings.items.find((e) => e.kind === 'official' && e.outing.id === outing.id);

    // Le président (`outing.approve`) : la sortie est à valider, et comptée ; une demande perso
    // n'est pas pour lui (`reservation.approve`).
    asUser('M. Garnier');
    const before = await listed();
    expect(entryOf(before)).toMatchObject({ toApprove: true });
    expect(before.toApprove).toBe(1);
    expect(before.items.filter((e) => e.toApprove).every((e) => e.kind === 'official')).toBe(true);

    // Le responsable du matériel ne la valide pas : elle n'est pas dans son filtre.
    asUser('A. Roux');
    const manager = await listed();
    expect(entryOf(manager)).toMatchObject({ toApprove: false });
    expect(manager.toApprove).toBe(manager.items.filter((e) => e.toApprove).length);
    expect(manager.items.filter((e) => e.toApprove).every((e) => e.kind === 'personal')).toBe(true);

    // Validée comme depuis sa fiche (H145) : elle quitte le filtre.
    asUser('M. Garnier');
    const path = route(ROUTES.outingPresidentApproval, { id: outing.id });
    expect((await post(path, {})).status).toBe(200);
    const after = await listed();
    expect(entryOf(after)).toMatchObject({ toApprove: false });
    expect(after.toApprove).toBe(0);
  });

  it('sans outing.approve ni reservation.approve : pas de filtre « À accepter »', async () => {
    await createOuting({ approval: undefined });
    asUser('C. Martin');
    const outings = OutingsSchema.parse((await get(ROUTES.outings)).json);
    expect(outings.toApprove).toBeUndefined();
    expect(outings.items.every((e) => !e.toApprove)).toBe(true);
  });

  it('le jeu fictif : la sortie falaise validée par le président, les autres notées', async () => {
    const outings = OutingsSchema.parse((await get(ROUTES.outings)).json);
    const kinds = Object.fromEntries(
      outings.items.flatMap((e) =>
        e.kind === 'official' ? [[e.outing.title, e.outing.approval?.kind]] : [],
      ),
    );
    expect(kinds).toMatchObject({ 'Sortie falaise': 'president', 'Sortie initiation': 'noted' });
  });

  it.each([
    ['fin avant le début', { endOn: '2026-12-05' }, 422, 'outing.end_before_start'],
    // H123 : une sortie déjà finie se perdrait, la file ne montre que les sorties à venir.
    [
      'sortie déjà finie',
      { startOn: '2026-11-30', endOn: '2026-12-01' },
      422,
      'outing.already_ended',
    ],
    // H49 : la validation se note une fois donnée.
    [
      'validation datée de demain',
      { approval: { approvedByName: 'M. Garnier', approvedOn: '2026-12-03' } },
      422,
      'outing.approval_in_future',
    ],
    [
      'responsable inconnu',
      { leaderBorrowerId: '01938aaa-0000-7000-8000-000000000000' },
      404,
      'borrower.not_found',
    ],
    ['sans lieu', { place: ' ' }, 400, 'request.invalid'],
  ])('refus : %s', async (_label, over, status, code) => {
    const before = counts();
    const { status: got, json } = await post(ROUTES.outings, outingBody(over));
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });

  it('un lecteur ne crée pas de sortie', async () => {
    asUser('J. Durand');
    const { status, json } = await post(ROUTES.outings, outingBody());
    expect(status).toBe(403);
    expect(ProblemSchema.parse(json).code).toBe('auth.forbidden');
  });

  it('GET /outings : les sorties qui ne sont pas finies, la plus proche d’abord', async () => {
    await createOuting({ title: 'Sortie bloc', startOn: '2026-12-12', endOn: '2026-12-13' });
    const { json } = await get(ROUTES.outings);
    const titles = OutingsSchema.parse(json).items.flatMap((e) =>
      e.kind === 'official' ? [e.outing.title] : [],
    );
    // Les sorties raquettes et couenne sont passées ; la sortie initiation est du 09/12 (H114).
    // Décision du 12/12 : la sortie couenne reste, son matériel n'est pas rendu.
    expect(titles).toEqual([
      'Sortie couenne',
      'Sortie falaise',
      'Sortie initiation',
      'Sortie bloc',
    ]);
  });

  it('S8 : la Sortie falaise et sa réservation', async () => {
    const { json } = await get(route(ROUTES.outing, { id: falaise().id }));
    const outing = OutingSchema.parse(json);
    expect(outing).toMatchObject({
      title: 'Sortie falaise',
      status: 'approved',
      approval: { approvedByName: 'M. Garnier' },
      reservedBy: { displayName: 'A. Roux' },
    });
    expect(outing.reservations.map((r) => [r.typeName, r.siteName, r.quantity, r.missing])).toEqual(
      [
        ['Corde à simple', 'Aplemont', 6, 0],
        ['Dégaine', 'Aplemont', 24, 0],
      ],
    );
    // Rien n'est remis : l'avancement est la réservation, sans manque noté.
    expect(outing.handovers).toEqual([]);
    expect(outing.progress.map((p) => [p.typeName, p.reserved, p.handedOver, p.missing])).toEqual([
      ['Corde à simple', 6, 0, 6],
      ['Dégaine', 24, 0, 24],
    ]);
    expect(outing.shortages).toEqual([]);
  });
});

// --- Disponibilité et réservation (P3, étapes 2 à 4) ---------------------------------------------

describe('Chevauchement de deux sorties : la disponibilité déduit les réservations (RM-16, RM-27)', () => {
  async function availability(startOn: string, endOn: string, outingId?: string) {
    const params = new URLSearchParams({ startOn, endOn, ...(outingId ? { outingId } : {}) });
    const { status, json } = await get(`${ROUTES.availability}?${params.toString()}`);
    expect(status).toBe(200);
    const items = AvailabilitySchema.parse(json).items;
    const at = (typeCode: string, siteName: string) =>
      items.find((i) => i.typeId === type(typeCode) && i.siteId === site(siteName));
    return { items, at };
  }

  // À Aplemont : 8 cordes et 24 dégaines prêtables ; la falaise en réserve 6 et 24.
  it.each([
    ['la même période que la falaise', '2026-12-06', '2026-12-07', 2, 0],
    ['un jour en commun, le 07/12', '2026-12-07', '2026-12-08', 2, 0],
    ['un jour en commun, le 06/12', '2026-12-04', '2026-12-06', 2, 0],
    ['après la falaise', '2026-12-08', '2026-12-09', 8, 24],
    ['avant la falaise', '2026-12-03', '2026-12-05', 8, 24],
  ])('%s : %i cordes et %i dégaines disponibles', async (_l, startOn, endOn, cor, deg) => {
    const { at } = await availability(startOn, endOn);
    expect(at('COR', 'Aplemont')).toMatchObject({ loanable: 8, reserved: 8 - cor, available: cor });
    expect(at('DEG', 'Aplemont')?.available).toBe(deg);
    // Louis Blanc n'a rien de réservé sur la période.
    expect(at('COR', 'Louis Blanc')).toMatchObject({ reserved: 0 });
  });

  it('la falaise ne se déduit pas d’elle-même', async () => {
    const { at } = await availability('2026-12-06', '2026-12-07', falaise().id);
    expect(at('COR', 'Aplemont')).toMatchObject({ loanable: 8, reserved: 0, available: 8 });
  });

  it('décision du club du 06/12 : seuls Aplemont et Louis Blanc, les sites qui prêtent (H119)', async () => {
    const { items } = await availability('2026-12-06', '2026-12-07');
    expect([...new Set(items.map((i) => i.siteName))]).toEqual(['Aplemont', 'Louis Blanc']);
  });

  it('RM-17, RM-28 : seuls les types qu’une sortie officielle peut emprunter', async () => {
    const { items } = await availability('2026-12-06', '2026-12-07');
    const names = new Set(items.map((i) => i.typeName));
    expect(names).toContain('Baudrier');
    expect(names).not.toContain('Mousqueton');
    expect(names).not.toContain('Sangle de dégaine');
  });

  it('une deuxième sortie réservée se déduit à son tour', async () => {
    const bloc = await createOuting({
      title: 'Sortie bloc',
      startOn: '2026-12-07',
      endOn: '2026-12-08',
    });
    const reserved = await post(ROUTES.reservations, {
      outingId: bloc.id,
      lines: [line('COR', 'Aplemont', 2)],
    });
    expect(reserved.status).toBe(201);
    // Le 07/12 chevauche la falaise (6) et le bloc (2) ; le 08/12, le bloc seul.
    expect((await availability('2026-12-07', '2026-12-07')).at('COR', 'Aplemont')?.available).toBe(
      0,
    );
    expect((await availability('2026-12-08', '2026-12-08')).at('COR', 'Aplemont')?.available).toBe(
      6,
    );
  });

  it('refus : une période qui finit avant de commencer', async () => {
    const { status, json } = await get(
      `${ROUTES.availability}?startOn=2026-12-07&endOn=2026-12-06`,
    );
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('outing.end_before_start');
  });
});

describe('Réservation avec manque : enregistrée, les manques signalés (P3, étape 3)', () => {
  it.each([
    [
      'sur la période de la falaise : il manque 2 cordes',
      [line('COR', 'Aplemont', 4), line('BAU', 'Aplemont', 6)],
      [['Corde à simple', 'Aplemont', 4, 2, 2]],
      // Ailleurs, dans l'ordre du registre : depuis le 06/12, seuls les sites qui prêtent (H119).
      [['Louis Blanc', 1]],
    ],
    [
      'toutes les dégaines sont réservées par la falaise',
      [line('DEG', 'Aplemont', 3)],
      [['Dégaine', 'Aplemont', 3, 0, 3]],
      [['Louis Blanc', 2]],
    ],
    ['sans manque', [line('BAU', 'Aplemont', 6), line('CAS', 'Aplemont', 5)], [], []],
  ])('%s', async (_label, lines, expected, elsewhere) => {
    const outing = await createOuting();
    const { status, json } = await post(ROUTES.reservations, { outingId: outing.id, lines });
    expect(status).toBe(201);
    const result = ReservationCreatedSchema.parse(json);
    expect(
      result.shortages.map((s) => [s.typeName, s.siteName, s.requested, s.available, s.missing]),
    ).toEqual(expected);
    expect(
      result.shortages.flatMap((s) => s.elsewhere.map((e) => [e.siteName, e.available])),
    ).toEqual(elsewhere);
    // La réservation garde la quantité demandée et note ce qui manquait (Q41).
    expect(result.outing.reservations.map((r) => r.quantity)).toEqual(lines.map((l) => l.quantity));
    expect(result.outing.reservations.reduce((n, r) => n + r.missing, 0)).toBe(
      expected.reduce((n, e) => n + Number(e[4]), 0),
    );
    expect(result.outing).toMatchObject({ reservedBy: { displayName: 'A. Roux' } });
  });

  it('phase B, section 8 : le récapitulatif au responsable de sortie, dans la boîte d’envoi', async () => {
    const outing = await createOuting();
    const { json } = await post(ROUTES.reservations, {
      outingId: outing.id,
      lines: [line('COR', 'Aplemont', 4), line('BAU', 'Aplemont', 6)],
    });
    const { email } = ReservationCreatedSchema.parse(json);
    expect(email).toMatchObject({
      to: 'paul.lemoine@exemple.invalid',
      items: [
        { quantity: 4, designation: 'Corde à simple, Aplemont (il en manque 2)' },
        { quantity: 6, designation: 'Baudrier, Aplemont' },
      ],
    });
    expect(email?.text).toContain('Sortie grandes voies');
    expect(email?.text).toContain('du 06/12/2026 au 07/12/2026');
    expect(store.outbox.at(-1)).toMatchObject({ to: 'paul.lemoine@exemple.invalid' });
  });

  it('sans email connu, rien ne part', async () => {
    const outing = await createOuting({ leaderBorrowerId: borrowerId('Inès Robin') });
    const before = store.outbox.length;
    const { json } = await post(ROUTES.reservations, {
      outingId: outing.id,
      lines: [line('BAU', 'Aplemont', 2)],
    });
    expect(ReservationCreatedSchema.parse(json).email).toBeNull();
    expect(store.outbox.length).toBe(before);
  });

  it.each([
    [
      'la falaise a déjà sa réservation',
      () => falaise().id,
      [line('BAU', 'Aplemont', 2)],
      409,
      'reservation.already_made',
    ],
    [
      'un type qu’une sortie officielle n’emprunte pas',
      undefined,
      [line('MOU', 'Aplemont', 1)],
      422,
      'reservation.type_not_loanable',
    ],
    // Décision du club du 06/12 : un site qui ne prête pas ne se réserve pas (H119).
    [
      'un site qui ne prête pas',
      undefined,
      [line('BAU', 'Aplemont', 1), line('COR', 'Gonneville-la-Mallet', 1)],
      422,
      'reservation.site_not_lending',
    ],
    [
      'une sortie inconnue',
      () => '01938aaa-0000-7000-8000-000000000000',
      [line('BAU', 'Aplemont', 1)],
      404,
      'outing.not_found',
    ],
    ['une quantité nulle', undefined, [line('BAU', 'Aplemont', 0)], 400, 'request.invalid'],
  ])('refus : %s', async (_label, outingId, lines, status, code) => {
    const id = outingId ? outingId() : (await createOuting()).id;
    const before = counts();
    const { status: got, json } = await post(ROUTES.reservations, { outingId: id, lines });
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });
});

// --- La remise (P4) ------------------------------------------------------------------------------

async function preview(codes: readonly string[], outingId = falaise().id) {
  const { status, json } = await post(
    route(ROUTES.outingHandoverPreview, { id: outingId }),
    { codes },
    null,
  );
  expect(status).toBe(200);
  return HandoverPreviewSchema.parse(json);
}

describe('Équipement refusé : le verdict pour une sortie officielle et le reste disponible', () => {
  it.each([
    // scannés avant, site du refusé, unités prêtables qui restent
    ['rien de scanné avant, à Aplemont', 0, 'Aplemont', 24],
    ['3 dégaines scannées avant, à Aplemont', 3, 'Aplemont', 21],
    ['24 dégaines scannées avant : plus aucune', 24, 'Aplemont', 0],
    ['une dégaine de Louis Blanc', 0, 'Louis Blanc', 2],
  ])('%s', async (_label, before, siteName, remaining) => {
    const refused = units('DEG', siteName, false)[0];
    if (!refused) throw new Error(siteName);
    const accepted = units('DEG', 'Aplemont', true).slice(0, before);
    const result = await preview([...accepted, refused]);
    const item = result.items.at(-1);
    expect(item).toMatchObject({ code: refused, typeName: 'Dégaine', siteName });
    expect(item?.verdict.loanable).toBe(false);
    // Le verdict est celui d'evaluateVerdict pour une sortie officielle.
    expect(item?.verdict).toEqual(
      store.verdictOf(store.equipmentById(equipmentId(refused)), 'official_outing'),
    );
    expect(item?.remainingOnSite).toBe(remaining);
    expect(
      result.items.slice(0, -1).every((i) => i.verdict.loanable && i.remainingOnSite === undefined),
    ).toBe(true);
    expect(result.accepted).toBe(before);
  });

  it('décision du 06/12, confirmée le 07/12 : un équipement d’un site qui ne prête pas est refusé', async () => {
    const eq = store.dataset.equipment.find(
      (e) =>
        e.siteId === site('Gonneville-la-Mallet') &&
        store.verdictOf(e).usable &&
        e.availability === 'available',
    );
    if (!eq) throw new Error('Gonneville-la-Mallet');
    const result = await preview([eq.internalCode]);
    expect(result.items[0]?.verdict).toMatchObject({
      title: 'usable',
      usable: true,
      loanable: false,
      loanBlockers: [{ kind: 'site_not_lending' }],
    });
  });

  it('RM-17 : une sortie officielle emprunte aussi un type « sortie perso autorisée » (H4)', async () => {
    const harness = units('BAU', 'Aplemont', true)[0] ?? '';
    const result = await preview([harness]);
    expect(result.items[0]?.verdict.loanable).toBe(true);
  });

  it('un code inconnu est refusé, comme au scan', async () => {
    const { status, json } = await post(
      route(ROUTES.outingHandoverPreview, { id: falaise().id }),
      { codes: ['COR-09999'] },
      null,
    );
    expect(status).toBe(404);
    expect(ProblemSchema.parse(json).code).toBe('scan.unknown_code');
  });

  it('l’emprunt refuse un équipement non prêtable, avec son verdict, et n’écrit rien', async () => {
    const refused = units('DEG', 'Aplemont', false)[0] ?? '';
    const ok = units('COR', 'Aplemont', true).slice(0, 2);
    const before = counts();
    const { status, json } = await post(ROUTES.loans, loanBody({ codes: [...ok, refused] }));
    expect(status).toBe(422);
    const problem = LoanRefusedProblemSchema.parse(json);
    expect(problem.code).toBe('loan.not_loanable');
    expect(problem.lines.map((l) => l.code)).toEqual([refused]);
    expect(counts()).toEqual(before);
  });
});

describe('Remise complète et remise incomplète (P4, Q41)', () => {
  const cords = () => units('COR', 'Aplemont', true).slice(0, 6);
  const quickdraws = (n: number) => units('DEG', 'Aplemont', true).slice(0, n);

  it.each([
    ['remise complète', 6, 24, [], 30],
    ['remise incomplète : 2 dégaines manquent', 6, 22, [['Dégaine', 2]], 28],
    [
      'remise incomplète : 1 corde et 4 dégaines manquent',
      5,
      20,
      [
        ['Corde à simple', 1],
        ['Dégaine', 4],
      ],
      25,
    ],
  ])('%s', async (_label, cor, deg, shortages, count) => {
    const codes = [...cords().slice(0, cor), ...quickdraws(deg)];
    const progress = await preview(codes);
    expect(progress.progress.map((p) => [p.typeName, p.reserved, p.handedOver, p.missing])).toEqual(
      [
        ['Corde à simple', 6, cor, 6 - cor],
        ['Dégaine', 24, deg, 24 - deg],
      ],
    );
    expect(progress).toMatchObject({ reserved: 30, accepted: count });

    const { status, json } = await post(ROUTES.loans, loanBody({ codes }));
    expect(status).toBe(201);
    const result = OfficialLoanCreatedSchema.parse(json);
    // RM-19 : l'emprunt est rattaché à la sortie, au nom du responsable de sortie.
    expect(result.loan).toMatchObject({
      kind: 'official_outing',
      outingId: falaise().id,
      borrowerId: borrowerId('Paul Lemoine'),
      handedOverBy: { displayName: 'A. Roux' },
      loanedOn: today,
      // P4, étape 5 : la fin de la sortie comme date de retour.
      dueOn: '2026-12-07',
    });
    expect(result.loan.lines).toHaveLength(count);
    expect(result.warnings).toEqual([]);
    expect(result.events.filter((e) => e.eventType === 'loaned')).toHaveLength(count);
    expect(result.events.every((e) => e.payload['kind'] === 'official_outing')).toBe(true);
    // Q41 : les manques restent notés sur la sortie.
    expect(result.outing.handovers).toHaveLength(1);
    expect(result.outing.handovers[0]).toMatchObject({ count, dueOn: '2026-12-07' });
    expect(result.outing.shortages.map((s) => [s.typeName, s.quantity])).toEqual(shortages);
    // Chaque équipement remis est emprunté.
    for (const code of codes) {
      expect(store.dataset.equipment.find((e) => e.internalCode === code)?.availability).toBe(
        'on_loan',
      );
    }
    // La réservation est servie : elle ne se déduit plus de la disponibilité.
    expect(store.dataset.reservations.find((r) => r.outingId === falaise().id)?.status).toBe(
      'fulfilled',
    );
    // Phase B, section 8 : l'emprunt validé, à l'emprunteur.
    expect(result.email).toMatchObject({ to: 'paul.lemoine@exemple.invalid' });
    expect(result.email?.text).toContain('Date de retour prévue : 07/12/2026.');
  });

  it('audit du 12/12 : remise partielle, les unités manquantes reviennent au stock', async () => {
    /** Ce qu'une autre sortie, la même période, trouve à Aplemont. */
    const available = async (typeCode: string) => {
      const params = new URLSearchParams({ startOn: '2026-12-06', endOn: '2026-12-07' });
      const { json } = await get(`${ROUTES.availability}?${params.toString()}`);
      return AvailabilitySchema.parse(json).items.find(
        (i) => i.typeId === type(typeCode) && i.siteId === site('Aplemont'),
      )?.available;
    };
    // 8 cordes et 24 dégaines prêtables ; la falaise en réserve 6 et 24.
    expect([await available('COR'), await available('DEG')]).toEqual([2, 0]);

    // Remise de 4 cordes sur 6 et 22 dégaines sur 24 : la réservation ne compte plus, les
    // emprunts comptent ; les 2 cordes et les 2 dégaines manquantes redeviennent disponibles.
    const codes = [...cords().slice(0, 4), ...quickdraws(22)];
    expect((await post(ROUTES.loans, loanBody({ codes }))).status).toBe(201);
    expect([await available('COR'), await available('DEG')]).toEqual([4, 2]);
    // Q41 : le manque reste noté sur la sortie, et se remet plus tard s'il y a du stock.
    const outing = OutingSchema.parse((await get(route(ROUTES.outing, { id: falaise().id }))).json);
    expect(outing.shortages.map((s) => [s.typeName, s.quantity])).toEqual([
      ['Corde à simple', 2],
      ['Dégaine', 2],
    ]);
    // Les unités prêtables, relues : celles remises sont empruntées.
    const rest = [
      ...units('COR', 'Aplemont', true).slice(0, 2),
      ...units('DEG', 'Aplemont', true).slice(0, 2),
    ];
    const second = await post(ROUTES.loans, loanBody({ codes: rest }));
    expect(second.status, JSON.stringify(second.json)).toBe(201);
    expect(OfficialLoanCreatedSchema.parse(second.json).outing.shortages).toEqual([]);
    expect([await available('COR'), await available('DEG')]).toEqual([2, 0]);
  });

  it('la date de retour est modifiable', async () => {
    const { json } = await post(ROUTES.loans, loanBody({ codes: cords(), dueOn: '2026-12-09' }));
    expect(OfficialLoanCreatedSchema.parse(json).loan.dueOn).toBe('2026-12-09');
  });

  it('le lieu de retour, facultatif : sur l’emprunt, dans l’email et sur la fiche ([HYPOTHÈSE H90])', async () => {
    const coffre = store.dataset.locations.find((l) => l.name === 'Coffre');
    if (!coffre) throw new Error('Coffre');
    const [code = ''] = cords();
    const { status, json } = await post(
      ROUTES.loans,
      loanBody({ codes: [code], returnPlace: { siteId: site('Aplemont'), locationId: coffre.id } }),
    );
    expect(status, JSON.stringify(json)).toBe(201);
    const result = OfficialLoanCreatedSchema.parse(json);
    expect(result.loan.returnPlace).toEqual({
      siteId: site('Aplemont'),
      siteName: 'Aplemont',
      locationId: coffre.id,
      locationName: 'Coffre',
      placeColor: 'ocre',
    });
    expect(result.email?.text).toContain('Lieu de retour : Aplemont · Coffre.');
    // La fiche de l'équipement emprunté le donne avec l'emprunt en cours.
    const scan = await get(route(ROUTES.scan, { code }));
    expect(ScanResponseSchema.parse(scan.json).equipment.currentLoan?.returnPlace).toEqual(
      result.loan.returnPlace,
    );
  });

  it('sans lieu de retour, l’emprunt et la fiche n’en ont pas ([HYPOTHÈSE H90])', async () => {
    const [code = ''] = cords();
    const { json } = await post(ROUTES.loans, loanBody({ codes: [code] }));
    const result = OfficialLoanCreatedSchema.parse(json);
    expect(result.loan.returnPlace).toBeUndefined();
    expect(result.email?.text).not.toContain('Lieu de retour');
    const scan = await get(route(ROUTES.scan, { code }));
    expect(ScanResponseSchema.parse(scan.json).equipment.currentLoan).not.toHaveProperty(
      'returnPlace',
    );
  });

  it.each([
    [
      'RM-19 : une sortie non validée ne reçoit pas de matériel',
      async () => (await createOuting({ approval: undefined })).id,
      {},
      422,
      'outing.not_approved',
    ],
    ['une sortie déjà remise, sans manque', undefined, {}, 409, 'outing.already_handed_over'],
    [
      'H9 : un retour avant le jour du prêt',
      undefined,
      { dueOn: '2026-12-01' },
      422,
      'loan.due_before_loan',
    ],
    [
      'H90 : un lieu de retour dont l’emplacement n’est pas sur le site',
      undefined,
      {
        returnPlace: {
          siteId: site('Louis Blanc'),
          locationId: store.dataset.locations.find((l) => l.name === 'Coffre')?.id ?? '',
        },
      },
      422,
      'place.location_not_in_site',
    ],
    // Décision du club du 06/12 (H119) : l'API refuse elle-même, l'écran n'est pas la garde.
    [
      'H119 : un lieu de retour sur un site qui ne prête pas',
      undefined,
      { returnPlace: { siteId: site('Gonneville-la-Mallet') } },
      422,
      'loan.return_site_not_lending',
    ],
  ])('refus : %s', async (_label, outing, over, status, code) => {
    if (code === 'outing.already_handed_over') {
      const all = [...cords(), ...quickdraws(24)];
      expect((await post(ROUTES.loans, loanBody({ codes: all }))).status).toBe(201);
    }
    const outingId = outing ? await outing() : falaise().id;
    const before = counts();
    const { status: got, json } = await post(
      ROUTES.loans,
      loanBody({ outingId, codes: cords().slice(1, 3), ...over }),
    );
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });
});

/** Des cordes et des dégaines : combien de chaque. */
type Counts = readonly [cords: number, quickdraws: number];

describe('Remise complémentaire, tant que du matériel manque ([PROPOSITION] H52)', () => {
  it.each<[string, Counts, Counts, [string, number][]]>([
    // première remise (cordes, dégaines), complément (cordes, dégaines), manques ensuite
    ['le complément solde les manques', [6, 22], [0, 2], []],
    ['le complément en solde une partie', [5, 20], [0, 4], [['Corde à simple', 1]]],
    ['un complément d’un seul type', [5, 20], [1, 0], [['Dégaine', 4]]],
  ])('%s', async (_label, [cor1, deg1], [cor2, deg2], shortages) => {
    // Les unités se choisissent avant la remise : une unité remise n'est plus prêtable.
    const cords = units('COR', 'Aplemont', true).slice(0, 6);
    const quickdraws = units('DEG', 'Aplemont', true).slice(0, 24);
    const first = [...cords.slice(0, cor1), ...quickdraws.slice(0, deg1)];
    const more = [...cords.slice(cor1, cor1 + cor2), ...quickdraws.slice(deg1, deg1 + deg2)];
    expect((await post(ROUTES.loans, loanBody({ codes: first }))).status).toBe(201);

    // L'aperçu compte la remise déjà validée.
    const progress = await preview(more);
    expect(progress.progress.map((p) => [p.typeName, p.handedOver])).toEqual([
      ['Corde à simple', cor1 + cor2],
      ['Dégaine', deg1 + deg2],
    ]);
    expect(progress.accepted).toBe(more.length);

    const { status, json } = await post(ROUTES.loans, loanBody({ codes: more }));
    expect(status).toBe(201);
    const result = OfficialLoanCreatedSchema.parse(json);
    expect(result.loan.lines.map((l) => l.code)).toEqual(more);
    expect(result.outing.handovers.map((h) => h.count)).toEqual([first.length, more.length]);
    expect(result.outing.shortages.map((s) => [s.typeName, s.quantity])).toEqual(shortages);
    // Chaque remise a son email « Emprunt validé », avec ses équipements.
    expect(result.email?.text).toContain(more[0]);
    expect(store.dataset.loans.filter((l) => l.outingId === falaise().id)).toHaveLength(2);
  });

  it('une fois tout remis, une autre remise est refusée ; la sortie liste ses remises', async () => {
    const cords = units('COR', 'Aplemont', true).slice(0, 6);
    const quickdraws = units('DEG', 'Aplemont', true).slice(0, 24);
    expect(
      (await post(ROUTES.loans, loanBody({ codes: [...cords, ...quickdraws.slice(0, 20)] })))
        .status,
    ).toBe(201);
    expect((await post(ROUTES.loans, loanBody({ codes: quickdraws.slice(20) }))).status).toBe(201);
    const { status, json } = await post(
      ROUTES.loans,
      loanBody({ codes: units('BAU', 'Aplemont', true).slice(0, 1) }),
    );
    expect(status).toBe(409);
    expect(ProblemSchema.parse(json).code).toBe('outing.already_handed_over');

    const outing = OutingSchema.parse((await get(route(ROUTES.outing, { id: falaise().id }))).json);
    expect(outing.handovers.map((h) => h.count)).toEqual([26, 4]);
    expect(outing.progress.map((p) => [p.typeName, p.reserved, p.handedOver, p.missing])).toEqual([
      ['Corde à simple', 6, 6, 0],
      ['Dégaine', 24, 24, 0],
    ]);
    expect(outing.shortages).toEqual([]);
  });
});

describe('RM-19 : la personne qui retire est tracée', () => {
  it.each([
    ['le responsable de sortie, sans autre nom', undefined, 'Paul Lemoine'],
    ['une autre personne', 'Sarah Leclerc', 'Sarah Leclerc'],
  ])('%s', async (_label, pickedUpByName, expected) => {
    const codes = units('COR', 'Aplemont', true).slice(0, 2);
    const { status, json } = await post(
      ROUTES.loans,
      loanBody({ codes, ...(pickedUpByName ? { pickedUpByName } : {}) }),
    );
    expect(status).toBe(201);
    const result = OfficialLoanCreatedSchema.parse(json);
    expect(result.loan.pickedUpByName).toBe(expected);
    expect(result.outing.handovers[0]?.pickedUpByName).toBe(expected);
    // L'emprunt reste au nom du responsable de sortie.
    expect(result.loan.borrowerId).toBe(borrowerId('Paul Lemoine'));
    expect(store.dataset.loans.at(-1)?.pickedUpByName).toBe(expected);
  });
});

describe('Envoi répété : la même clé rend la même réponse, sans rien écrire deux fois', () => {
  /** Chaque écriture : son adresse, son corps, et un autre corps pour la même clé. */
  const writes: [
    string,
    () => Promise<{ path: string; body: object; other: object; status: number }>,
  ][] = [
    [
      'la sortie',
      () =>
        Promise.resolve({
          path: ROUTES.outings,
          body: outingBody(),
          other: outingBody({ title: 'Sortie bloc' }),
          status: 201,
        }),
    ],
    [
      'la réservation',
      async () => {
        const { id } = await createOuting();
        return {
          path: ROUTES.reservations,
          body: { outingId: id, lines: [line('BAU', 'Aplemont', 2)] },
          other: { outingId: id, lines: [line('BAU', 'Aplemont', 3)] },
          status: 201,
        };
      },
    ],
    [
      'la validation',
      async () => {
        const { id } = await createOuting({ approval: undefined });
        return {
          path: route(ROUTES.outingApproval, { id }),
          body: { approvedByName: 'M. Garnier', approvedOn: '2026-12-01' },
          other: { approvedByName: 'M. Garnier', approvedOn: '2026-12-02' },
          status: 200,
        };
      },
    ],
    [
      'la remise',
      () => {
        const codes = units('COR', 'Aplemont', true);
        return Promise.resolve({
          path: ROUTES.loans,
          body: loanBody({ codes: codes.slice(0, 2) }),
          other: loanBody({ codes: codes.slice(0, 3) }),
          status: 201,
        });
      },
    ],
  ];

  it.each(writes)('%s', async (_label, setup) => {
    const { path, body, other, status } = await setup();
    const key = newKey();
    const first = await post(path, body, key);
    expect(first.status).toBe(status);
    const after = counts();
    const second = await post(path, body, key);
    expect(second).toEqual(first);
    expect(counts()).toEqual(after);
    // La même clé pour un autre corps est refusée, sans rien écrire.
    const reused = await post(path, other, key);
    expect(reused.status).toBe(422);
    expect(ProblemSchema.parse(reused.json).code).toBe('idempotency.key_reused');
    expect(counts()).toEqual(after);
  });

  it.each([
    ['la sortie', ROUTES.outings],
    ['la réservation', ROUTES.reservations],
    ['la remise', ROUTES.loans],
  ])('%s exige une clé', async (_label, path) => {
    const { status, json } = await post(path, {}, null);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('idempotency.key_missing');
  });
});

describe('Les quantités réservées derrière la tuile Réservés (demande du 06/12, H111)', () => {
  const upcoming = async (search = '') => {
    const { status, json } = await get(`${ROUTES.reservedQuantities}${search}`);
    expect(status).toBe(200);
    return ReservedQuantitiesSchema.parse(json);
  };
  /** La sortie initiation du jeu fictif (H114) : tous les baudriers prêtables d'Aplemont. */
  const initiation = () => {
    const outing = store.dataset.outings.find((o) => o.title === 'Sortie initiation');
    const quantity = store.dataset.reservations.find((r) => r.outingId === outing?.id)?.lines[0]
      ?.quantity;
    if (!outing || !quantity) throw new Error('Sortie initiation');
    return { outing, quantity };
  };

  it('S8 et la sortie initiation : une ligne par sortie, type et site ; le total est celui de la tuile', async () => {
    const r = await upcoming();
    expect(r.fromOn).toBe('2026-12-02');
    expect(r.toOn).toBe('2027-01-01');
    expect(r.items).toEqual([
      expect.objectContaining({
        outingId: falaise().id,
        title: 'Sortie falaise',
        startOn: '2026-12-06',
        endOn: '2026-12-07',
        typeName: 'Corde à simple',
        siteName: 'Aplemont',
        quantity: 6,
      }),
      expect.objectContaining({ typeName: 'Dégaine', siteName: 'Aplemont', quantity: 24 }),
      {
        outingId: initiation().outing.id,
        title: 'Sortie initiation',
        startOn: '2026-12-09',
        endOn: '2026-12-10',
        typeId: type('BAU'),
        typeName: 'Baudrier',
        siteId: site('Aplemont'),
        siteName: 'Aplemont',
        quantity: initiation().quantity,
      },
    ]);
    expect(r.total).toBe(30 + initiation().quantity);
    expect(r.total).toBe(store.dashboardSummary({}).reservedNext30Days);
  });

  it('les 30 prochains jours seulement ; les réservations soldées ne comptent pas', async () => {
    const proche = await createOuting({
      title: 'Sortie proche',
      startOn: '2027-01-01',
      endOn: '2027-01-02',
    });
    const loin = await createOuting({
      title: 'Sortie lointaine',
      startOn: '2027-01-02',
      endOn: '2027-01-03',
    });
    for (const [o, q] of [
      [proche, 2],
      [loin, 3],
    ] as const) {
      const { status } = await post(ROUTES.reservations, {
        outingId: o.id,
        lines: [line('COR', 'Louis Blanc', q)],
      });
      expect(status).toBe(201);
    }
    const r = await upcoming();
    expect(r.items.map((l) => l.title)).toEqual([
      'Sortie falaise',
      'Sortie falaise',
      'Sortie initiation',
      'Sortie proche',
    ]);
    expect(r.total).toBe(32 + initiation().quantity);
    expect(r.total).toBe(store.dashboardSummary({}).reservedNext30Days);
  });

  // Le nombre de baudriers de la sortie initiation s'ajoute quand le filtre les garde.
  it.each<[string, () => string, number, boolean]>([
    ['un site', () => `?siteId=${site('Aplemont')}`, 30, true],
    ['un autre site', () => `?siteId=${site('Louis Blanc')}`, 0, false],
    ['plusieurs sites', () => `?siteId=${site('Louis Blanc')},${site('Aplemont')}`, 30, true],
    ['un type', () => `?typeId=${type('DEG')}`, 24, false],
    ['les baudriers', () => `?typeId=${type('BAU')}`, 0, true],
    [
      'la catégorie des cordes',
      () => `?categoryId=${store.dataset.types.find((t) => t.code === 'COR')?.categoryId ?? ''}`,
      30,
      true,
    ],
    [
      'la catégorie des raquettes',
      () => `?categoryId=${store.dataset.types.find((t) => t.code === 'RAQ')?.categoryId ?? ''}`,
      0,
      false,
    ],
  ])('filtré par %s', async (_, search, total, withHarnesses) => {
    expect((await upcoming(search())).total).toBe(
      total + (withHarnesses ? initiation().quantity : 0),
    );
  });

  it('au site et à la catégorie de l’accueil, le total est celui de la tuile', async () => {
    const categoryId = store.dataset.types.find((t) => t.code === 'COR')?.categoryId ?? '';
    const r = await upcoming(`?siteId=${site('Aplemont')}&categoryId=${categoryId}`);
    expect(r.total).toBe(
      store.dashboardSummary({ siteId: site('Aplemont'), categoryId }).reservedNext30Days,
    );
  });
});
