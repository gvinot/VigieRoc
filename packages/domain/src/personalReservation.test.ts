import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  acceptedLinesRefusal,
  allocationRefusal,
  cancellationEmailRecipient,
  cancellationRefusal,
  declinedLines,
  contributionRefusal,
  movesBeforeHandover,
  proposedAllocation,
  DEFAULT_REQUEST_EXPIRY_DAYS,
  isRequestExpired,
  personalOccupiedPeriod,
  personalRequestRefusal,
  requestExpiresOn,
  reservableVerdictDate,
  reservationEligibility,
  typeMarginDays,
} from './personalReservation';

describe('P11, étape 4 : le droit de réserver selon la situation (section 11, Q65, H161)', () => {
  it.each([
    // majeur, licence, cotisation → résultat
    [true, true, true, { allowed: true, contributionReminder: false }],
    [true, true, false, { allowed: true, contributionReminder: true }],
    [true, false, true, { allowed: false, refusal: 'licence_unpaid' }],
    [true, false, false, { allowed: false, refusal: 'licence_unpaid' }],
    [false, true, true, { allowed: false, refusal: 'not_adult' }],
    [false, true, false, { allowed: false, refusal: 'not_adult' }],
    [false, false, true, { allowed: false, refusal: 'not_adult' }],
    [false, false, false, { allowed: false, refusal: 'not_adult' }],
  ] as const)(
    'majeur %s, licence %s, cotisation %s',
    (adultConfirmed, licencePaid, contributionPaid, expected) => {
      expect(reservationEligibility({ adultConfirmed, licencePaid, contributionPaid })).toEqual(
        expected,
      );
    },
  );

  it('la cotisation seule ne remplace pas la licence', () => {
    expect(
      reservationEligibility({ adultConfirmed: true, licencePaid: false, contributionPaid: true })
        .allowed,
    ).toBe(false);
  });
});

describe('La cotisation emprunt d’un adhérent non majeur (décision du 08/12, H171)', () => {
  it.each([
    // majorité confirmée → refus
    [true, undefined],
    [false, 'not_adult'],
  ] as const)('majeur %s : %s', (adultConfirmed, expected) => {
    expect(contributionRefusal(adultConfirmed)).toBe(expected);
  });

  it('un mineur ne peut ni noter sa cotisation ni réserver, quelle que soit sa licence', () => {
    for (const licencePaid of [true, false]) {
      expect(contributionRefusal(false)).toBe('not_adult');
      expect(
        reservationEligibility({ adultConfirmed: false, licencePaid, contributionPaid: false }),
      ).toEqual({ allowed: false, refusal: 'not_adult' });
    }
  });
});

describe('P11 : les dates d’une demande (H162)', () => {
  const today = d('2026-12-08');
  it.each([
    ['d’un jour, aujourd’hui', '2026-12-08', '2026-12-08', undefined],
    ['à venir', '2026-12-12', '2026-12-14', undefined],
    ['fin avant le début', '2026-12-14', '2026-12-12', 'end_before_start'],
    ['commencée hier', '2026-12-07', '2026-12-09', 'start_in_past'],
  ] as const)('%s', (_label, startOn, endOn, expected) => {
    expect(personalRequestRefusal({ startOn: d(startOn), endOn: d(endOn) }, today)).toBe(expected);
  });
});

