import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  availableQuantity,
  handoverProgress,
  hasToApproveFilter,
  isFirmReservation,
  isToApprove,
  missingQuantity,
  outingRefusal,
  pendingCoverage,
  periodsOverlap,
  reservationCounts,
  reservedQuantity,
  type OutingToDecide,
  type ReservationClaim,
} from './outing';
import { ROLE_PERMISSIONS, type Permission } from './access';

const period = (startOn: string, endOn: string) => ({ startOn: d(startOn), endOn: d(endOn) });
const TODAY = d('2026-12-02');

describe('Phase C et H49 : une sortie qui peut s’enregistrer', () => {
  it.each([
    // début, fin, validée le, refus
    ['2026-12-06', '2026-12-07', undefined, undefined],
    // Une sortie d'un jour finit le jour où elle commence.
    ['2026-12-06', '2026-12-06', undefined, undefined],
    ['2026-12-07', '2026-12-06', undefined, 'end_before_start'],
    ['2026-12-06', '2026-12-07', '2026-12-02', undefined],
    ['2026-12-06', '2026-12-07', '2026-11-25', undefined],
    // H49 : la validation se note une fois donnée.
    ['2026-12-06', '2026-12-07', '2026-12-03', 'approval_in_future'],
    // La période d'abord.
    ['2026-12-07', '2026-12-06', '2026-12-03', 'end_before_start'],
  ] as const)('du %s au %s, validée le %s : %s', (start, end, approvedOn, refusal) => {
    expect(
      outingRefusal(
        { period: period(start, end), approvedOn: approvedOn ? d(approvedOn) : undefined },
        TODAY,
      ),
    ).toBe(refusal);
  });
});

describe('H123 : une sortie nouvelle n’est pas déjà finie (défaut du 06/12)', () => {
  it.each([
    // début, fin, nouvelle, refus (aujourd'hui : TODAY)
    ['2026-11-28', '2026-12-01', true, 'already_ended'],
    // Une sortie qui finit aujourd'hui est encore à venir.
    ['2026-12-01', '2026-12-02', true, undefined],
    ['2026-12-20', '2026-12-21', true, undefined],
    // Une sortie qui existe se valide encore après sa fin.
    ['2026-11-28', '2026-12-01', false, undefined],
    ['2026-11-28', '2026-12-01', undefined, undefined],
    // La période d'abord.
    ['2026-12-01', '2026-11-28', true, 'end_before_start'],
  ] as const)('du %s au %s, nouvelle %s : %s', (start, end, isNew, refusal) => {
    expect(outingRefusal({ period: period(start, end), isNew }, TODAY)).toBe(refusal);
  });
});

describe('H49 : deux périodes se chevauchent si elles ont un jour en commun', () => {
  it.each([
    // S8, Sortie falaise, du 06/12 au 07/12, contre une autre sortie
    [period('2026-12-06', '2026-12-07'), period('2026-12-06', '2026-12-07'), true],
    [period('2026-12-06', '2026-12-07'), period('2026-12-07', '2026-12-08'), true],
    [period('2026-12-06', '2026-12-07'), period('2026-12-04', '2026-12-06'), true],
    [period('2026-12-06', '2026-12-07'), period('2026-12-01', '2026-12-31'), true],
    [period('2026-12-06', '2026-12-07'), period('2026-12-08', '2026-12-09'), false],
    [period('2026-12-06', '2026-12-07'), period('2026-12-03', '2026-12-05'), false],
  ])('%o et %o : %s', (a, b, expected) => {
    expect(periodsOverlap(a, b)).toBe(expected);
    expect(periodsOverlap(b, a)).toBe(expected);
  });
});

