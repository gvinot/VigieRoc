/**
 * P5 · Prêter pour une sortie perso : enregistrement de l'emprunt et de la participation par
 * l'API simulée (RM-03, RM-17, RM-18 modifiée le 03/12, RM-20, RM-24 ; H4, H7), email à
 * l'emprunteur (phase B, sections 8 et 9), verdict pour un prêt à la lecture après un scan.
 * Tests par tables de cas.
 */
import {
  BorrowerSearchResultSchema,
  EquipmentDetailSchema,
  ScanResponseSchema,
  EventPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  LoanCreatedSchema,
  LoanRefusedProblemSchema,
  ParticipationSchema,
  ProblemSchema,
  ROUTES,
  ReturnPreviewSchema,
  route,
} from '@app/contracts';
import {
  addDays,
  evaluateVerdict,
  isoDate,
  type AccessMode,
  type LoanKind,
  type VerdictTitle,
} from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { formatDate } from '../format';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
/** RM-20 modifiée le 05/12 : un emprunt perso a une date de retour ; dans une semaine. */
const DEFAULT_DUE_ON = addDays(today, 7);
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

// --- Données fictives ------------------------------------------------------------------------

/** V2 : Fin de vie proche, prêtable en perso (RM-33). */
const V2 = () => scenarioCode('V2');
/** Baudrier neuf jamais utilisé, prêtable en perso : le prêt le met en service. */
const NEVER_USED = 'BAU-00226';
/** S10 : modalité « sorties officielles » ajustée sur le modèle (RM-17, RM-28). */
const S10 = () => scenarioCode('S10');
/** S6 : raquettes déjà empruntées. */
const S6 = () => scenarioCode('S6');
/** S1 : baudrier au contrôle échu, non utilisable. */
const S1 = () => scenarioCode('S1');
const UNKNOWN_ID = '01938aaa-0000-7000-8000-000000000000';

