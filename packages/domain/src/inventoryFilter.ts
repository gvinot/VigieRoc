/**
 * Les filtres de l'inventaire (INV-01), modifiés le 06/12 ([VALIDÉ le 06/12], [HYPOTHÈSE H101]).
 *
 * Au sein d'un filtre, plusieurs valeurs s'additionnent : l'équipement en a au moins une (« ou »).
 * Entre filtres, elles se cumulent : l'équipement passe chacun d'eux (« et »). Par exemple, Site
 * Descartes et Gonneville-la-Mallet, et Type Corde à simple : les cordes de l'un ou l'autre site.
 * Un filtre sans valeur ne retient rien.
 *
 * Le filtre Verdict garde un seul choix : ses valeurs s'emboîtent (un prêtable est utilisable,
 * H33), en additionner n'aurait pas de sens.
 *
 * Échéances est un seul filtre : ses alertes et « Fin de vie proche », un titre du verdict,
 * s'additionnent entre eux.
 *
 * La recherche n'est pas un filtre (elle cherche un texte) ; l'exclusion des rebutés non plus
 * (phase B, section 5) : l'API s'en charge.
 */
import type { AlertType } from './alerts';
import type { LabelState } from './labels';
import type { Availability, EffectiveSafetyStatusCode } from './statuses';
import type { Verdict } from './verdict';
import { matchesVerdictFilter, type VerdictFilter } from './verdictFilter';

/** « Sans emplacement », une valeur du filtre Emplacement (demande du 06/12, H100). */
export const NO_LOCATION = 'none';

/** Ce que l'inventaire sait d'un équipement pour le filtrer. */
export interface FilterableEquipment {
  readonly typeId: string;
  readonly categoryId: string;
  readonly siteId: string;
  readonly locationId?: string | undefined;
  /** Le statut de sécurité effectif, « non autorisé » compris (validé le 07/12). */
  readonly safetyStatus: EffectiveSafetyStatusCode;
  readonly availability: Availability;
  /** L'emprunteur de l'emprunt en cours, s'il y en a un. */
  readonly borrowerId?: string | undefined;
  readonly labelState: LabelState;
  readonly alerts: readonly AlertType[];
  /** Le verdict d'evaluateVerdict : l'inventaire ne le calcule pas. */
  readonly verdict: Pick<Verdict, 'title' | 'usable' | 'loanable'>;
}

/** Les valeurs choisies, filtre par filtre ; une liste vide ou absente ne filtre pas. */
export interface InventoryFilter {
  readonly typeIds?: readonly string[];
  readonly categoryIds?: readonly string[];
  readonly siteIds?: readonly string[];
  /** Des emplacements, et NO_LOCATION pour « Sans emplacement ». */
  readonly locationIds?: readonly string[];
  readonly safetyStatuses?: readonly EffectiveSafetyStatusCode[];
  readonly availabilities?: readonly Availability[];
  readonly borrowerIds?: readonly string[];
  readonly labelStates?: readonly LabelState[];
  /** Échéances : des alertes… */
  readonly alerts?: readonly AlertType[];
  /** … et des titres du verdict (« Fin de vie proche »), additionnés aux alertes. */
  readonly verdictTitles?: readonly Verdict['title'][];
  /** Un seul choix (H33). */
  readonly verdictFilter?: VerdictFilter | undefined;
}

/** Une liste vide ne filtre pas ; sinon, la valeur doit en être. */
function anyOf<T>(chosen: readonly T[] | undefined, value: T | undefined): boolean {
  if (!chosen || chosen.length === 0) return true;
  return value !== undefined && chosen.includes(value);
}

function matchesDeadlines(eq: FilterableEquipment, filter: InventoryFilter): boolean {
  const alerts = filter.alerts ?? [];
  const titles = filter.verdictTitles ?? [];
  if (alerts.length === 0 && titles.length === 0) return true;
  return alerts.some((a) => eq.alerts.includes(a)) || titles.includes(eq.verdict.title);
}

/** L'équipement passe-t-il tous les filtres choisis ? */
export function matchesInventoryFilter(eq: FilterableEquipment, filter: InventoryFilter): boolean {
  return (
    anyOf(filter.typeIds, eq.typeId) &&
    anyOf(filter.categoryIds, eq.categoryId) &&
    anyOf(filter.siteIds, eq.siteId) &&
    anyOf(filter.locationIds, eq.locationId ?? NO_LOCATION) &&
    anyOf(filter.safetyStatuses, eq.safetyStatus) &&
    anyOf(filter.availabilities, eq.availability) &&
    anyOf(filter.borrowerIds, eq.borrowerId) &&
    anyOf(filter.labelStates, eq.labelState) &&
    matchesDeadlines(eq, filter) &&
    (filter.verdictFilter === undefined ||
      matchesVerdictFilter(eq.verdict, eq.availability, filter.verdictFilter))
  );
}