describe('RM-16, RM-27 : la disponibilité déduit les réservations qui chevauchent', () => {
  // S8 : la Sortie falaise réserve 6 cordes à Aplemont, du 06/12 au 07/12.
  const falaise: ReservationClaim = {
    outingId: 'falaise',
    siteId: 'aplemont',
    typeId: 'COR',
    quantity: 6,
    period: period('2026-12-06', '2026-12-07'),
  };
  const claims: readonly ReservationClaim[] = [
    falaise,
    // Une autre sortie, après, au même site.
    { ...falaise, outingId: 'bloc', quantity: 3, period: period('2026-12-12', '2026-12-13') },
    // Une réservation au nom d'un emprunteur, sans sortie (phase C).
    { siteId: 'aplemont', typeId: 'COR', quantity: 1, period: period('2026-12-07', '2026-12-07') },
  ];

  it.each([
    // prêtables, demande, disponibles
    [
      'même période : 8 prêtables, 6 et 1 réservées',
      8,
      { period: period('2026-12-06', '2026-12-07') },
      1,
    ],
    ['un jour en commun avec la falaise', 8, { period: period('2026-12-05', '2026-12-06') }, 2],
    // Chevauchement de deux sorties et d'une réservation : 8 - 6 - 1 - 3, ramené à zéro.
    ['chevauchement de deux sorties', 8, { period: period('2026-12-07', '2026-12-12') }, 0],
    [
      'chevauchement de la seconde sortie seule',
      8,
      { period: period('2026-12-10', '2026-12-12') },
      5,
    ],
    ['aucun chevauchement', 8, { period: period('2026-12-08', '2026-12-11') }, 8],
    ['un autre site', 8, { siteId: 'louis-blanc', period: period('2026-12-06', '2026-12-07') }, 8],
    ['un autre type', 24, { typeId: 'DEG', period: period('2026-12-06', '2026-12-07') }, 24],
    // P4 : les réservations de la sortie ne se déduisent pas d'elles-mêmes.
    [
      'la falaise elle-même',
      8,
      { outingId: 'falaise', period: period('2026-12-06', '2026-12-07') },
      7,
    ],
    // Jamais moins de zéro.
    ['plus réservé que prêtable', 4, { period: period('2026-12-06', '2026-12-07') }, 0],
  ] as const)('%s', (_label, loanable, over, expected) => {
    const request = { siteId: 'aplemont', typeId: 'COR', ...over };
    expect(availableQuantity(loanable, claims, request)).toBe(expected);
  });

  it.each([
    ['même période', period('2026-12-06', '2026-12-07'), 7],
    ['chevauchement de deux sorties', period('2026-12-07', '2026-12-12'), 10],
    ['aucun chevauchement', period('2026-12-08', '2026-12-11'), 0],
  ])('réservé, %s : %i', (_label, p, expected) => {
    expect(reservedQuantity(claims, { siteId: 'aplemont', typeId: 'COR', period: p })).toBe(
      expected,
    );
  });

  it('H50 : une réservation avec manque se déduit pour toute sa quantité', () => {
    const baudriers: ReservationClaim = {
      outingId: 'falaise',
      siteId: 'aplemont',
      typeId: 'BAU',
      quantity: 8,
      period: period('2026-12-06', '2026-12-07'),
    };
    // 6 prêtables, 8 réservés dont 2 manquent : il n'en reste aucun.
    expect(
      availableQuantity(6, [baudriers], {
        siteId: 'aplemont',
        typeId: 'BAU',
        period: period('2026-12-06', '2026-12-07'),
        outingId: 'autre',
      }),
    ).toBe(0);
  });
});

describe('P3, étape 3 : les manques à la réservation', () => {
  it.each([
    // demandé, disponible, manque
    [6, 8, 0],
    [8, 8, 0],
    [8, 6, 2],
    [3, 0, 3],
  ])('%i demandés, %i disponibles : il en manque %i', (requested, available, missing) => {
    expect(missingQuantity(requested, available)).toBe(missing);
  });
});