describe('Q67 : l’expiration d’une demande sans réponse ([PROPOSITION] 7 jours, H164)', () => {
  it('7 jours par défaut', () => {
    expect(DEFAULT_REQUEST_EXPIRY_DAYS).toBe(7);
  });

  it.each([
    ['sortie lointaine : 7 jours', '2026-12-01', '2026-12-30', 7, '2026-12-08'],
    ['sortie dans 5 jours : la veille', '2026-12-01', '2026-12-06', 7, '2026-12-05'],
    [
      'sortie le 9e jour : 7 jours, la veille est plus tard',
      '2026-12-01',
      '2026-12-10',
      7,
      '2026-12-08',
    ],
    [
      'sortie le 8e jour : la veille et le 7e jour se confondent',
      '2026-12-01',
      '2026-12-09',
      7,
      '2026-12-08',
    ],
    ['sortie le lendemain : le jour même', '2026-12-01', '2026-12-02', 7, '2026-12-01'],
    ['sortie le jour même : le jour même', '2026-12-01', '2026-12-01', 7, '2026-12-01'],
    ['délai du club de 3 jours', '2026-12-01', '2026-12-30', 3, '2026-12-04'],
    ['délai négatif : compté 0', '2026-12-01', '2026-12-30', -2, '2026-12-01'],
  ] as const)('%s', (_label, requestedOn, startOn, days, expected) => {
    expect(requestExpiresOn(d(requestedOn), d(startOn), days)).toBe(expected);
  });

  it.each([
    ['avant le dernier jour', '2026-12-07', false],
    ['le dernier jour, on peut encore répondre', '2026-12-08', false],
    ['le lendemain, expirée', '2026-12-09', true],
  ] as const)('%s', (_label, today, expected) => {
    expect(isRequestExpired(d('2026-12-08'), d(today))).toBe(expected);
  });
});

describe('P11, étape 3 : le réservable (RM-17, RM-27, marge, H162)', () => {
  const today = d('2026-12-08');
  it.each([
    ['la fin d’une période à venir', '2026-12-12', '2026-12-14', '2026-12-14'],
    ['un jour, aujourd’hui', '2026-12-08', '2026-12-08', '2026-12-08'],
    ['une période déjà passée : aujourd’hui', '2026-12-01', '2026-12-03', '2026-12-08'],
  ] as const)('le verdict se lit à %s', (_label, startOn, endOn, expected) => {
    expect(reservableVerdictDate({ startOn: d(startOn), endOn: d(endOn) }, today)).toBe(expected);
  });

  it.each([
    ['aucun modèle n’a de marge : celle du club', [undefined, undefined], 1, 1],
    ['un modèle à 3 jours : la plus longue', [undefined, 3], 1, 3],
    ['un modèle à 0 jour, club à 2 : la plus longue', [0, undefined], 2, 2],
    ['sans unité : celle du club', [], 2, 2],
    ['une marge négative compte pour 0', [-4], -1, 0],
  ] as const)('%s', (_label, models, club, expected) => {
    expect(typeMarginDays(models, club)).toBe(expected);
  });

  it.each([
    ['sans marge', 0, '2026-12-14'],
    ['2 jours de marge', 2, '2026-12-16'],
    ['une marge négative compte pour 0', -1, '2026-12-14'],
  ] as const)('période occupée %s', (_label, margin, endOn) => {
    expect(
      personalOccupiedPeriod({ startOn: d('2026-12-12'), endOn: d('2026-12-14') }, margin),
    ).toEqual({ startOn: d('2026-12-12'), endOn: d(endOn) });
  });
});

