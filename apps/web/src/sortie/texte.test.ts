/**
 * Textes des sorties officielles (P3, P4), par tables de cas : ce que l'API a compté, mis en
 * phrases comme dans les maquettes SortieReserver, SortieReservee, RemiseRefus et RemiseValider.
 */
import type { HandoverProgress, OutingReservationLine } from '@app/contracts';
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  availabilityText,
  elsewhereText,
  handoverShortageText,
  periodText,
  progressCount,
  remainingText,
  reservationPeriodsText,
  reservedText,
  shortagesText,
  typeName,
} from './texte';

/** La période d'une réservation, sans effet sur ces textes. */
const PERIOD = { startOn: isoDate('2026-12-06'), endOn: isoDate('2026-12-07') };

const NBSP_COLON = ' :';

describe('typeName : le nom du type, accordé', () => {
  it.each([
    ['Corde à simple', 6, 'Cordes à simple'],
    ['Corde à simple', 1, 'Corde à simple'],
    ['Dégaine', 24, 'Dégaines'],
    ['Frein d’assurage', 2, 'Freins d’assurage'],
    ['Raquettes', 4, 'Raquettes'],
    ['DVA', 5, 'DVA'],
  ])('%s, %i : %s', (name, n, expected) => {
    expect(typeName(name, n)).toBe(expected);
  });
});

describe('Réservation (maquettes SortieReserver, SortieReservee)', () => {
  it.each([
    ['2026-12-06', '2026-12-07', 'Du 06/12 au 07/12/2026'],
    ['2026-12-31', '2027-01-01', 'Du 31/12/2026 au 01/01/2027'],
    ['2026-12-06', '2026-12-06', 'Le 06/12/2026'],
  ])('période du %s au %s : %s', (start, end, expected) => {
    expect(periodText(start, end)).toBe(expected);
  });

  it.each([
    [[], undefined],
    [[['2026-12-06', '2026-12-07']], 'Réservé du 06/12 au 07/12/2026'],
    [[['2026-12-06', '2026-12-06']], 'Réservé le 06/12/2026'],
    // Deux sites, la même période : une seule fois ; deux périodes, la plus tôt d'abord.
    [
      [
        ['2026-12-06', '2026-12-07'],
        ['2026-12-06', '2026-12-07'],
      ],
      'Réservé du 06/12 au 07/12/2026',
    ],
    [
      [
        ['2026-12-06', '2026-12-07'],
        ['2026-12-01', '2026-12-07'],
      ],
      'Réservé du 01/12 au 07/12/2026, du 06/12 au 07/12/2026',
    ],
  ] as const)('période des réservations %j : %s (demande du 05/12)', (periods, expected) => {
    const lines = periods.map(([startOn, endOn]) => ({
      startOn: isoDate(startOn),
      endOn: isoDate(endOn),
    }));
    expect(reservationPeriodsText(lines)).toBe(expected);
  });

  it.each([
    [7, 6, '7 disponibles'],
    [1, 0, '1 disponible'],
    [6, 8, `6 disponibles${NBSP_COLON} il en manque 2`],
    [0, 3, `0 disponible${NBSP_COLON} il en manque 3`],
  ])('%i disponibles, %i demandés : %s', (available, requested, expected) => {
    expect(availabilityText(available, requested)).toBe(expected);
  });

  it.each([
    [
      [{ siteName: 'Louis Blanc', available: 4 }],
      '4 baudriers sont disponibles à Louis Blanc sur la période.',
    ],
    [
      [{ siteName: 'Louis Blanc', available: 1 }],
      '1 baudrier est disponible à Louis Blanc sur la période.',
    ],
    [
      [
        { siteName: 'Louis Blanc', available: 4 },
        { siteName: 'Caucriauville', available: 2 },
      ],
      'Sur la période, 4 baudriers à Louis Blanc, 2 baudriers à Caucriauville.',
    ],
    [[], undefined],
  ])('ailleurs %o : %s', (elsewhere, expected) => {
    expect(elsewhereText('Baudrier', elsewhere)).toBe(expected);
  });

  it('un nom en plusieurs mots garde son « à »', () => {
    expect(elsewhereText('Corde à simple', [{ siteName: 'Louis Blanc', available: 1 }])).toBe(
      '1 corde à simple est disponible à Louis Blanc sur la période.',
    );
  });

  const line = (quantity: number, missing: number): OutingReservationLine => ({
    ...PERIOD,
    typeId: 't',
    typeName: 'Baudrier',
    siteId: 's',
    siteName: 'Aplemont',
    quantity,
    missing,
  });
  it.each([
    [line(6, 0), '6, Aplemont'],
    [line(8, 2), '8, Aplemont · 2 manquent'],
    [line(3, 1), '3, Aplemont · 1 manque'],
  ])('%o : %s', (l, expected) => {
    expect(reservedText(l)).toBe(expected);
  });
});