describe('P4 et Q41 : la remise, type par type', () => {
  const reserved = [
    { typeId: 'COR', quantity: 6 },
    { typeId: 'DEG', quantity: 24 },
    { typeId: 'BAU', quantity: 8 },
  ];
  const times = (typeId: string, n: number) => Array.from({ length: n }, () => typeId);

  it.each([
    [
      'remise complète',
      [...times('COR', 6), ...times('DEG', 24), ...times('BAU', 8)],
      [
        { typeId: 'COR', reserved: 6, handedOver: 6, missing: 0 },
        { typeId: 'DEG', reserved: 24, handedOver: 24, missing: 0 },
        { typeId: 'BAU', reserved: 8, handedOver: 8, missing: 0 },
      ],
    ],
    [
      'Q41 : remise incomplète, 2 baudriers manquent',
      [...times('BAU', 6), ...times('COR', 6), ...times('DEG', 24)],
      [
        { typeId: 'COR', reserved: 6, handedOver: 6, missing: 0 },
        { typeId: 'DEG', reserved: 24, handedOver: 24, missing: 0 },
        { typeId: 'BAU', reserved: 8, handedOver: 6, missing: 2 },
      ],
    ],
    [
      'rien encore',
      [],
      [
        { typeId: 'COR', reserved: 6, handedOver: 0, missing: 6 },
        { typeId: 'DEG', reserved: 24, handedOver: 0, missing: 24 },
        { typeId: 'BAU', reserved: 8, handedOver: 0, missing: 8 },
      ],
    ],
    [
      'un type non réservé vient à la fin, sans manque',
      [...times('CAS', 2), ...times('COR', 7)],
      [
        { typeId: 'COR', reserved: 6, handedOver: 7, missing: 0 },
        { typeId: 'DEG', reserved: 24, handedOver: 0, missing: 24 },
        { typeId: 'BAU', reserved: 8, handedOver: 0, missing: 8 },
        { typeId: 'CAS', reserved: 0, handedOver: 2, missing: 0 },
      ],
    ],
  ])('%s', (_label, handedOver, expected) => {
    expect(handoverProgress(reserved, handedOver)).toEqual(expected);
  });

  it('un type réservé sur deux sites se compte une fois', () => {
    expect(
      handoverProgress(
        [
          { typeId: 'BAU', quantity: 6 },
          { typeId: 'BAU', quantity: 2 },
        ],
        times('BAU', 7),
      ),
    ).toEqual([{ typeId: 'BAU', reserved: 8, handedOver: 7, missing: 1 }]);
  });
});

describe('Le filtre « À accepter » : chacun y voit ce qu’il peut décider (audit du 12/12)', () => {
  const official = (approved: boolean): OutingToDecide => ({ kind: 'official', approved });
  const personal = (status: 'requested' | 'approved' | 'refused'): OutingToDecide => ({
    kind: 'personal',
    status,
  });
  const PRESIDENT = ROLE_PERMISSIONS.president;
  const MANAGER = ROLE_PERMISSIONS.equipment_manager;
  const BOTH: Permission[] = ['outing.approve', 'reservation.approve'];

  it.each([
    // RM-19 : le président valide une sortie officielle.
    ['président, officielle pas validée', PRESIDENT, official(false), true],
    ['président, officielle validée', PRESIDENT, official(true), false],
    ['président, demande perso', PRESIDENT, personal('requested'), false],
    // Section 11 : le responsable du matériel accepte une demande perso.
    ['responsable, demande perso', MANAGER, personal('requested'), true],
    ['responsable, perso acceptée', MANAGER, personal('approved'), false],
    ['responsable, perso refusée', MANAGER, personal('refused'), false],
    ['responsable, officielle pas validée', MANAGER, official(false), false],
    // [HYPOTHÈSE H143] L'administrateur note la validation, il ne la donne pas.
    [
      'administrateur, officielle pas validée',
      ROLE_PERMISSIONS.administrator,
      official(false),
      false,
    ],
    ['administrateur, demande perso', ROLE_PERMISSIONS.administrator, personal('requested'), true],
    ['les deux permissions, officielle', BOTH, official(false), true],
    ['les deux permissions, perso', BOTH, personal('requested'), true],
    ['encadrant, officielle pas validée', ROLE_PERMISSIONS.instructor, official(false), false],
  ] as const)('%s → %s', (_label, permissions, entry, expected) => {
    expect(isToApprove(entry, permissions)).toBe(expected);
  });

  it.each([
    ['président', ROLE_PERMISSIONS.president, true],
    ['responsable du matériel', ROLE_PERMISSIONS.equipment_manager, true],
    ['administrateur', ROLE_PERMISSIONS.administrator, true],
    ['encadrant', ROLE_PERMISSIONS.instructor, false],
    ['trésorier', ROLE_PERMISSIONS.treasurer, false],
    ['adhérent', ROLE_PERMISSIONS.member, false],
  ] as const)('le filtre, %s : %s', (_label, permissions, expected) => {
    expect(hasToApproveFilter(permissions)).toBe(expected);
  });
});

