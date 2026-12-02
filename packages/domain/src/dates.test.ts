import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  compareDates,
  daysBetween,
  earliest,
  earliestPossibleDate,
  isIsoDate,
  isoDate as d,
} from './dates';

describe('isIsoDate', () => {
  it.each(['2026-12-02', '2024-02-29', '2000-02-29'])('accepte %s', (v) => {
    expect(isIsoDate(v)).toBe(true);
  });
  it.each([
    '2026-02-29',
    '1900-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-1-5',
    '02/12/2026',
    '',
  ])('refuse %s', (v) => {
    expect(isIsoDate(v)).toBe(false);
  });
  it('isoDate lève une erreur sur une date inexistante', () => {
    expect(() => d('2026-02-30')).toThrow(RangeError);
  });
});

describe('addMonths : le jour manquant devient le dernier du mois, au plus tôt', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-28'],
    ['2024-01-31', 1, '2024-02-29'],
    ['2024-02-29', 12, '2025-02-28'],
    ['2016-01-01', 120, '2026-01-01'],
    ['2025-10-12', 12, '2026-10-12'],
    ['2026-03-31', -1, '2026-02-28'],
    ['2026-12-15', 1, '2027-01-15'],
  ] as const)('%s + %i mois = %s', (from, months, expected) => {
    expect(addMonths(d(from), months)).toBe(expected);
  });
});

describe('addDays et daysBetween', () => {
  it('franchit les mois et les années', () => {
    expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(d('2024-03-01'), -1)).toBe('2024-02-29');
  });
  it('compte les jours, positifs vers le futur', () => {
    expect(daysBetween(d('2026-11-28'), d('2026-12-10'))).toBe(12);
    expect(daysBetween(d('2026-12-10'), d('2026-11-28'))).toBe(-12);
    expect(daysBetween(d('2026-12-02'), d('2026-12-02'))).toBe(0);
  });
  it('ne dépend pas du fuseau horaire : 2026-03-29 (changement d’heure) compte 1 jour', () => {
    expect(daysBetween(d('2026-03-29'), d('2026-03-30'))).toBe(1);
  });
});

describe('compareDates et earliest', () => {
  it('ordonne les dates', () => {
    expect(compareDates(d('2026-01-01'), d('2026-01-02'))).toBeLessThan(0);
    expect(compareDates(d('2026-01-02'), d('2026-01-02'))).toBe(0);
  });
  it('donne la plus tôt, ou undefined', () => {
    expect(earliest([d('2027-01-01'), d('2026-05-01'), d('2026-06-01')])).toBe('2026-05-01');
    expect(earliest([])).toBeUndefined();
  });
});

describe('RM-32 : date imprécise ramenée au plus tôt', () => {
  it.each([
    ['2021-06-15', 'day', '2021-06-15'],
    ['2021-06-15', 'month', '2021-06-01'],
    ['2021-06-15', 'year', '2021-01-01'],
  ] as const)('%s à la précision %s → %s', (date, precision, expected) => {
    expect(earliestPossibleDate(d(date), precision)).toBe(expected);
  });
});
