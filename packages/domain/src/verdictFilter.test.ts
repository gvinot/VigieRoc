/**
 * Le filtre « Verdict » de l'inventaire ([HYPOTHÈSE H33]), par les réponses d'evaluateVerdict.
 * Prêtable exclut les équipements réservés, comme l'indicateur Prêtables de la phase B, qui retire
 * les quantités réservées aujourd'hui.
 */
import { describe, expect, it } from 'vitest';
import { AVAILABILITIES, type Availability } from './statuses';
import { VERDICT_FILTERS, matchesVerdictFilter, type VerdictFilter } from './verdictFilter';

/** Les trois combinaisons possibles : un équipement prêtable est toujours utilisable (RM-03). */
const LOANABLE = { usable: true, loanable: true };
const USABLE_ONLY = { usable: true, loanable: false };
const NOT_USABLE = { usable: false, loanable: false };

type Verdict = { usable: boolean; loanable: boolean };

describe('matchesVerdictFilter', () => {
  it.each<[string, Verdict, Availability, VerdictFilter, boolean]>([
    ['prêtable, disponible', LOANABLE, 'available', 'loanable', true],
    ['prêtable, disponible', LOANABLE, 'available', 'usable', true],
    ['prêtable, disponible', LOANABLE, 'available', 'not_usable', false],
    // Réservé : utilisable, mais hors des prêtables, comme dans le décompte de l'accueil.
    ['prêtable, réservé', LOANABLE, 'reserved', 'loanable', false],
    ['prêtable, réservé', LOANABLE, 'reserved', 'usable', true],
    ['prêtable, réservé', LOANABLE, 'reserved', 'not_usable', false],
    ['utilisable, non prêtable', USABLE_ONLY, 'in_maintenance', 'loanable', false],
    ['utilisable, non prêtable', USABLE_ONLY, 'in_maintenance', 'usable', true],
    ['utilisable, non prêtable', USABLE_ONLY, 'in_maintenance', 'not_usable', false],
    ['non utilisable', NOT_USABLE, 'available', 'loanable', false],
    ['non utilisable', NOT_USABLE, 'available', 'usable', false],
    ['non utilisable', NOT_USABLE, 'available', 'not_usable', true],
    ['non utilisable, réservé', NOT_USABLE, 'reserved', 'not_usable', true],
  ])('%s (%s), filtre %s → %s', (_case, verdict, availability, filter, expected) => {
    expect(matchesVerdictFilter(verdict, availability, filter)).toBe(expected);
  });

  it('Utilisable et Non utilisable se partagent le parc, quelle que soit la disponibilité', () => {
    for (const verdict of [LOANABLE, USABLE_ONLY, NOT_USABLE]) {
      for (const availability of AVAILABILITIES) {
        expect(
          matchesVerdictFilter(verdict, availability, 'usable') !==
            matchesVerdictFilter(verdict, availability, 'not_usable'),
        ).toBe(true);
      }
    }
    expect(VERDICT_FILTERS).toEqual(['loanable', 'usable', 'not_usable']);
  });

  it('Prêtable : seulement un équipement prêtable et non réservé', () => {
    for (const verdict of [LOANABLE, USABLE_ONLY, NOT_USABLE]) {
      for (const availability of AVAILABILITIES) {
        expect(matchesVerdictFilter(verdict, availability, 'loanable')).toBe(
          verdict.loanable && availability !== 'reserved',
        );
      }
    }
  });
});