describe('Remise partielle : la réservation ne compte plus, les emprunts comptent (audit du 12/12)', () => {
  it.each([
    ['sortie officielle, réservation active', 'active', true],
    // Une fois la remise validée, les unités remises sont empruntées : la réservation est servie.
    ['sortie officielle, remise validée', 'fulfilled', false],
    ['annulée', 'cancelled', false],
    ['perso acceptée', 'approved', true],
    // Q72 [VALIDÉ le 12/12] : une demande en attente occupe le stock.
    ['perso demandée', 'requested', true],
    ['perso refusée', 'refused', false],
    ['perso expirée', 'expired', false],
    ['perso retirée au prêt', 'fulfilled', false],
    // Q73 : annulée, le stock est libéré.
    ['perso annulée', 'cancelled', false],
  ] as const)('%s (%s) → compte : %s', (_label, status, expected) => {
    expect(reservationCounts(status)).toBe(expected);
  });

  // 20 cordes prêtables sur le site ; la sortie en réserve 12, une autre sortie demande la même
  // période. Les unités remises ne sont plus prêtables (le verdict de chacune, compté par
  // l'appelant) ; la réservation ne compte que si `reservationCounts`.
  const P = period('2026-12-06', '2026-12-07');
  const claim = (
    status: 'active' | 'fulfilled',
  ): ReservationClaim & { status: 'active' | 'fulfilled' } => ({
    outingId: 'falaise',
    siteId: 'aplemont',
    typeId: 'COR',
    quantity: 12,
    period: P,
    status,
  });
  const other = { siteId: 'aplemont', typeId: 'COR', period: P, outingId: 'autre' };
  const available = (loanable: number, status: 'active' | 'fulfilled') =>
    availableQuantity(
      loanable,
      [claim(status)].filter((c) => reservationCounts(c.status)),
      other,
    );

  it.each([
    // Avant la remise : 20 prêtables, 12 réservées → 8 disponibles.
    ['avant la remise', 20, 'active', 8],
    // Remise de 10 sur 12 : 10 empruntées, la réservation servie → 10 disponibles, les 2
    // restantes comprises.
    ['remise de 10 sur 12, validée', 10, 'fulfilled', 10],
    // Remise de 12 sur 12 : 8 disponibles, comme avant.
    ['remise complète', 8, 'fulfilled', 8],
    // La remise complémentaire des 2 manquants (Q41) : ce sont encore les emprunts qui comptent.
    ['remise complémentaire des 2 manquants', 8, 'fulfilled', 8],
  ] as const)('%s : %i prêtables → %i disponibles', (_label, loanable, status, expected) => {
    expect(available(loanable, status)).toBe(expected);
  });

  it('les 2 unités manquantes redeviennent disponibles', () => {
    expect(available(10, 'fulfilled') - available(20, 'active')).toBe(2);
  });
});

