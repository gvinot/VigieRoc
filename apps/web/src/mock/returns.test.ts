/**
 * P6 · Enregistrer un retour : rattachement des codes scannés à leurs emprunts, retour enregistré
 * par l'API simulée (RM-21), anomalie d'un problème signalé (OPS-08, section 4, Q39), email des
 * manquants (phase B, section 8) et participation toujours absente (RM-18). Tests par tables de
 * cas.
 */
import {
  IDEMPOTENCY_KEY_HEADER,
  ProblemSchema,
  ROUTES,
  ReturnPreviewSchema,
  ReturnRecordedSchema,
  ReturnRefusedProblemSchema,
  ScanResponseSchema,
  route,
  type ReturnProblem,
  type ReturnRefusal,
} from '@app/contracts';
import { isoDate, type AnomalySeverity, type SafetyStatus } from '@app/domain';
import type { LoanRow } from '@app/fixtures';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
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

function equipment(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
}
const codeOf = (id: string) => store.dataset.equipment.find((e) => e.id === id)?.internalCode ?? '';

/** L'emprunt en cours d'un emprunteur. */
function openLoanOf(name: string): LoanRow {
  const borrower = store.dataset.borrowers.find((b) => `${b.firstName} ${b.lastName}` === name);
  const loan = store.dataset.loans.find(
    (l) => l.status === 'open' && l.borrowerId === borrower?.id,
  );
  if (!loan) throw new Error(name);
  return loan;
}
const openCodes = (name: string): string[] =>
  openLoanOf(name)
    .lines.filter((l) => l.returnedOn === undefined)
    .map((l) => codeOf(l.equipmentId));

/** Prêt perso de Léa Bernard, avec email et participation : un baudrier et un casque. */
const LEA = (): string[] => openCodes('Léa Bernard');
/** Sortie couenne, responsable Paul Lemoine : 12 dégaines et 2 cordes (S9, COR-00043). */
const COUENNE = (): string[] => openCodes('Paul Lemoine');
const first =
  (codes: () => string[], i = 0) =>
  (): string =>
    codes()[i] ?? '';
/** V2 : prêtable, pas emprunté. */
const V2 = 'BAU-00001';
/** S7 : Inès Robin, sans participation ni adresse. Le cas la fait emprunter V2 et BAU-00226. */
const lendToInes = (codes: readonly string[]) => () => {
  store.recordPersonalLoan(
    {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrowerId('Inès Robin') },
      lines: codes.map((c) => ({ equipmentId: equipment(c).id, accessMode: 'scan' })),
      dueOn: today,
    },
    '01938aaa-0000-7000-8000-0000000000f0',
  );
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

/** Ce que le retour écrit : un refus ne doit rien laisser. */
function counts() {
  const d = store.dataset;
  return {
    returnedLines: d.loans.flatMap((l) => l.lines).filter((l) => l.returnedOn !== undefined).length,
    closedLoans: d.loans.filter((l) => l.status === 'closed').length,
    events: d.events.length,
    anomalies: d.anomalies.length,
    outbox: store.outbox.length,
  };
}

const problem = (
  severity: AnomalySeverity,
  immobilize = severity !== 'minor',
  description = 'Fêlure sur la coque, côté gauche.',
): ReturnProblem => ({
  description,
  severity,
  immobilize,
  // [PROPOSITION du 07/12] Mineure : un manquant ; au-delà, un dégât et son état constaté.
  ...(severity === 'minor'
    ? { nature: 'other' as const }
    : { nature: 'damage' as const, physicalCondition: 'damaged' as const }),
});

// --- Aperçu ------------------------------------------------------------------------------------

