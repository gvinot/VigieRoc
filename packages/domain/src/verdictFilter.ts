/**
 * Le filtre « Verdict » de l'inventaire (INV-01), pour que les indicateurs Prêtables, Utilisables
 * et Non utilisables de l'accueil ouvrent leur liste (phase B, section 5).
 *
 * [HYPOTHÈSE H33] Trois valeurs, lues dans les réponses d'evaluateVerdict et non dans son titre :
 * Prêtable (RM-03), Utilisable (RM-02), qui comprend donc les prêtables, et Non utilisable. Le titre
 * seul ne suffit pas : « Fin de vie proche » est aussi prêtable (RM-33). Prêtable exclut les
 * équipements réservés, comme l'indicateur Prêtables (phase B), qui retire les quantités réservées
 * aujourd'hui ; les deux nombres sont égaux tant que les unités réservées sont affectées (RM-27).
 */
import type { Availability } from './statuses';
import type { Verdict } from './verdict';

export const VERDICT_FILTERS = ['loanable', 'usable', 'not_usable'] as const;
export type VerdictFilter = (typeof VERDICT_FILTERS)[number];

export function matchesVerdictFilter(
  verdict: Pick<Verdict, 'usable' | 'loanable'>,
  availability: Availability,
  filter: VerdictFilter,
): boolean {
  switch (filter) {
    case 'loanable':
      return verdict.loanable && availability !== 'reserved';
    case 'usable':
      return verdict.usable;
    case 'not_usable':
      return !verdict.usable;
  }
}
