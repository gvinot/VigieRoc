import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  contributionRefusal,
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