describe('Rattachement avant validation : POST /v1/returns/preview (OPS-04)', () => {
  it('les codes de deux emprunts, mélangés : ce qui revient, ce qui manque, sans rien écrire', async () => {
    const lea = LEA();
    const couenne = COUENNE();
    const scanned = [couenne[0] ?? '', lea[1] ?? '', lea[0] ?? ''];
    const before = counts();

    const { status, json } = await post(ROUTES.returnPreview, { codes: scanned }, null);

    expect(status).toBe(200);
    const preview = ReturnPreviewSchema.parse(json);
    expect(preview.refused).toEqual([]);
    expect(preview.loans.map((l) => [l.kind, l.borrowerName])).toEqual([
      ['official_outing', 'Paul Lemoine'],
      ['personal', 'Léa Bernard'],
    ]);
    const [outing, personal] = preview.loans;
    expect(outing?.outing).toMatchObject({ title: 'Sortie couenne', startOn: '2026-11-28' });
    expect(outing?.returned.map((i) => i.code)).toEqual([couenne[0]]);
    expect(outing?.missing.map((i) => i.code)).toEqual(couenne.slice(1));
    expect(outing?.returned[0]).toMatchObject({ typeName: 'Dégaine' });
    expect(personal?.returned.map((i) => i.code)).toEqual([lea[1], lea[0]]);
    expect(personal?.missing).toEqual([]);
    expect(counts()).toEqual(before);
  });

  it.each([
    // code, raison
    [(): string => V2, { reason: 'not_on_loan' }],
    // RM-29 : un composant suit son ensemble ; c'est la dégaine qu'on scanne.
    [(): string => 'MOU-00152', { reason: 'attached_to_set', setCode: 'DEG-00151' }],
  ] as const)('refus mis à part, sans erreur : %s', async (code, refusal) => {
    const { status, json } = await post(ROUTES.returnPreview, { codes: [code(), LEA()[0]] }, null);
    expect(status).toBe(200);
    const preview = ReturnPreviewSchema.parse(json);
    expect(preview.refused).toEqual([{ code: code(), ...refusal }]);
    expect(preview.loans).toHaveLength(1);
  });

  it.each([['un lecteur', 'J. Durand', 403, 'auth.forbidden']] as const)(
    'refusé à %s',
    async (_, profile, status, code) => {
      asUser(profile);
      const r = await post(ROUTES.returnPreview, { codes: LEA() }, null);
      expect(r.status).toBe(status);
      expect(ProblemSchema.parse(r.json).code).toBe(code);
    },
  );
});

// --- Retour ------------------------------------------------------------------------------------

interface LineSpec {
  readonly code: () => string;
  readonly problem?: ReturnProblem;
}

interface ReturnCase {
  readonly name: string;
  readonly profile?: string;
  readonly setup?: () => void;
  readonly lines: () => readonly LineSpec[];
  readonly expected:
    | {
        readonly recorded: true;
        /** Par emprunt touché, dans l'ordre des scans : emprunteur, manquants, clos. */
        readonly loans: () => readonly { borrower: string; missing: string[]; closed: boolean }[];
        /** Emprunteurs qui reçoivent l'email des manquants. */
        readonly emailsTo?: readonly string[];
        /** RM-18 : emprunteurs à la participation toujours absente. */
        readonly participationMissing?: readonly string[];
        /** Statut de sécurité après le retour, pour les équipements signalés. */
        readonly safetyAfter?: Readonly<Record<string, SafetyStatus>>;
      }
    | {
        readonly recorded: false;
        readonly status: number;
        readonly code: string;
        readonly refused?: () => ReturnRefusal[];
      };
}

const lines =
  (...specs: (() => string)[]) =>
  () =>
    specs.map((code) => ({ code }));
const all = (codes: () => string[]) => () => codes().map((c) => ({ code: () => c }));