describe('Réserver sur plusieurs sites : la répartition préremplie (décision du 12/12)', () => {
  // Aplemont (AP) et Louis Blanc (LB), les deux sites qui prêtent.
  const at = (ap: number, lb: number) => [
    { siteId: 'AP', available: ap },
    { siteId: 'LB', available: lb },
  ];

  it.each([
    // quantité, lieu de remise, disponibles AP et LB, répartition
    ['tout au lieu de remise', 3, 'LB', at(5, 4), [{ siteId: 'LB', quantity: 3 }]],
    [
      'le lieu de remise d’abord, le reste sur l’autre site coché',
      4,
      'LB',
      at(5, 2),
      [
        { siteId: 'LB', quantity: 2 },
        { siteId: 'AP', quantity: 2 },
      ],
    ],
    ['rien au lieu de remise', 2, 'LB', at(5, 0), [{ siteId: 'AP', quantity: 2 }]],
    // [HYPOTHÈSE H180] Ce que le stock ne couvre pas reste au lieu de remise (Q71).
    [
      'au-delà du disponible : le manque au lieu de remise',
      6,
      'AP',
      at(1, 2),
      [
        { siteId: 'AP', quantity: 4 },
        { siteId: 'LB', quantity: 2 },
      ],
    ],
    ['rien de disponible', 2, 'AP', at(0, 0), [{ siteId: 'AP', quantity: 2 }]],
    [
      'un lieu de remise que l’adhérent n’a pas coché',
      3,
      'AP',
      [{ siteId: 'LB', available: 2 }],
      [
        { siteId: 'AP', quantity: 1 },
        { siteId: 'LB', quantity: 2 },
      ],
    ],
  ] as const)('%s', (_label, quantity, pickup, sites, expected) => {
    expect(proposedAllocation(quantity, pickup, sites)).toEqual(expected);
  });

  const lines = [
    { typeId: 'COR', quantity: 4 },
    { typeId: 'CAS', quantity: 2 },
  ];
  const part = (typeId: string, siteId: string, quantity: number) => ({ typeId, siteId, quantity });

  it.each([
    [
      'chaque type en entier',
      [part('COR', 'LB', 2), part('COR', 'AP', 2), part('CAS', 'LB', 2)],
      undefined,
    ],
    [
      'une part vide ne compte pas',
      [part('COR', 'LB', 4), part('CAS', 'LB', 2), part('CAS', 'AP', 0)],
      undefined,
    ],
    [
      'un type réparti en partie',
      [part('COR', 'LB', 3), part('CAS', 'LB', 2)],
      'quantity_mismatch',
    ],
    ['un type réparti au-delà', [part('COR', 'LB', 5), part('CAS', 'LB', 2)], 'quantity_mismatch'],
    ['un type oublié', [part('COR', 'LB', 4)], 'quantity_mismatch'],
    [
      'un type pas demandé',
      [part('COR', 'LB', 4), part('CAS', 'LB', 2), part('BAU', 'LB', 1)],
      'quantity_mismatch',
    ],
    [
      'un site ni coché ni lieu de remise',
      [part('COR', 'DES', 4), part('CAS', 'LB', 2)],
      'site_not_allowed',
    ],
  ] as const)('répartition modifiée, %s → %s', (_label, allocation, expected) => {
    expect(allocationRefusal(lines, allocation, ['LB', 'AP'])).toBe(expected);
  });

  it.each([
    ['tout au lieu de remise : rien à déplacer', [part('COR', 'LB', 4)], []],
    [
      '2 cordes d’Aplemont vers Louis Blanc',
      [part('COR', 'LB', 2), part('COR', 'AP', 2), part('CAS', 'LB', 1)],
      [part('COR', 'AP', 2)],
    ],
    ['une part vide ne se déplace pas', [part('COR', 'LB', 4), part('COR', 'AP', 0)], []],
  ] as const)('à déplacer avant la remise, %s', (_label, allocation, expected) => {
    expect(movesBeforeHandover(allocation, 'LB')).toEqual(expected);
  });
});

describe('Q73 : annuler une réservation perso (réponse du club du 12/12)', () => {
  it.each([
    // état, qui annule, motif, refus
    ['requested', 'member', undefined, undefined],
    ['approved', 'member', undefined, undefined],
    ['approved', 'member', 'Sortie reportée', undefined],
    // Jusqu'au retrait : retirée, elle ne s'annule plus.
    ['fulfilled', 'member', undefined, 'not_cancellable'],
    ['refused', 'member', undefined, 'not_cancellable'],
    ['expired', 'member', undefined, 'not_cancellable'],
    ['cancelled', 'member', undefined, 'not_cancellable'],
    // Le responsable annule une réservation acceptée, avec un motif.
    ['approved', 'manager', 'Cordes parties en stage', undefined],
    ['approved', 'manager', undefined, 'reason_required'],
    ['approved', 'manager', '   ', 'reason_required'],
    // [HYPOTHÈSE H182] Une demande en attente, il la refuse.
    ['requested', 'manager', 'Motif', 'not_cancellable'],
    ['fulfilled', 'manager', 'Motif', 'not_cancellable'],
  ] as const)('%s, par %s, motif %j → %s', (status, by, reason, expected) => {
    expect(cancellationRefusal(status, by, reason)).toBe(expected);
  });
});

