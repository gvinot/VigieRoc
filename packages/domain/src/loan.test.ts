import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import type { EndOfLife } from './lifespan';
import { endOfLifeBeforeReturn } from './loan';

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