const RETURN_CASES: readonly ReturnCase[] = [
  {
    name: 'prêt perso rendu en entier : clos, aucun email (phase B, révision 99)',
    lines: all(LEA),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: [], closed: true }],
    },
  },
  {
    name: 'prêt perso rendu en partie : le manquant reste emprunté, email à l’emprunteur',
    lines: lines(first(LEA)),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: LEA().slice(1), closed: false }],
      emailsTo: ['Léa Bernard'],
    },
  },
  {
    name: 'deux emprunts mélangés, dans n’importe quel ordre : une dégaine et une corde de la sortie, Léa en entier',
    lines: () => [
      { code: () => COUENNE()[0] ?? '' },
      { code: () => LEA()[1] ?? '' },
      { code: () => 'COR-00043' },
      { code: () => LEA()[0] ?? '' },
    ],
    expected: {
      recorded: true,
      loans: () => [
        {
          borrower: 'Paul Lemoine',
          missing: COUENNE().filter((c) => c !== COUENNE()[0] && c !== 'COR-00043'),
          closed: false,
        },
        { borrower: 'Léa Bernard', missing: [], closed: true },
      ],
      emailsTo: ['Paul Lemoine'],
    },
  },
  {
    name: 'raquettes rendues en retard (S6) : clos',
    lines: all(() => openCodes('Hugo Lambert')),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Hugo Lambert', missing: [], closed: true }],
    },
  },
  {
    name: 'problème majeur : anomalie ouverte, équipement immobilisé (Q39, section 4)',
    lines: () => [
      { code: () => LEA()[0] ?? '' },
      { code: () => LEA()[1] ?? '', problem: problem('major') },
    ],
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: [], closed: true }],
      safetyAfter: { [LEA()[1] ?? '']: 'immobilized' },
    },
  },
  {
    name: 'problème critique : immobilisé',
    lines: () => [{ code: () => LEA()[1] ?? '', problem: problem('critical') }],
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: LEA().slice(0, 1), closed: false }],
      emailsTo: ['Léa Bernard'],
      safetyAfter: { [LEA()[1] ?? '']: 'immobilized' },
    },
  },
  {
    name: 'problème mineur : anomalie ouverte, l’équipement reste autorisé',
    lines: () => [
      { code: () => LEA()[0] ?? '', problem: problem('minor', false, 'Étiquette décollée.') },
      { code: () => LEA()[1] ?? '' },
    ],
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: [], closed: true }],
      safetyAfter: { [LEA()[0] ?? '']: 'authorized' },
    },
  },
  {
    name: 'problème mineur immobilisé quand même par la personne (Q39)',
    lines: () => [
      { code: () => LEA()[0] ?? '', problem: problem('minor', true, 'Boucle dure à serrer.') },
      { code: () => LEA()[1] ?? '' },
    ],
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: [], closed: true }],
      safetyAfter: { [LEA()[0] ?? '']: 'immobilized' },
    },
  },
  {
    name: 'participation toujours absente : avertissement, aucun email sans manquant (RM-18)',
    setup: lendToInes([V2]),
    lines: lines(() => V2),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Inès Robin', missing: [], closed: true }],
      participationMissing: ['Inès Robin'],
    },
  },
  {
    name: 'participation absente et manquant, sans adresse : avertissement, pas d’email',
    setup: lendToInes([V2, 'BAU-00226']),
    lines: lines(() => V2),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Inès Robin', missing: ['BAU-00226'], closed: false }],
      participationMissing: ['Inès Robin'],
    },
  },
  {
    name: 'participation enregistrée depuis le prêt : plus d’avertissement',
    setup: () => {
      lendToInes([V2])();
      store.recordParticipation(
        borrowerId('Inès Robin'),
        { paidOn: today },
        '01938aaa-0000-7000-8000-0000000000f1',
      );
    },
    lines: lines(() => V2),
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Inès Robin', missing: [], closed: true }],
    },
  },
  {
    name: 'refus : un équipement qui n’est pas emprunté, même avec un autre rendu',
    lines: lines(() => V2, first(LEA)),
    expected: {
      recorded: false,
      status: 422,
      code: 'return.not_on_loan',
      refused: () => [{ code: V2, reason: 'not_on_loan' }],
    },
  },
  {
    name: 'refus : un composant rattaché, c’est la dégaine qu’on scanne (RM-29)',
    lines: lines(() => 'MOU-00152'),
    expected: {
      recorded: false,
      status: 422,
      code: 'return.not_on_loan',
      refused: () => [{ code: 'MOU-00152', reason: 'attached_to_set', setCode: 'DEG-00151' }],
    },
  },
  {
    name: 'refus : un équipement inconnu',
    lines: lines(() => 'BAU-09999'),
    expected: { recorded: false, status: 404, code: 'equipment.not_found' },
  },
  {
    name: 'refus : un lecteur n’enregistre pas de retour (RM-21)',
    profile: 'J. Durand',
    lines: all(LEA),
    expected: { recorded: false, status: 403, code: 'auth.forbidden' },
  },
  {
    name: 'refus : Q39, un problème majeur sans immobilisation',
    lines: () => [{ code: () => LEA()[0] ?? '', problem: problem('major', false) }],
    expected: { recorded: false, status: 400, code: 'request.invalid' },
  },
  {
    name: 'retour enregistré par le trésorier et éditeur, non habilité EPI (S15)',
    profile: 'B. Morel',
    lines: () => [{ code: () => LEA()[0] ?? '', problem: problem('major') }],
    expected: {
      recorded: true,
      loans: () => [{ borrower: 'Léa Bernard', missing: LEA().slice(1), closed: false }],
      emailsTo: ['Léa Bernard'],
      safetyAfter: { [LEA()[0] ?? '']: 'immobilized' },
    },
  },
];

