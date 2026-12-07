import { describe, expect, it } from 'vitest';
import {
  creationDateRefusal,
  firstUseOnCreation,
  initialSafetyStatus,
  monthDate,
  nextInternalCode,
  ppeChecklistMissing,
  serialDuplicate,
  typeCodeRefusal,
  type SerialHolder,
} from './creation';
import { isoDate } from './dates';

describe('D-24 : le numéro d’un équipement créé', () => {
  it.each<[string, readonly string[], string]>([
    ['BAU', [], 'BAU-00001'],
    ['BAU', ['BAU-00001', 'BAU-00002'], 'BAU-00003'],
    // Unique pour tout le parc : le plus grand numéro, quel que soit le type.
    ['BAU', ['CAS-00130', 'BAU-00118', 'DEG-00067'], 'BAU-00131'],
    // Jamais réutilisé : un trou dans la numérotation reste un trou.
    ['CAS', ['BAU-00001', 'BAU-00009'], 'CAS-00010'],
    // Un code mal formé ne compte pas.
    ['BAU', ['BAU-00004', 'XXX', 'bau-00099'], 'BAU-00005'],
  ])('%s après %o → %s', (typeCode, existing, code) => {
    expect(nextInternalCode(typeCode, existing)).toBe(code);
  });
});

describe('RM-11 : n° de série unique par fabricant', () => {
  const parc: SerialHolder[] = [
    { code: 'BAU-00011', manufacturerId: 'petzl', serialNumber: '21A0457' },
    { code: 'BAU-00012', manufacturerId: 'beal', serialNumber: '21A0457' },
    { code: 'CAS-00020', manufacturerId: 'petzl' },
  ];
  it.each<[string, string, string | undefined]>([
    ['21A0457', 'petzl', 'BAU-00011'],
    [' 21A0457 ', 'petzl', 'BAU-00011'],
    ['21A0457', 'beal', 'BAU-00012'],
    // Même n° chez un autre fabricant : accepté.
    ['21A0457', 'edelrid', undefined],
    ['21A0458', 'petzl', undefined],
    // Absent, il n'y a pas de contrôle de doublon (phase C, valeurs inconnues).
    ['', 'petzl', undefined],
  ])('« %s » chez %s → %s', (serial, manufacturer, code) => {
    expect(serialDuplicate(serial, manufacturer, parc)?.code).toBe(code);
  });
});

describe('RM-26 : le statut d’un équipement créé', () => {
  it.each([
    [true, false, 'to_inspect'],
    // H6 : un type sans modèle de contrôle n'a pas de contrôle de mise en service.
    [false, false, 'authorized'],
    // [PROPOSITION du 06/12, H118] Un type EPI sans liste ne démarre jamais autorisé.
    [false, true, 'to_inspect'],
  ] as const)('contrôle exigé : %s, liste EPI manquante : %s → %s', (required, missing, status) => {
    expect(initialSafetyStatus(required, missing)).toBe(status);
  });
});

describe('[PROPOSITION de Guillaume du 06/12, H118] un type EPI sans liste de contrôle', () => {
  it.each([
    // EPI, liste, contrôlé avec un ensemble → liste manquante
    [true, false, false, true],
    [true, true, false, false],
    // Le mousqueton et la sangle de la dégaine se contrôlent avec elle (P7, H27).
    [true, false, true, false],
    // H6 ne change pas : un type non EPI sans modèle de contrôle démarre autorisé.
    [false, false, false, false],
    [false, true, false, false],
  ] as const)(
    'EPI %s, liste %s, contrôlé avec un ensemble %s → à compléter %s',
    (isPpe, hasChecklist, checkedWithSet, missing) => {
      expect(ppeChecklistMissing({ isPpe, hasChecklist, checkedWithSet })).toBe(missing);
    },
  );
});

describe('Décision du 06/12 : le code d’un nouveau type (D-24)', () => {
  const existants = ['BAU', 'CAS', 'COR'];
  it.each([
    ['PIO', undefined],
    // Trois lettres majuscules, rien d'autre.
    ['pio', 'invalid'],
    ['PI', 'invalid'],
    ['PIOL', 'invalid'],
    ['P1O', 'invalid'],
    ['PÏO', 'invalid'],
    ['', 'invalid'],
    // Unique : refusé s'il existe.
    ['BAU', 'duplicate'],
  ] as const)('« %s » → %s', (code, refusal) => {
    expect(typeCodeRefusal(code, existants)).toBe(refusal);
  });
});

describe('RM-32 : fabrication au mois près', () => {
  it.each([
    [2026, 3, '2026-03-01'],
    [2019, 12, '2019-12-01'],
  ])('%i/%i → %s', (year, month, date) => {
    expect(monthDate(year, month)).toBe(date);
  });
  it.each([
    [2026, 0],
    [2026, 13],
    [999, 3],
    [2026.5, 3],
  ])('refuse %i/%i', (year, month) => {
    expect(() => monthDate(year, month)).toThrow(RangeError);
  });
});

describe('Mise en service : vide, elle se fixe au premier prêt', () => {
  it.each([
    [undefined, undefined, { firstUseStatus: 'never_used' }],
    [
      '2026-11-15',
      undefined,
      { firstUseStatus: 'in_service', firstUsedOn: '2026-11-15', firstUsedOnPrecision: 'day' },
    ],
    // Décision du 05/12 : au mois et à l'année ; la date est le premier jour du mois (RM-32).
    [
      '2024-03-01',
      'month',
      { firstUseStatus: 'in_service', firstUsedOn: '2024-03-01', firstUsedOnPrecision: 'month' },
    ],
    [
      '2024-03-17',
      'month',
      { firstUseStatus: 'in_service', firstUsedOn: '2024-03-01', firstUsedOnPrecision: 'month' },
    ],
  ] as const)('%s, précision %s → %o', (date, precision, expected) => {
    expect(firstUseOnCreation(date === undefined ? undefined : isoDate(date), precision)).toEqual(
      expected,
    );
  });
});

describe('Dates saisies à la création', () => {
  const today = isoDate('2026-12-03');
  it.each([
    [{}, undefined],
    [{ manufacturedOn: isoDate('2026-12-01'), manufacturedOnPrecision: 'month' }, undefined],
    // Au mois près : le mois en cours n'est pas dans le futur.
    [
      { manufacturedOn: isoDate('2027-01-01'), manufacturedOnPrecision: 'month' },
      'manufactured_in_future',
    ],
    [{ firstUsedOn: isoDate('2026-12-03') }, undefined],
    [{ firstUsedOn: isoDate('2026-12-04') }, 'first_use_in_future'],
    // Mise en service au mois près (05/12) : le mois en cours est accepté, le suivant non.
    [{ firstUsedOn: isoDate('2026-12-01'), firstUsedOnPrecision: 'month' }, undefined],
    [{ firstUsedOn: isoDate('2027-01-01'), firstUsedOnPrecision: 'month' }, 'first_use_in_future'],
    [{ purchasedOn: isoDate('2026-12-04') }, 'purchased_in_future'],
  ] as const)('%o → %s', (dates, refusal) => {
    expect(creationDateRefusal(dates, today)).toBe(refusal);
  });
});