function scenarioCode(id: keyof typeof store.dataset.scenarios): string {
  const code = store.dataset.scenarios[id].equipmentCodes[0];
  if (!code) throw new Error(id);
  return code;
}
function equipment(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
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

let keyCounter = 0;
const newKey = () => `01938aaa-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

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

const NEW_BORROWER = {
  mode: 'new',
  firstName: 'Nina',
  lastName: 'Garnier',
  email: 'nina.garnier@exemple.invalid',
} as const;
type Who = string | typeof NEW_BORROWER;

function loanBody(spec: {
  who: Who;
  codes: readonly string[];
  participation?: boolean;
  /** RM-20 modifiée le 05/12 : obligatoire ; dans une semaine par défaut, null pour l'omettre. */
  dueOn?: string | null;
  accessMode?: AccessMode;
  equipmentIds?: readonly string[];
  returnPlace?: { siteId: string; locationId?: string };
}) {
  return {
    kind: 'personal',
    borrower:
      typeof spec.who === 'string'
        ? { mode: 'existing', id: spec.who === 'inconnu' ? UNKNOWN_ID : borrowerId(spec.who) }
        : spec.who,
    lines: (spec.equipmentIds ?? spec.codes.map((c) => equipment(c).id)).map((equipmentId) => ({
      equipmentId,
      accessMode: spec.accessMode ?? 'scan',
    })),
    ...(spec.participation ? { participation: { paidOn: today } } : {}),
    ...(spec.dueOn === null ? {} : { dueOn: spec.dueOn ?? DEFAULT_DUE_ON }),
    ...(spec.returnPlace ? { returnPlace: spec.returnPlace } : {}),
  };
}

/** Ce que l'enregistrement écrit : un refus ne doit rien laisser. */
function counts() {
  const d = store.dataset;
  return {
    loans: d.loans.length,
    events: d.events.length,
    borrowers: d.borrowers.length,
    participations: d.participations.length,
    outbox: store.outbox.length,
  };
}

const scan = async (code: string) => {
  const response = await fetch(`${BASE}${route(ROUTES.scan, { code })}`);
  return EquipmentDetailSchema.parse(((await response.json()) as { equipment: unknown }).equipment);
};

// --- Emprunt perso ---------------------------------------------------------------------------

interface LoanCase {
  readonly name: string;
  readonly profile?: string;
  readonly who: Who;
  readonly codes: () => readonly string[];
  readonly participation?: boolean;
  readonly dueOn?: string | null;
  readonly accessMode?: AccessMode;
  readonly unknownEquipment?: boolean;
  readonly expected:
    | {
        readonly recorded: true;
        readonly putIntoService?: readonly string[];
        /** RM-18 modifiée le 03/12 : prêt accepté, avec l'avertissement. */
        readonly participationMissing?: true;
      }
    | {
        readonly recorded: false;
        readonly status: number;
        readonly code: string;
        /** Équipements refusés, avec le verdict d'evaluateVerdict. */
        readonly refused?: () => string[];
      };
}

const RECORDED = { recorded: true } as const;
const WITHOUT_PARTICIPATION = { recorded: true, participationMissing: true } as const;
const refused = (status: number, code: string, codes?: () => string[]) =>
  ({ recorded: false, status, code, ...(codes ? { refused: codes } : {}) }) as const;

const LOAN_CASES: readonly LoanCase[] = [
  {
    name: 'prêt accepté : Fin de vie proche reste prêtable (RM-33), retour prévu',
    who: 'Léa Bernard',
    codes: () => [V2()],
    dueOn: addDays(today, 10),
    expected: RECORDED,
  },
  {
    name: 'prêt accepté, première utilisation, fiche ouverte par glissement',
    who: 'Léa Bernard',
    codes: () => [NEVER_USED, V2()],
    accessMode: 'swipe',
    expected: { recorded: true, putIntoService: [NEVER_USED] },
  },
  {
    name: 'RM-20 modifiée le 05/12 : un emprunt perso sans date de retour est refusé',
    who: 'Léa Bernard',
    codes: () => [V2()],
    dueOn: null,
    expected: refused(400, 'request.invalid'),
  },
  {
    name: 'la date de retour peut être le jour du prêt',
    who: 'Léa Bernard',
    codes: () => [V2()],
    dueOn: today,
    expected: RECORDED,
  },
  {
    name: 'refus « sorties officielles » : modalité du modèle, même avec un autre équipement prêtable (S10, RM-17, H4)',
    who: 'Léa Bernard',
    codes: () => [S10(), V2()],
    expected: refused(422, 'loan.not_loanable', () => [S10()]),
  },
  {
    name: 'refus : équipement déjà emprunté (RM-03)',
    who: 'Léa Bernard',
    codes: () => [S6()],
    expected: refused(422, 'loan.not_loanable', () => [S6()]),
  },
  {
    name: 'refus : équipement non utilisable (RM-03)',
    who: 'Léa Bernard',
    codes: () => [S1()],
    expected: refused(422, 'loan.not_loanable', () => [S1()]),
  },
  {
    name: 'participation manquante : prêt accepté avec l’avertissement, sans email faute d’adresse (S7, RM-18)',
    who: 'Inès Robin',
    codes: () => [V2()],
    expected: WITHOUT_PARTICIPATION,
  },
  {
    name: 'participation enregistrée sur place avec l’emprunt : pas d’avertissement (P5, étape 3)',
    who: 'Inès Robin',
    codes: () => [V2()],
    participation: true,
    expected: RECORDED,
  },
  {
    name: 'participation déjà enregistrée pour l’exercice : pas de doublon',
    who: 'Léa Bernard',
    codes: () => [V2()],
    participation: true,
    expected: refused(409, 'participation.already_recorded'),
  },
  {
    name: 'emprunteur créé sur place, avec sa participation et son email (P5, étape 2)',
    who: NEW_BORROWER,
    codes: () => [V2()],
    participation: true,
    expected: RECORDED,
  },
  {
    name: 'emprunteur créé sur place sans participation : créé, prêt accepté avec l’avertissement',
    who: NEW_BORROWER,
    codes: () => [V2()],
    expected: WITHOUT_PARTICIPATION,
  },
  {
    name: 'un lecteur ne prête pas (RM-24)',
    profile: 'J. Durand',
    who: 'Léa Bernard',
    codes: () => [V2()],
    expected: refused(403, 'auth.forbidden'),
  },
  {
    name: 'emprunteur inconnu',
    who: 'inconnu',
    codes: () => [V2()],
    expected: refused(404, 'borrower.not_found'),
  },
  {
    name: 'équipement inconnu',
    who: 'Léa Bernard',
    codes: () => [],
    unknownEquipment: true,
    expected: refused(404, 'equipment.not_found'),
  },
  {
    name: '[HYPOTHÈSE H9] date de retour avant le jour du prêt',
    who: 'Léa Bernard',
    codes: () => [V2()],
    dueOn: addDays(today, -1),
    expected: refused(422, 'loan.due_before_loan'),
  },
];

describe('Emprunt perso : POST /v1/loans (P5)', () => {
  it.each(LOAN_CASES)('$name', async (c) => {
    if (c.profile) asUser(c.profile);
    const codes = c.codes();
    const before = counts();
    const availabilityBefore = codes.map((code) => equipment(code).availability);
    const body = loanBody({
      who: c.who,
      codes,
      ...(c.participation ? { participation: true } : {}),
      ...(c.dueOn !== undefined ? { dueOn: c.dueOn } : {}),
      ...(c.accessMode ? { accessMode: c.accessMode } : {}),
      ...(c.unknownEquipment ? { equipmentIds: [UNKNOWN_ID] } : {}),
    });

    const { status, json } = await post(ROUTES.loans, body);

    if (!c.expected.recorded) {
      // Un refus n'écrit rien : ni emprunteur, ni participation, ni emprunt, ni événement,
      // ni email.
      expect(status).toBe(c.expected.status);
      expect(ProblemSchema.parse(json).code).toBe(c.expected.code);
      expect(counts()).toEqual(before);
      expect(codes.map((code) => equipment(code).availability)).toEqual(availabilityBefore);
      if (c.expected.refused) {
        const refusal = LoanRefusedProblemSchema.parse(json);
        expect(refusal.lines.map((l) => l.code)).toEqual(c.expected.refused());
      }
      return;
    }

    expect(status).toBe(201);
    const created = LoanCreatedSchema.parse(json);
    const expectedPutIntoService = c.expected.putIntoService ?? [];
    const name =
      typeof c.who === 'string' ? c.who : `${NEW_BORROWER.firstName} ${NEW_BORROWER.lastName}`;
    const address =
      typeof c.who === 'string'
        ? store.dataset.borrowers.find((b) => b.id === borrowerId(c.who as string))?.email
        : NEW_BORROWER.email;
    const missing = c.expected.participationMissing === true;

    // L'emprunt, remis par le bénévole connecté (RM-24).
    expect(created.loan).toMatchObject({
      kind: 'personal',
      loanedOn: today,
      handedOverBy: { displayName: 'A. Roux' },
      lines: codes.map((code) => ({ equipmentId: equipment(code).id, code })),
    });
    const dueOn = c.dueOn ?? DEFAULT_DUE_ON;
    expect(created.loan.dueOn).toBe(dueOn);
    if (typeof c.who === 'string') expect(created.loan.borrowerId).toBe(borrowerId(c.who));

    // Les écritures : un emprunt, ses événements, l'emprunteur et la participation éventuels.
    expect(counts()).toEqual({
      loans: before.loans + 1,
      events: before.events + codes.length + expectedPutIntoService.length,
      borrowers: before.borrowers + (typeof c.who === 'string' ? 0 : 1),
      participations: before.participations + (c.participation ? 1 : 0),
      outbox: before.outbox + (address ? 1 : 0),
    });

    // RM-18 modifiée le 03/12 : sans participation, un avertissement avec l'exercice.
    expect(created.warnings).toEqual(
      missing ? [{ code: 'participation_missing', fiscalYear: 2026 }] : [],
    );

    // Email à l'emprunteur, rangé dans la boîte d'envoi et jamais envoyé (phase B, section 9).
    if (address) {
      expect(created.email).toMatchObject({
        to: address,
        items: codes.map((code) => ({
          code,
          designation: store.summaryOf(equipment(code)).typeName,
        })),
      });
      expect(created.email?.subject).toContain('02/12/2026');
      for (const code of codes) expect(created.email?.text).toContain(code);
      // Validé le 03/12 : la date de retour, obligatoire depuis le 05/12 (RM-20).
      expect(created.email?.text).toContain(`Date de retour prévue : ${formatDate(dueOn)}.`);
      // OPS-03, 05/12 : le lieu d'emprunt, celui de l'équipement au moment du prêt.
      expect(created.email?.text).toMatch(/Lieux? d'emprunt : /);
      expect(created.email?.text).not.toContain('Lieu de retour');
      expect(store.outbox.at(-1)).toMatchObject({ loanIds: [created.loan.id], ...created.email });
    } else {
      expect(created.email).toBeNull();
    }
    if (c.participation) {
      expect(created.participation).toMatchObject({
        borrowerId: created.loan.borrowerId,
        fiscalYear: 2026,
        paidOn: today,
        amountCents: store.dataset.settings.participationAmountCents,
        recordedBy: { displayName: 'A. Roux' },
      });
    } else {
      expect(created.participation).toBeUndefined();
    }

    // Un événement « emprunt » par équipement, avec le mode d'accès de sa fiche (R22, H7).
    for (const code of codes) {
      const eq = equipment(code);
      const loaned = created.events.filter(
        (e) => e.equipmentId === eq.id && e.eventType === 'loaned',
      );
      expect(loaned).toHaveLength(1);
      expect(loaned[0]).toMatchObject({
        loanId: created.loan.id,
        accessMode: c.accessMode ?? 'scan',
        actor: { displayName: 'A. Roux' },
        occurredAt: now.toISOString(),
        payload: {
          kind: 'personal',
          dueOn,
          ...(missing ? { participationMissing: { fiscalYear: 2026 } } : {}),
        },
      });
      if (!missing) expect(loaned[0]?.payload).not.toHaveProperty('participationMissing');
    }
    expect(
      created.events.filter((e) => e.eventType === 'put_into_service').map((e) => e.equipmentId),
    ).toEqual(expectedPutIntoService.map((code) => equipment(code).id));

    // Relu par la fiche : emprunté, au nom de l'emprunteur, le retour est proposé.
    for (const code of codes) {
      const detail = await scan(code);
      expect(detail.availability).toBe('on_loan');
      expect(detail.verdict.loanBlockers).toContainEqual({
        kind: 'availability',
        availability: 'on_loan',
      });
      expect(detail.currentLoan).toMatchObject({ loanId: created.loan.id, borrowerName: name });
      const journal = EventPageSchema.parse(
        await (await fetch(`${BASE}${route(ROUTES.equipmentEvents, { id: detail.id })}`)).json(),
      );
      expect(journal.items[0]?.loanId).toBe(created.loan.id);
    }
    for (const code of expectedPutIntoService) {
      const detail = await scan(code);
      expect(detail).toMatchObject({ firstUseStatus: 'in_service', firstUsedOn: today });
    }
  });

  it('le verdict d’un refus est celui d’evaluateVerdict pour un prêt perso, sans autre calcul', async () => {
    const eq = equipment(S10());
    const expected = evaluateVerdict(store.stateOf(eq), today, {
      loanKind: 'personal',
      settings: { nearEndOfLifeDays: store.dataset.settings.nearEndOfLifeDays },
    });
    const { json } = await post(ROUTES.loans, loanBody({ who: 'Léa Bernard', codes: [S10()] }));
    const refusal = LoanRefusedProblemSchema.parse(json);
    expect(refusal.lines).toEqual([{ equipmentId: eq.id, code: S10(), verdict: expected }]);
    // Sur sa fiche, sans prêt précis, le même équipement reste Prêtable (H4).
    expect((await scan(S10())).verdict.title).toBe('loanable');
  });

  it('refuse un corps invalide sans rien écrire', async () => {
    const before = counts();
    const { status, json } = await post(ROUTES.loans, { kind: 'personal', lines: [] });
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
    expect(counts()).toEqual(before);
  });
});

// --- Verdict pour un prêt, à la lecture après un scan ---------------------------------------

describe('Lecture après un scan : verdict pour la nature du prêt envisagé', () => {
  const CASES: readonly [string, () => string, LoanKind | undefined, VerdictTitle, boolean][] = [
    ['S10 sans nature : toute modalité empruntable suffit (H4)', S10, undefined, 'loanable', true],
    ['S10 pour un prêt perso : réservé aux sorties officielles', S10, 'personal', 'usable', false],
    ['S10 pour une sortie officielle', S10, 'official_outing', 'loanable', true],
    ['V2 pour un prêt perso : Fin de vie proche', V2, 'personal', 'end_of_life_near', true],
    ['S1 pour un prêt perso : À contrôler', S1, 'personal', 'to_inspect', false],
  ];

  it.each(CASES)('%s', async (_, code, loanKind, title, loanable) => {
    const params = loanKind ? `?loanKind=${loanKind}` : '';
    const response = await fetch(`${BASE}${route(ROUTES.scan, { code: code() })}${params}`);
    const { equipment: detail, actions } = ScanResponseSchema.parse(await response.json());
    const expected = evaluateVerdict(store.stateOf(equipment(code())), today, {
      ...(loanKind ? { loanKind } : {}),
      settings: { nearEndOfLifeDays: store.dataset.settings.nearEndOfLifeDays },
    });
    expect(detail.verdict).toEqual(expected);
    expect(detail.verdict).toMatchObject({ title, loanable });
    expect(actions.includes('loan')).toBe(loanable);
  });

  it('refuse une nature inconnue', async () => {
    const response = await fetch(`${BASE}${route(ROUTES.scan, { code: S10() })}?loanKind=perso`);
    expect(response.status).toBe(400);
    expect(ProblemSchema.parse(await response.json()).code).toBe('request.invalid');
  });
});

// --- Recherche d'emprunteurs ----------------------------------------------------------------

describe('Recherche d’emprunteurs : GET /v1/borrowers (OPS-03, étape 2)', () => {
  const search = async (q: string) => {
    const response = await fetch(`${BASE}${ROUTES.borrowers}?q=${encodeURIComponent(q)}`);
    return { status: response.status, json: (await response.json()) as unknown };
  };

  it.each([
    // recherche, noms trouvés (participation de l'exercice ou non)
    ['ber', ['Léa Bernard ✓', 'Hugo Lambert ✓']],
    ['BERNARD', ['Léa Bernard ✓']],
    ['ines', ['Inès Robin ✗']],
    ['robin', ['Inès Robin ✗']],
    // Triés par nom, puis par prénom.
    ['mar', ['Marie Fontaine ✓', 'Antoine Marchand ✓', 'Margaux Noël ✓']],
    ['masson', ['Kevin Masson ✗']],
    ['personne', []],
  ])('« %s »', async (q, expected) => {
    const { status, json } = await search(q);
    expect(status).toBe(200);
    const result = BorrowerSearchResultSchema.parse(json);
    expect(result).toMatchObject({ fiscalYear: 2026, participationAmountCents: 3000 });
    expect(
      result.items.map(
        (b) => `${b.firstName} ${b.lastName} ${b.participationRecorded ? '✓' : '✗'}`,
      ),
    ).toEqual(expected);
  });

  it('un lecteur ne voit pas l’annuaire (phase B, section 7)', async () => {
    asUser('J. Durand');
    const { status, json } = await search('ber');
    expect(status).toBe(403);
    expect(ProblemSchema.parse(json).code).toBe('auth.forbidden');
  });

  it('une participation enregistrée apparaît aussitôt', async () => {
    await post(route(ROUTES.borrowerParticipations, { id: borrowerId('Inès Robin') }), {
      paidOn: today,
    });
    const result = BorrowerSearchResultSchema.parse((await search('ines')).json);
    expect(result.items[0]?.participationRecorded).toBe(true);
  });

  it('un adhérent créé avec un email garde la date de l’information (phase D, RGPD)', async () => {
    await post(ROUTES.loans, loanBody({ who: NEW_BORROWER, codes: [V2()] }));
    const created = store.dataset.borrowers.find((b) => b.lastName === 'Garnier');
    expect(created).toMatchObject({ email: NEW_BORROWER.email, emailInformedOn: today });
    expect(BorrowerSearchResultSchema.parse((await search('garnier')).json).items).toHaveLength(1);
  });
});

// --- Participation seule ---------------------------------------------------------------------

interface ParticipationCase {
  readonly name: string;
  readonly profile?: string;
  readonly who: string;
  readonly body: Record<string, unknown>;
  readonly expected: { readonly status: number; readonly code?: string };
}

const PARTICIPATION_CASES: readonly ParticipationCase[] = [
  {
    name: 'enregistrée pour l’exercice en cours, au montant du club (S7, RM-18)',
    who: 'Inès Robin',
    body: { paidOn: today },
    expected: { status: 201 },
  },
  {
    name: 'enregistrée par le trésorier, avec le montant déclaré',
    profile: 'B. Morel',
    who: 'Inès Robin',
    body: { paidOn: addDays(today, -3), amountCents: 2500 },
    expected: { status: 201 },
  },
  {
    name: 'déjà enregistrée pour l’exercice',
    who: 'Léa Bernard',
    body: { paidOn: today },
    expected: { status: 409, code: 'participation.already_recorded' },
  },
  {
    name: 'un lecteur n’enregistre pas de participation',
    profile: 'J. Durand',
    who: 'Inès Robin',
    body: { paidOn: today },
    expected: { status: 403, code: 'auth.forbidden' },
  },
  {
    name: 'emprunteur inconnu',
    who: 'inconnu',
    body: { paidOn: today },
    expected: { status: 404, code: 'borrower.not_found' },
  },
  {
    name: '[HYPOTHÈSE H9] paiement déclaré dans le futur',
    who: 'Inès Robin',
    body: { paidOn: addDays(today, 1) },
    expected: { status: 422, code: 'participation.paid_in_future' },
  },
];

describe('Participation : POST /v1/borrowers/{id}/participations (RM-18)', () => {
  it.each(PARTICIPATION_CASES)('$name', async (c) => {
    if (c.profile) asUser(c.profile);
    const id = c.who === 'inconnu' ? UNKNOWN_ID : borrowerId(c.who);
    const before = counts();
    const { status, json } = await post(route(ROUTES.borrowerParticipations, { id }), c.body);
    expect(status).toBe(c.expected.status);
    if (status !== 201) {
      expect(ProblemSchema.parse(json).code).toBe(c.expected.code);
      expect(counts()).toEqual(before);
      return;
    }
    const p = ParticipationSchema.parse(json);
    expect(p).toMatchObject({
      borrowerId: id,
      fiscalYear: 2026,
      paidOn: c.body['paidOn'],
      amountCents: c.body['amountCents'] ?? store.dataset.settings.participationAmountCents,
      recordedBy: { displayName: c.profile ?? 'A. Roux' },
    });
    expect(counts()).toEqual({ ...before, participations: before.participations + 1 });

    // Le prêt perso qui suit n'a plus d'avertissement.
    asUser('A. Roux');
    const next = await post(ROUTES.loans, loanBody({ who: c.who, codes: [V2()] }));
    expect(LoanCreatedSchema.parse(next.json).warnings).toEqual([]);
  });
});

// --- Envoi répété ----------------------------------------------------------------------------

describe('Envoi répété : clé d’idempotence (phase D)', () => {
  const lea = () => loanBody({ who: 'Léa Bernard', codes: [V2()] });
  const nina = () => loanBody({ who: NEW_BORROWER, codes: [V2()], participation: true });

  interface RepeatCase {
    readonly name: string;
    readonly first: () => { path: string; body: unknown };
    readonly second: () => { path: string; body: unknown };
    readonly expected: { readonly status: number; readonly code?: string; readonly same?: true };
    readonly written: Partial<ReturnType<typeof counts>>;
  }

  const participationPath = () =>
    route(ROUTES.borrowerParticipations, { id: borrowerId('Inès Robin') });

  const REPEAT_CASES: readonly RepeatCase[] = [
    {
      name: 'emprunt renvoyé avec la même clé : même réponse, un seul emprunt',
      first: () => ({ path: ROUTES.loans, body: lea() }),
      second: () => ({ path: ROUTES.loans, body: lea() }),
      expected: { status: 201, same: true },
      written: { loans: 1, events: 1, outbox: 1 },
    },
    {
      name: 'emprunteur créé sur place, renvoyé : un seul emprunteur, une seule participation, un seul email',
      first: () => ({ path: ROUTES.loans, body: nina() }),
      second: () => ({ path: ROUTES.loans, body: nina() }),
      expected: { status: 201, same: true },
      written: { loans: 1, events: 1, borrowers: 1, participations: 1, outbox: 1 },
    },
    {
      name: 'participation renvoyée : même réponse, pas de doublon',
      first: () => ({ path: participationPath(), body: { paidOn: today } }),
      second: () => ({ path: participationPath(), body: { paidOn: today } }),
      expected: { status: 201, same: true },
      written: { participations: 1 },
    },
    {
      name: 'même clé pour un autre emprunt : refusé, rien de plus',
      first: () => ({ path: ROUTES.loans, body: lea() }),
      second: () => ({
        path: ROUTES.loans,
        body: loanBody({ who: 'Léa Bernard', codes: [NEVER_USED] }),
      }),
      expected: { status: 422, code: 'idempotency.key_reused' },
      written: { loans: 1, events: 1, outbox: 1 },
    },
    {
      name: 'même clé sur une autre route : refusé',
      first: () => ({ path: participationPath(), body: { paidOn: today } }),
      second: () => ({ path: ROUTES.loans, body: lea() }),
      expected: { status: 422, code: 'idempotency.key_reused' },
      written: { participations: 1 },
    },
    {
      name: 'un refus n’est pas mémorisé : corrigé et renvoyé avec la même clé, il passe',
      first: () => ({ path: ROUTES.loans, body: loanBody({ who: 'Léa Bernard', codes: [S10()] }) }),
      second: () => ({ path: ROUTES.loans, body: lea() }),
      expected: { status: 201 },
      written: { loans: 1, events: 1, outbox: 1 },
    },
  ];

  it.each(REPEAT_CASES)('$name', async (c) => {
    const key = newKey();
    const before = counts();
    const first = c.first();
    const r1 = await post(first.path, first.body, key);
    const second = c.second();
    const r2 = await post(second.path, second.body, key);
    expect(r2.status).toBe(c.expected.status);
    if (c.expected.code) expect(ProblemSchema.parse(r2.json).code).toBe(c.expected.code);
    if (c.expected.same) expect(r2.json).toEqual(r1.json);
    expect(counts()).toEqual({
      loans: before.loans + (c.written.loans ?? 0),
      events: before.events + (c.written.events ?? 0),
      borrowers: before.borrowers + (c.written.borrowers ?? 0),
      participations: before.participations + (c.written.participations ?? 0),
      outbox: before.outbox + (c.written.outbox ?? 0),
    });
  });

  it.each([
    ['sans clé', null, 'idempotency.key_missing'],
    ['clé mal formée', 'abc', 'idempotency.key_invalid'],
  ])('%s : refusé avant toute écriture', async (_, key, code) => {
    const before = counts();
    const { status, json } = await post(ROUTES.loans, lea(), key);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });

  it('la réinitialisation de la démonstration oublie les clés', async () => {
    const key = newKey();
    expect((await post(ROUTES.loans, lea(), key)).status).toBe(201);
    store.reset(today);
    expect((await post(ROUTES.loans, lea(), key)).status).toBe(201);
    expect(store.dataset.loans.filter((l) => l.loanedOn === today)).toHaveLength(1);
  });
});

// --- Lieu de retour (OPS-03, 05/12) --------------------------------------------------------

describe('Lieu d’emprunt et lieu de retour (OPS-03, décisions du 05/12)', () => {
  const site = (name: string) => {
    const found = store.dataset.sites.find((x) => x.name === name);
    if (!found) throw new Error(name);
    return found;
  };
  const location = (name: string) => {
    const found = store.dataset.locations.find((x) => x.name === name);
    if (!found) throw new Error(name);
    return found;
  };
  /** Le lieu de V2 au moment du prêt : son site, et son emplacement s'il en a un. */
  const placeOfV2 = () => {
    const s = store.summaryOf(equipment(V2()));
    return s.locationName ? `${s.siteName} · ${s.locationName}` : s.siteName;
  };

  it('un site et un emplacement de ce site : noté sur l’emprunt, dans l’email et au retour', async () => {
    const lb = site('Louis Blanc');
    const cupboard = location('Placard sortie');
    const lendingPlace = placeOfV2();
    const { status, json } = await post(
      ROUTES.loans,
      loanBody({
        who: 'Léa Bernard',
        codes: [V2()],
        returnPlace: { siteId: lb.id, locationId: cupboard.id },
      }),
    );
    expect(status, JSON.stringify(json)).toBe(201);
    const created = LoanCreatedSchema.parse(json);
    expect(created.loan.returnPlace).toEqual({
      siteId: lb.id,
      siteName: 'Louis Blanc',
      locationId: cupboard.id,
      locationName: 'Placard sortie',
      placeColor: 'vieux-rose',
    });
    // L'email donne le lieu d'emprunt, celui de l'équipement au prêt, puis le lieu de retour.
    expect(created.email?.text).toContain(`Lieu d'emprunt : ${lendingPlace}.`);
    expect(created.email?.text).toContain('Lieu de retour : Louis Blanc · Placard sortie.');
    // Au retour (P6), le rattachement le montre, sans rien bloquer.
    const preview = await post(ROUTES.returnPreview, { codes: [V2()] }, null);
    expect(preview.status).toBe(200);
    expect(ReturnPreviewSchema.parse(preview.json).loans[0]?.returnPlace).toMatchObject({
      siteName: 'Louis Blanc',
      locationName: 'Placard sortie',
    });
  });

  it('un site seul suffit', async () => {
    const { json } = await post(
      ROUTES.loans,
      loanBody({
        who: 'Léa Bernard',
        codes: [V2()],
        returnPlace: { siteId: site('Aplemont').id },
      }),
    );
    const created = LoanCreatedSchema.parse(json);
    expect(created.loan.returnPlace).toMatchObject({
      siteId: site('Aplemont').id,
      siteName: 'Aplemont',
    });
    expect(created.loan.returnPlace).not.toHaveProperty('locationId');
    expect(created.email?.text).toContain('Lieu de retour : Aplemont.');
  });

  // Décision du club du 06/12 (H119) : l'API refuse elle-même, l'écran n'est pas la garde.
  it.each([
    ['un site seul', () => ({ siteId: site('Gonneville-la-Mallet').id })],
    [
      'un site et un de ses emplacements',
      () => ({ siteId: site('Descartes').id, locationId: location('Malle ouverture').id }),
    ],
  ])(
    'H119 : un lieu de retour sur un site qui ne prête pas est refusé (%s), sans rien écrire',
    async (_label, place) => {
      const before = counts();
      const { status, json } = await post(
        ROUTES.loans,
        loanBody({ who: 'Léa Bernard', codes: [V2()], returnPlace: place() }),
      );
      expect(status).toBe(422);
      const problem = ProblemSchema.parse(json);
      expect(problem.code).toBe('loan.return_site_not_lending');
      expect(problem.detail).toMatch(/ne prête pas de matériel/);
      expect(counts()).toEqual(before);
    },
  );

  it('un emplacement d’un autre site est refusé, sans rien écrire', async () => {
    const before = counts();
    const { status, json } = await post(
      ROUTES.loans,
      loanBody({
        who: 'Léa Bernard',
        codes: [V2()],
        returnPlace: { siteId: site('Louis Blanc').id, locationId: location('Coffre').id },
      }),
    );
    expect(status).toBe(422);
    expect(ProblemSchema.parse(json).code).toBe('place.location_not_in_site');
    expect(counts()).toEqual(before);
  });
});