describe('Retour : POST /v1/returns (P6, RM-21)', () => {
  it.each(RETURN_CASES)('$name', async (c) => {
    c.setup?.();
    if (c.profile) asUser(c.profile);
    const specs = c.lines().map((l) => ({
      code: l.code(),
      ...(l.problem ? { problem: l.problem } : {}),
    }));
    const expectedLoans = c.expected.recorded ? c.expected.loans() : [];
    const safetyBefore = Object.fromEntries(
      specs.flatMap((s) => {
        const eq = store.dataset.equipment.find((e) => e.internalCode === s.code);
        return eq ? [[s.code, eq.safetyStatus]] : [];
      }),
    );
    const availabilityBefore = specs.map(
      (s) => store.dataset.equipment.find((e) => e.internalCode === s.code)?.availability,
    );
    const before = counts();

    const { status, json } = await post(ROUTES.returns, { lines: specs });

    if (!c.expected.recorded) {
      expect(status).toBe(c.expected.status);
      expect(ProblemSchema.parse(json).code).toBe(c.expected.code);
      // Un refus n'écrit rien.
      expect(counts()).toEqual(before);
      expect(
        specs.map(
          (s) => store.dataset.equipment.find((e) => e.internalCode === s.code)?.availability,
        ),
      ).toEqual(availabilityBefore);
      if (c.expected.refused) {
        expect(ReturnRefusedProblemSchema.parse(json).lines).toEqual(c.expected.refused());
      }
      return;
    }

    expect(status).toBe(201);
    const recorded = ReturnRecordedSchema.parse(json);
    const actor = c.profile ?? 'A. Roux';
    expect(recorded).toMatchObject({
      returnedOn: today,
      recordedAt: now.toISOString(),
      receivedBy: { displayName: actor },
    });

    // Rattachement : chaque emprunt touché, ses manquants, clos s'il ne manque rien.
    expect(
      recorded.loans.map((l) => ({
        borrower: l.borrowerName,
        missing: l.missing.map((i) => i.code),
        closed: l.closed,
      })),
    ).toEqual(expectedLoans);

    // Les rendus redeviennent disponibles, composants compris (RM-29) ; les manquants restent
    // empruntés. Les lignes rendues portent la date et le bénévole (phase C).
    for (const spec of specs) {
      const eq = equipment(spec.code);
      expect(eq.availability).toBe('available');
      for (const component of store.dataset.equipment.filter(
        (x) => x.parentEquipmentId === eq.id,
      )) {
        expect(component.availability).toBe('available');
      }
      const line = store.dataset.loans
        .flatMap((l) => l.lines)
        .findLast((l) => l.equipmentId === eq.id);
      expect(line).toMatchObject({ returnedOn: today, receivedBy: store.user.id });
    }
    for (const code of expectedLoans.flatMap((l) => l.missing)) {
      expect(equipment(code).availability).toBe('on_loan');
    }
    expect(counts().closedLoans).toBe(
      before.closedLoans + expectedLoans.filter((l) => l.closed).length,
    );

    // Un événement « retour » par équipement rendu, par scan (RM-21).
    const returnedEvents = recorded.events.filter((e) => e.eventType === 'returned');
    expect(returnedEvents.map((e) => codeOf(e.equipmentId))).toEqual(
      recorded.loans.flatMap((l) => l.returned.map((i) => i.code)),
    );
    for (const e of returnedEvents) {
      expect(e).toMatchObject({ accessMode: 'scan', actor: { displayName: actor } });
      expect(recorded.loans.map((l) => l.loanId)).toContain(e.loanId);
    }

    // Problèmes : une anomalie chacun, liée à son emprunt ; immobilisation selon Q39.
    const withProblem = specs.filter((s) => s.problem);
    expect(recorded.anomalies.map((a) => a.code)).toEqual(withProblem.map((s) => s.code));
    for (const spec of withProblem) {
      const p = spec.problem as ReturnProblem;
      const eq = equipment(spec.code);
      const anomaly = recorded.anomalies.find((a) => a.code === spec.code);
      const immobilizing = p.severity !== 'minor' || p.immobilize;
      expect(anomaly).toMatchObject({
        description: p.description,
        severity: p.severity,
        immobilizing,
      });
      expect(store.dataset.anomalies.find((a) => a.id === anomaly?.id)).toMatchObject({
        equipmentId: eq.id,
        status: 'open',
        severity: p.severity,
        immobilizing,
        loanId: anomaly?.loanId,
      });
      const types = recorded.events.filter((e) => e.equipmentId === eq.id).map((e) => e.eventType);
      const changed = safetyBefore[spec.code] !== eq.safetyStatus;
      expect(types).toEqual(['returned', 'anomaly_reported', ...(changed ? ['immobilized'] : [])]);
      expect(eq.safetyStatus).toBe(c.expected.safetyAfter?.[spec.code]);
      // La fiche montre l'anomalie ouverte.
      const scan = ScanResponseSchema.parse(
        await (await fetch(`${BASE}${route(ROUTES.scan, { code: spec.code })}`)).json(),
      );
      expect(scan.equipment.openAnomalies.map((a) => a.id)).toContain(anomaly?.id);
    }
    expect(counts().anomalies).toBe(before.anomalies + withProblem.length);
    expect(recorded.events).toHaveLength(
      specs.length +
        withProblem.length +
        recorded.anomalies.filter((a) => a.immobilizing && safetyBefore[a.code] !== 'immobilized')
          .length,
    );

    // RM-18 : la participation toujours absente, par emprunteur.
    expect(recorded.warnings.map((w) => [w.code, w.borrowerName, w.fiscalYear])).toEqual(
      (c.expected.participationMissing ?? []).map((name) => ['participation_missing', name, 2026]),
    );

    // Email des manquants, rangé dans la boîte d'envoi ; aucun sans manquant.
    const emailsTo = c.expected.emailsTo ?? [];
    expect(recorded.emails.map((e) => e.borrowerId)).toEqual(emailsTo.map(borrowerId));
    expect(counts().outbox).toBe(before.outbox + emailsTo.length);
    for (const { borrowerId: id, email } of recorded.emails) {
      const missing = recorded.loans.filter((l) => l.borrowerId === id).flatMap((l) => l.missing);
      expect(email.items).toEqual(missing.map((i) => ({ code: i.code, designation: i.typeName })));
      expect(email.to).toBe(store.dataset.borrowers.find((b) => b.id === id)?.email);
      for (const i of missing) expect(email.text).toContain(i.code);
      expect(email.text).toContain('02/12/2026');
    }
  });

  it('refuse un corps invalide sans rien écrire', async () => {
    const before = counts();
    const { status, json } = await post(ROUTES.returns, { lines: [] });
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
    expect(counts()).toEqual(before);
  });

  it('un équipement rendu se prête de nouveau ; un rendu deux fois est refusé', async () => {
    const lea = LEA();
    expect((await post(ROUTES.returns, { lines: lea.map((code) => ({ code })) })).status).toBe(201);
    const scan = ScanResponseSchema.parse(
      await (await fetch(`${BASE}${route(ROUTES.scan, { code: lea[0] ?? '' })}`)).json(),
    );
    expect(scan.equipment.availability).toBe('available');
    expect(scan.equipment.currentLoan).toBeUndefined();
    expect(scan.actions).not.toContain('return');

    const again = await post(ROUTES.returns, { lines: [{ code: lea[0] }] });
    expect(again.status).toBe(422);
    expect(ReturnRefusedProblemSchema.parse(again.json).lines).toEqual([
      { code: lea[0], reason: 'not_on_loan' },
    ]);
  });
});

