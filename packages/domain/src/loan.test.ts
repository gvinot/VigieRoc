import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import type { EndOfLife } from './lifespan';
import {
  DEFAULT_OUTING_MARGIN_DAYS,
  dueOnRefusal,
  endOfLifeBeforeReturn,
  loanPeriodWithMargin,
  modelOutingMarginDays,
  PERSONAL_LOAN_REFUSALS,
  personalLoanRefusal,
  reservationsAtRisk,
  type LoanReservationCheck,
} from './loan';
import type { ReservationClaim } from './outing';

const known = (date: string): EndOfLife => ({
  kind: 'known',
  date: d(date),
  boundBy: 'manufacture',
});

describe('Q34 (validé le 29/11) : date limite avant le retour prévu, un avertissement sans blocage', () => {
  it.each([
    // retour prévu, date limite, date à signaler
    ['2026-12-14', known('2026-12-10'), '2026-12-10'],
    ['2026-12-11', known('2026-12-10'), '2026-12-10'],
    // H1 : la date limite est le dernier jour d'utilisation ; le rendre ce jour-là est en règle.
    ['2026-12-10', known('2026-12-10'), undefined],
    ['2026-12-09', known('2026-12-10'), undefined],
    ['2026-12-14', { kind: 'none', reason: 'not_ppe' } as const, undefined],
    ['2026-12-14', { kind: 'undetermined', missing: ['manufacture_date'] } as const, undefined],
  ] as const)('retour le %s, %o : %s', (dueOn, endOfLife, expected) => {
    expect(endOfLifeBeforeReturn(d(dueOn), endOfLife)).toBe(expected);
  });
});

describe('RM-20 modifiée le 05/12 : la date de retour d’un emprunt', () => {
  const today = d('2026-12-05');
  it.each([
    // nature, date de retour, refus
    ['personal', undefined, 'due_required'],
    ['personal', '2026-12-05', undefined],
    ['personal', '2026-12-20', undefined],
    // Pas de date dans le passé (H9, validée le 03/12).
    ['personal', '2026-12-04', 'due_before_loan'],
    // Une sortie officielle garde la fin de sortie par défaut : sans date dans la demande, elle
    // est acceptée.
    ['official_outing', undefined, undefined],
    ['official_outing', '2026-12-07', undefined],
    ['official_outing', '2026-12-04', 'due_before_loan'],
  ] as const)('%s, retour le %s : %s', (kind, dueOn, refusal) => {
    expect(dueOnRefusal(kind, dueOn === undefined ? undefined : d(dueOn), today)).toBe(refusal);
  });
});

