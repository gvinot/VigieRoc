import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import { fiscalYearOf, participationFiscalYear } from './participation';
import type { LoanKind } from './statuses';

describe('Exercice (glossaire : du 1er octobre au 30 septembre)', () => {
  it.each([
    // date, mois de début, exercice (année de début)
    ['2026-09-30', 10, 2025],
    ['2026-10-01', 10, 2026],
    ['2026-12-02', 10, 2026],
    ['2027-01-01', 10, 2026],
    ['2027-09-30', 10, 2026],
    ['2026-12-31', 1, 2026],
    ['2027-01-01', 1, 2027],
    ['2026-08-31', 9, 2025],
    ['2026-09-01', 9, 2026],
  ] as const)('le %s, début en %i : exercice %i', (date, startMonth, year) => {
    expect(fiscalYearOf(d(date), startMonth)).toBe(year);
  });

  it.each([0, 13, 9.5, Number.NaN])('mois de début invalide : %s', (startMonth) => {
    expect(() => fiscalYearOf(d('2026-12-02'), startMonth)).toThrow(RangeError);
  });
});

describe('RM-18 (modifiée le 03/12) : participation vérifiée pour un emprunt perso', () => {
  it.each([
    // nature, date du jour, exercice vérifié
    ['personal', '2026-12-02', 2026],
    ['personal', '2026-09-30', 2025],
    ['personal', '2026-10-01', 2026],
    ['official_outing', '2026-12-02', undefined],
  ] as const)('emprunt %s le %s : exercice %s', (kind: LoanKind, today, year) => {
    expect(participationFiscalYear(kind, d(today), 10)).toBe(year);
  });
});