describe('Q72 : une demande en attente occupe le stock, premier arrivé, premier servi (12/12)', () => {
  it.each([
    ['sortie officielle active', 'active', true],
    ['perso acceptée : jamais reprise', 'approved', true],
    ['perso demandée : une sortie officielle peut la prendre', 'requested', false],
    ['perso retirée', 'fulfilled', false],
    ['annulée', 'cancelled', false],
  ] as const)('%s (%s) → ferme : %s', (_label, status, expected) => {
    expect(isFirmReservation(status)).toBe(expected);
  });

  const P = period('2026-12-19', '2026-12-20');
  const firm = (quantity: number, siteId = 'LB', p = P): ReservationClaim => ({
    outingId: 'officielle',
    siteId,
    typeId: 'COR',
    quantity,
    period: p,
  });
  /** Une demande de cordes, sur Louis Blanc (6 prêtables) puis Aplemont (4 prêtables). */
  const ask = (id: string, quantity: number, sites: readonly string[] = ['LB', 'AP']) => ({
    reservationId: id,
    lines: [
      {
        typeId: 'COR',
        quantity,
        sites: sites.map((siteId) => ({ siteId, loanable: siteId === 'LB' ? 6 : 4, period: P })),
      },
    ],
  });
  /** Ce que chaque demande occupe par site, et son manque. */
  const covered = (firmClaims: readonly ReservationClaim[], requests: ReturnType<typeof ask>[]) =>
    pendingCoverage(firmClaims, requests).map((c) => ({
      id: c.reservationId,
      occupied: c.lines[0]?.sites.map((s) => s.occupied),
      missing: c.lines[0]?.missing,
    }));

  it.each([
    [
      'une demande seule, couverte au premier site coché',
      [],
      [ask('A', 4)],
      [{ id: 'A', occupied: [4, 0], missing: 0 }],
    ],
    [
      'une demande sur deux sites : le reste sur le second',
      [],
      [ask('A', 8)],
      [{ id: 'A', occupied: [6, 2], missing: 0 }],
    ],
    [
      'premier arrivé, premier servi : la seconde prend ce qui reste',
      [],
      [ask('A', 5), ask('B', 4)],
      [
        { id: 'A', occupied: [5, 0], missing: 0 },
        { id: 'B', occupied: [1, 3], missing: 0 },
      ],
    ],
    [
      'la seconde demande au-delà du disponible : son manque (Q71)',
      [],
      [ask('A', 8), ask('B', 4, ['LB'])],
      [
        { id: 'A', occupied: [6, 2], missing: 0 },
        { id: 'B', occupied: [0], missing: 4 },
      ],
    ],
    [
      // Une sortie officielle réserve après la demande : elle passe avant (Q72).
      'une sortie officielle prend du stock à une demande en attente',
      [firm(4)],
      [ask('A', 4, ['LB'])],
      [{ id: 'A', occupied: [2], missing: 2 }],
    ],
    [
      'une réservation perso acceptée passe avant une demande plus ancienne',
      [{ ...firm(6), outingId: undefined, reservationId: 'acceptée' }],
      [ask('A', 3)],
      [{ id: 'A', occupied: [0, 3], missing: 0 }],
    ],
    [
      'une réservation sur une autre période ne prend rien',
      [firm(6, 'LB', period('2026-12-22', '2026-12-23'))],
      [ask('A', 6, ['LB'])],
      [{ id: 'A', occupied: [6], missing: 0 }],
    ],
    [
      // [HYPOTHÈSE H179] Le manque n'ôte rien aux suivantes.
      'une demande au-delà du disponible n’occupe que le disponible',
      [],
      [ask('A', 20, ['LB']), ask('B', 2, ['AP'])],
      [
        { id: 'A', occupied: [6], missing: 14 },
        { id: 'B', occupied: [2], missing: 0 },
      ],
    ],
  ] as const)('%s', (_label, firmClaims, requests, expected) => {
    expect(covered(firmClaims, [...requests])).toEqual(expected);
  });

  it('le disponible de chaque site est celui qui reste avant la demande', () => {
    const [, second] = pendingCoverage([firm(1)], [ask('A', 3), ask('B', 2)]);
    expect(second?.lines[0]?.sites).toEqual([
      { siteId: 'LB', available: 2, occupied: 2 },
      { siteId: 'AP', available: 4, occupied: 0 },
    ]);
    expect(second?.claims).toEqual([
      { reservationId: 'B', siteId: 'LB', typeId: 'COR', quantity: 2, period: P },
    ]);
  });
});
