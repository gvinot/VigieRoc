/**
 * Le filtre « Verdict » de l'inventaire (INV-01), pour que les indicateurs Prêtables, Utilisables
 * et Non utilisables de l'accueil ouvrent leur liste (phase B, section 5).
 *
 * [HYPOTHÈSE H33] Trois valeurs, lues dans les réponses d'evaluateVerdict et non dans son titre :
 * Prêtable (RM-03), Utilisable (RM-02), qui comprend donc les prêtables, et Non utilisable. Le titre
 * seul ne suffit pas : « Fin de vie proche » est aussi prêtable (RM-33).
 */
import type { Verdict } from './verdict';

export const VERDICT_FILTERS = ['loanable', 'usable', 'not_usable'] as const;
export type VerdictFilter = (typeof VERDICT_FILTERS)[number];

export function matchesVerdictFilter(
  verdict: Pick<Verdict, 'usable' | 'loanable'>,
  filter: VerdictFilter,
): boolean {
  switch (filter) {
    case 'loanable':
      return verdict.loanable;
    case 'usable':
      return verdict.usable;
    case 'not_usable':
      return !verdict.usable;
  }
}