describe('Q82 : qui est prévenu d’une annulation (décision du 16/12)', () => {
  it.each([
    // état avant, qui annule, a-t-il accepté lui-même, destinataire
    ['approved', 'member', false, 'manager'],
    // [HYPOTHÈSE H227] Réservée d'office par lui-même : il ne s'écrit pas.
    ['approved', 'member', true, undefined],
    // Une demande pas encore acceptée ne prévient personne (H182).
    ['requested', 'member', false, undefined],
    // Q73 : le responsable annule, l'adhérent est prévenu.
    ['approved', 'manager', false, 'member'],
    ['approved', 'manager', true, 'member'],
  ] as const)('%s, annulée par %s, acceptée par lui %s → %s', (status, by, own, expected) => {
    expect(cancellationEmailRecipient(status, by, own)).toBe(expected);
  });
});

describe('Q81 : accepter une partie d’une demande (décision du 16/12)', () => {
  const requested = [
    { typeId: 'COR', quantity: 2 },
    { typeId: 'CAS', quantity: 3 },
  ];
  const q = (cor: number, cas: number) => [
    { typeId: 'COR', quantity: cor },
    { typeId: 'CAS', quantity: cas },
  ];

  it.each([
    ['tout accepté', q(2, 3), undefined],
    ['un type réduit', q(2, 1), undefined],
    ['un type à 0, l’autre accepté', q(0, 3), undefined],
    ['les deux réduits', q(1, 1), undefined],
    ['au-dessus de la demande', q(3, 3), 'above_requested'],
    ['réduit et au-dessus', q(1, 4), 'above_requested'],
    ['tout à 0 : c’est un refus', q(0, 0), 'nothing_accepted'],
    ['quantité négative', q(-1, 3), 'invalid_quantity'],
    ['quantité non entière', q(1.5, 3), 'invalid_quantity'],
    // [HYPOTHÈSE H225] Chaque type demandé une fois, et aucun autre.
    ['un type oublié', [{ typeId: 'COR', quantity: 2 }], 'type_mismatch'],
    ['un type deux fois', [...q(1, 3), { typeId: 'COR', quantity: 1 }], 'type_mismatch'],
    [
      'un type pas demandé',
      [
        { typeId: 'COR', quantity: 2 },
        { typeId: 'BAU', quantity: 3 },
      ],
      'type_mismatch',
    ],
  ] as const)('%s → %s', (_label, accepted, expected) => {
    expect(acceptedLinesRefusal(requested, accepted)).toBe(expected);
  });

  it.each([
    ['tout accepté : rien de refusé', q(2, 3), []],
    ['un type réduit', q(2, 1), [{ typeId: 'CAS', quantity: 2 }]],
    ['un type à 0', q(0, 3), [{ typeId: 'COR', quantity: 2 }]],
    [
      'les deux réduits, dans l’ordre de la demande',
      q(1, 2),
      [
        { typeId: 'COR', quantity: 1 },
        { typeId: 'CAS', quantity: 1 },
      ],
    ],
    [
      'un type absent de l’acceptation',
      [{ typeId: 'CAS', quantity: 3 }],
      [{ typeId: 'COR', quantity: 2 }],
    ],
  ] as const)('ce qui n’est pas accepté, %s', (_label, accepted, expected) => {
    expect(declinedLines(requested, accepted)).toEqual(expected);
  });

  it('la répartition suit les quantités acceptées', () => {
    const part = (typeId: string, siteId: string, quantity: number) => ({
      typeId,
      siteId,
      quantity,
    });
    const accepted = q(0, 2);
    expect(
      allocationRefusal(accepted, [part('CAS', 'LB', 1), part('CAS', 'AP', 1)], ['LB', 'AP']),
    ).toBeUndefined();
    // Une part pour un type accepté à 0, ou la quantité demandée au lieu de l'acceptée : refusé.
    expect(
      allocationRefusal(accepted, [part('COR', 'LB', 2), part('CAS', 'LB', 2)], ['LB', 'AP']),
    ).toBe('quantity_mismatch');
    expect(allocationRefusal(accepted, [part('CAS', 'LB', 3)], ['LB', 'AP'])).toBe(
      'quantity_mismatch',
    );
  });
});