// --- Envoi répété ----------------------------------------------------------------------------

describe('Envoi répété : clé d’idempotence (phase D, opérations en rafale)', () => {
  it('même clé, même retour : même réponse, rien d’écrit deux fois', async () => {
    const key = newKey();
    const body = { lines: [{ code: LEA()[0] }] };
    const before = counts();
    const r1 = await post(ROUTES.returns, body, key);
    const r2 = await post(ROUTES.returns, body, key);
    expect(r1.status).toBe(201);
    expect(r2.json).toEqual(r1.json);
    expect(counts()).toEqual({
      ...before,
      returnedLines: before.returnedLines + 1,
      events: before.events + 1,
      outbox: before.outbox + 1,
    });
  });

  it('même clé pour un autre retour : refusé', async () => {
    const key = newKey();
    const lea = LEA();
    await post(ROUTES.returns, { lines: [{ code: lea[0] }] }, key);
    const r = await post(ROUTES.returns, { lines: [{ code: lea[1] }] }, key);
    expect(r.status).toBe(422);
    expect(ProblemSchema.parse(r.json).code).toBe('idempotency.key_reused');
  });

  it.each([
    ['sans clé', null, 'idempotency.key_missing'],
    ['clé mal formée', 'abc', 'idempotency.key_invalid'],
  ])('%s : refusé avant toute écriture', async (_, key, code) => {
    const before = counts();
    const { status, json } = await post(ROUTES.returns, { lines: [{ code: LEA()[0] }] }, key);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(counts()).toEqual(before);
  });
});