describe('[PROPOSITION de Guillaume du 06/12, H112] prêt perso et réservations : un avertissement, jamais un blocage', () => {
  // Le prêt part le 06/12. À Aplemont, 6 baudriers prêtables ; une sortie du 10/12 au 11/12 en
  // réserve 4.
  const aplemont = 'aplemont';
  const louisBlanc = 'louis-blanc';
  const BAU = 'baudrier';
  const CAS = 'casque';
  const sortie = (
    startOn: string,
    endOn: string,
    quantity: number,
    over: Partial<ReservationClaim> = {},
  ): ReservationClaim => ({
    outingId: `sortie-${startOn}`,
    siteId: aplemont,
    typeId: BAU,
    quantity,
    period: { startOn: d(startOn), endOn: d(endOn) },
    ...over,
  });
  const check = (over: Partial<LoanReservationCheck>): LoanReservationCheck => ({
    loanedOn: d('2026-12-06'),
    dueOn: d('2026-12-12'),
    marginDays: 0,
    units: [{ siteId: aplemont, typeId: BAU }],
    loanable: [
      { siteId: aplemont, typeId: BAU, count: 6 },
      { siteId: louisBlanc, typeId: BAU, count: 1 },
      { siteId: aplemont, typeId: CAS, count: 2 },
    ],
    claims: [sortie('2026-12-10', '2026-12-11', 4)],
    ...over,
  });
  const baudriers = (n: number, siteId = aplemont) =>
    Array.from({ length: n }, () => ({ siteId, typeId: BAU }));

  it.each<[string, Partial<LoanReservationCheck>, { reserved: number; after: number } | undefined]>(
    [
      // Retour le 08/12, la sortie commence le 10/12.
      ['sans chevauchement', { dueOn: d('2026-12-08') }, undefined],
      [
        'sans chevauchement, la sortie finie avant le prêt',
        { claims: [sortie('2026-12-01', '2026-12-05', 6)] },
        undefined,
      ],
      // 6 prêtables, 1 prêté : il en reste 5 pour 4 réservés.
      ['chevauchement, stock suffisant', {}, undefined],
      // 6 prêtables, 2 prêtés : il en reste 4 pour 4 réservés.
      ['stock juste suffisant', { units: baudriers(2) }, undefined],
      ['stock insuffisant d’une unité', { units: baudriers(3) }, { reserved: 4, after: 3 }],
      ['tout le stock prêté', { units: baudriers(6) }, { reserved: 4, after: 0 }],
      // Le retour tombe la veille de la sortie : la marge de 2 jours crée le chevauchement.
      ['retour la veille, sans marge', { dueOn: d('2026-12-09'), units: baudriers(3) }, undefined],
      [
        'retour la veille, une marge de 1 jour crée le chevauchement',
        { dueOn: d('2026-12-09'), marginDays: 1, units: baudriers(3) },
        { reserved: 4, after: 3 },
      ],
      [
        'retour deux jours avant, une marge de 1 jour ne suffit pas',
        { dueOn: d('2026-12-08'), marginDays: 1, units: baudriers(3) },
        undefined,
      ],
      [
        'retour le jour du début de la sortie',
        { dueOn: d('2026-12-10'), units: baudriers(3) },
        { reserved: 4, after: 3 },
      ],
      // La réservation est à Aplemont, le prêt à Louis Blanc.
      ['autre site', { units: baudriers(1, louisBlanc) }, undefined],
      [
        'autre type',
        {
          units: [
            { siteId: aplemont, typeId: CAS },
            { siteId: aplemont, typeId: CAS },
          ],
        },
        undefined,
      ],
      // RM-27 : deux réservations qui chevauchent le prêt s'additionnent.
      [
        'deux sorties pendant le prêt',
        {
          units: baudriers(2),
          claims: [sortie('2026-12-10', '2026-12-11', 4), sortie('2026-12-12', '2026-12-12', 1)],
        },
        { reserved: 5, after: 4 },
      ],
      // Un stock déjà sous la réservation reste signalé.
      [
        'stock déjà insuffisant',
        { claims: [sortie('2026-12-10', '2026-12-11', 8)] },
        { reserved: 8, after: 5 },
      ],
      // Décision du 06/12 : la marge du modèle remplace celle du club pour ses unités.
      [
        'retour la veille, le modèle a une marge de 1 jour, le club aucune',
        {
          dueOn: d('2026-12-09'),
          units: Array.from({ length: 3 }, () => ({
            siteId: aplemont,
            typeId: BAU,
            marginDays: 1,
          })),
        },
        { reserved: 4, after: 3 },
      ],
      [
        'retour la veille, le modèle a une marge de 0 jour, le club 1 : celle du modèle',
        {
          dueOn: d('2026-12-09'),
          marginDays: 1,
          units: Array.from({ length: 3 }, () => ({
            siteId: aplemont,
            typeId: BAU,
            marginDays: 0,
          })),
        },
        undefined,
      ],
      [
        'retour la veille, modèle sans marge : celle du club, 1 jour',
        { dueOn: d('2026-12-09'), marginDays: 1, units: baudriers(3) },
        { reserved: 4, after: 3 },
      ],
      // [HYPOTHÈSE H120] Deux modèles d'un même type : la marge la plus longue vaut pour le type.
      [
        'retour la veille, deux modèles, l’un avec 1 jour : la plus longue',
        {
          dueOn: d('2026-12-09'),
          units: [...baudriers(2), { siteId: aplemont, typeId: BAU, marginDays: 1 }],
        },
        { reserved: 4, after: 3 },
      ],
      [
        'une marge négative compte pour 0',
        { dueOn: d('2026-12-10'), marginDays: -3, units: baudriers(3) },
        { reserved: 4, after: 3 },
      ],
    ],
  )('%s', (_, over, expected) => {
    const risks = reservationsAtRisk(check(over));
    if (!expected) {
      expect(risks).toEqual([]);
      return;
    }
    expect(risks).toHaveLength(1);
    expect(risks[0]).toMatchObject({
      siteId: aplemont,
      typeId: BAU,
      reserved: expected.reserved,
      loanableAfter: expected.after,
    });
  });

  it('les réservations nommées, la plus proche d’abord, pour dire la sortie et sa date', () => {
    const [risk] = reservationsAtRisk(
      check({
        units: baudriers(4),
        claims: [sortie('2026-12-12', '2026-12-13', 1), sortie('2026-12-10', '2026-12-11', 2)],
      }),
    );
    expect(risk?.claims.map((c) => c.outingId)).toEqual(['sortie-2026-12-10', 'sortie-2026-12-12']);
  });

  it('un type par site, même avec plusieurs sites et types dans le prêt', () => {
    const risks = reservationsAtRisk(
      check({
        units: [...baudriers(3), ...baudriers(1, louisBlanc), { siteId: aplemont, typeId: CAS }],
        claims: [
          sortie('2026-12-10', '2026-12-11', 4),
          sortie('2026-12-10', '2026-12-11', 1, { siteId: louisBlanc }),
          sortie('2026-12-10', '2026-12-11', 2, { typeId: CAS }),
        ],
      }),
    );
    expect(risks.map((r) => [r.siteId, r.typeId, r.reserved, r.loanableAfter])).toEqual([
      [aplemont, BAU, 4, 3],
      [louisBlanc, BAU, 1, 0],
      [aplemont, CAS, 2, 1],
    ]);
  });

  it.each([
    // marge du modèle, marge du club, marge retenue
    [undefined, 0, 0],
    [undefined, 2, 2],
    [3, 0, 3],
    [0, 2, 0],
  ] as const)('décision du 06/12 : modèle %s, club %s, marge %s', (model, club, expected) => {
    expect(modelOutingMarginDays(model, club)).toBe(expected);
  });

  it('[HYPOTHÈSE H113] la marge vaut 0 par défaut ; la période va du prêt au retour, plus la marge', () => {
    expect(DEFAULT_OUTING_MARGIN_DAYS).toBe(0);
    expect(loanPeriodWithMargin(d('2026-12-06'), d('2026-12-09'), 0)).toEqual({
      startOn: '2026-12-06',
      endOn: '2026-12-09',
    });
    expect(loanPeriodWithMargin(d('2026-12-06'), d('2026-12-30'), 3)).toEqual({
      startOn: '2026-12-06',
      endOn: '2027-01-02',
    });
  });
});

describe('Décision du 08/12 (Q76) : un mineur n’emprunte pas pour une sortie perso', () => {
  it.each([
    // majorité confirmée → refus
    [true, undefined],
    [false, 'not_adult'],
  ] as const)('majorité confirmée %s : %s', (adultConfirmed, expected) => {
    expect(personalLoanRefusal(adultConfirmed)).toBe(expected);
  });

  it('le refus est l’un de ceux que le contrat connaît', () => {
    expect(PERSONAL_LOAN_REFUSALS).toContain(personalLoanRefusal(false));
  });
});
