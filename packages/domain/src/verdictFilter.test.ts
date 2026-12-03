/** Le filtre « Verdict » de l'inventaire ([HYPOTHÈSE H33]), par les réponses d'evaluateVerdict. */
import { describe, expect, it } from 'vitest';
import { VERDICT_FILTERS, matchesVerdictFilter, type VerdictFilter } from './verdictFilter';

/** Les trois combinaisons possibles : un équipement prêtable est toujours utilisable (RM-03). */
const LOANABLE = { usable: true, loanable: true };
const USABLE_ONLY = { usable: true, loanable: false };
const NOT_USABLE = { usable: false, loanable: false };

describe('matchesVerdictFilter', () => {
  it.each<[string, { usable: boolean; loanable: boolean }, VerdictFilter, boolean]>([
    ['prêtable', LOANABLE, 'loanable', true],
    ['prêtable', LOANABLE, 'usable', true],
    ['prêtable', LOANABLE, 'not_usable', false],
    ['utilisable, non prêtable', USABLE_ONLY, 'loanable', false],
    ['utilisable, non prêtable', USABLE_ONLY, 'usable', true],
    ['utilisable, non prêtable', USABLE_ONLY, 'not_usable', false],
    ['non utilisable', NOT_USABLE, 'loanable', false],
    ['non utilisable', NOT_USABLE, 'usable', false],
    ['non utilisable', NOT_USABLE, 'not_usable', true],
  ])('%s, filtre %s → %s', (_case, verdict, filter, expected) => {
    expect(matchesVerdictFilter(verdict, filter)).toBe(expected);
  });

  it('Utilisable et Non utilisable se partagent le parc, comme sur l’accueil', () => {
    for (const verdict of [LOANABLE, USABLE_ONLY, NOT_USABLE]) {
      expect(
        matchesVerdictFilter(verdict, 'usable') !== matchesVerdictFilter(verdict, 'not_usable'),
      ).toBe(true);
    }
    expect(VERDICT_FILTERS).toEqual(['loanable', 'usable', 'not_usable']);
  });
});