describe('Remise (maquettes RemiseRefus, RemiseValider, RemiseEnregistree)', () => {
  it.each([
    ['Corde à simple', 3, 'Aplemont', '3 autres cordes à simple prêtables à Aplemont.'],
    ['Corde à simple', 1, 'Aplemont', '1 autre corde à simple prêtable à Aplemont.'],
    ['Dégaine', 0, 'Louis Blanc', 'Plus de dégaines prêtables à Louis Blanc.'],
  ])('refus, %s, %i restent à %s : %s', (name, remaining, site, expected) => {
    expect(remainingText(name, remaining, site)).toBe(expected);
  });

  const p = (typeId: string, name: string, reserved: number, handedOver: number) => ({
    typeId,
    typeName: name,
    reserved,
    handedOver,
    missing: Math.max(0, reserved - handedOver),
  });
  const reservations = (missingBau: number): OutingReservationLine[] => [
    {
      typeId: 'BAU',
      typeName: 'Baudrier',
      siteId: 's',
      siteName: 'A',
      quantity: 8,
      missing: missingBau,
      ...PERIOD,
    },
    {
      typeId: 'COR',
      typeName: 'Corde à simple',
      siteId: 's',
      siteName: 'A',
      quantity: 6,
      missing: 0,
      ...PERIOD,
    },
  ];
  it.each<[string, HandoverProgress[], number, string | undefined]>([
    [
      'remise complète',
      [p('BAU', 'Baudrier', 8, 8), p('COR', 'Corde à simple', 6, 6)],
      0,
      undefined,
    ],
    [
      'Q41 : comme signalé à la réservation',
      [p('BAU', 'Baudrier', 8, 6), p('COR', 'Corde à simple', 6, 6)],
      2,
      '2 baudriers manquent, comme signalé à la réservation.',
    ],
    [
      'un manque nouveau',
      [p('BAU', 'Baudrier', 8, 8), p('COR', 'Corde à simple', 6, 5)],
      0,
      '1 corde à simple manque.',
    ],
    [
      'deux types',
      [p('BAU', 'Baudrier', 8, 6), p('COR', 'Corde à simple', 6, 5)],
      2,
      '2 baudriers et 1 corde à simple manquent.',
    ],
  ])('%s', (_label, progress, missingBau, expected) => {
    expect(handoverShortageText(progress, reservations(missingBau))).toBe(expected);
  });

  it('les manques notés sur la sortie', () => {
    expect(
      shortagesText([
        { typeName: 'Baudrier', quantity: 2 },
        { typeName: 'Casque', quantity: 1 },
      ]),
    ).toBe('2 baudriers, 1 casque');
  });
});

describe('Q75 (12/12) : un type prêté ou remis sans être réservé', () => {
  it.each([
    [{ handedOver: 4, reserved: 6 }, 'remis', '4 sur 6'],
    [{ handedOver: 3, reserved: 0 }, 'prêtés', '3 prêtés, non réservés'],
    [{ handedOver: 1, reserved: 0 }, 'prêtés', '1 prêté, non réservé'],
    [{ handedOver: 3, reserved: 0 }, 'remis', '3 remis, non réservés'],
    [{ handedOver: 1, reserved: 0 }, 'remis', '1 remis, non réservé'],
    [{ handedOver: 5, reserved: 2 }, 'prêtés', '5 sur 2'],
  ] as const)('%j, %s → %s', (p, done, expected) => {
    expect(progressCount(p, done)).toBe(expected);
  });
});
