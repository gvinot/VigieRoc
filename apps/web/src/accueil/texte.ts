/**
 * Les mots de l'accueil (TDB-01) : libellés des alertes de la phase B (section 5), tels que les
 * écrit la maquette AccueilAlertesMobile, et les nombres de l'API mis en forme. Aucun nombre n'est
 * calculé ici.
 */
import type { DashboardSummary } from '@app/contracts';
import type { AlertSeverity, AlertType } from '@app/domain';

const numbers = new Intl.NumberFormat('fr-FR');

/** « 1 612 », avec l'espace fine insécable du français. */
export const formatCount = (n: number): string => numbers.format(n);

/** Le libellé d'une alerte, au singulier puis au pluriel (maquette AccueilAlertesMobile). */
const ALERT_NAMES: Readonly<Record<AlertType, readonly [string, string]>> = {
  loaned_not_usable: ['Emprunté, devenu non utilisable', 'Empruntés, devenus non utilisables'],
  // Demande du 07/12 : « Date limite dépassée » devient « Obsolète », comme le filtre (H152).
  end_of_life_passed: ['Obsolète', 'Obsolète'],
  inspection_overdue: ['Contrôle échu', 'Contrôles échus'],
  open_anomaly: ['Anomalie ouverte', 'Anomalies ouvertes'],
  loan_overdue: ['Emprunt en retard', 'Emprunts en retard'],
  inspection_soon: ['Contrôle à venir', 'Contrôles à venir'],
  obsolescence_n1: ['Obsolescence N-1', 'Obsolescence N-1'],
  long_loan: ['Emprunt long', 'Emprunts longs'],
  missing: ['Introuvable', 'Introuvables'],
  obsolescence_n2: ['Obsolescence N-2', 'Obsolescence N-2'],
  record_incomplete: ['Fiche à compléter', 'Fiches à compléter'],
};

export const alertLabel = (type: AlertType, count: number): string =>
  ALERT_NAMES[type][count > 1 ? 1 : 0];

/** Les gravités d'alerte (phase B, section 5 ; design system, Gravite). */
export const ALERT_SEVERITY_LABELS: Readonly<Record<AlertSeverity, string>> = {
  critical: 'Critique',
  high: 'Haute',
  medium: 'Moyenne',
  low: 'Basse',
};

export const ALERT_SEVERITY_CLASSES: Readonly<Record<AlertSeverity, string>> = {
  critical: 'ep-gravite--critique',
  high: 'ep-gravite--haute',
  medium: 'ep-gravite--moyenne',
  low: 'ep-gravite--basse',
};

const SEVERITY_WORDS = [
  ['critical', 'critique'],
  ['major', 'majeure'],
  ['minor', 'mineure'],
] as const;

/** « 1 critique, 1 majeure, 1 mineure » : la plus grave d'abord, sans les gravités absentes. */
export function anomaliesBySeverityText(
  counts: DashboardSummary['openAnomaliesBySeverity'],
): string {
  return SEVERITY_WORDS.filter(([key]) => counts[key] > 0)
    .map(([key, word]) => `${formatCount(counts[key])} ${word}${counts[key] > 1 ? 's' : ''}`)
    .join(', ');
}
