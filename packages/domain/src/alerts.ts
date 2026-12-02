/**
 * Alertes du tableau de bord (phase B section 5) : RM-08, RM-20, RM-22, RM-31.
 *
 * Calculées à la volée en V1, sans état « vue » ou « traitée » : une alerte disparaît quand sa
 * condition n'est plus vraie. Les rebutés sont exclus partout.
 */
import { addMonths, compareDates, daysBetween, type IsoDate } from './dates';
import type { Verdict, EquipmentState } from './verdict';

/** Gravités, de la plus haute à la plus basse. */
export const ALERT_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

/** Types d'alertes, dans l'ordre d'affichage : par gravité, la sécurité d'abord. */
export const ALERT_TYPES = [
  'loaned_not_usable', // Critique : équipement emprunté devenu non utilisable (RM-31)
  'end_of_life_passed', // Critique : date limite dépassée
  'inspection_overdue', // Haute : contrôle échu
  'open_anomaly', // Haute : anomalie ouverte
  'loan_overdue', // Haute : emprunt en retard
  'inspection_soon', // Moyenne : contrôle à venir
  'obsolescence_n1', // Moyenne : date limite dans 12 mois ou moins (RM-22)
  'long_loan', // Moyenne : emprunt long sans date de retour (RM-20)
  'missing', // Moyenne : introuvable
  'obsolescence_n2', // Basse : date limite dans 13 à 24 mois (RM-22)
  'record_incomplete', // Basse : fiche à compléter (RM-08)
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const ALERT_SEVERITY: Readonly<Record<AlertType, AlertSeverity>> = {
  loaned_not_usable: 'critical',
  end_of_life_passed: 'critical',
  inspection_overdue: 'high',
  open_anomaly: 'high',
  loan_overdue: 'high',
  inspection_soon: 'medium',
  obsolescence_n1: 'medium',
  long_loan: 'medium',
  missing: 'medium',
  obsolescence_n2: 'low',
  record_incomplete: 'low',
};

/** Paramètres du club pour les alertes (club_settings, PAR-09). */
export interface AlertSettings {
  /** « Contrôle à venir » : échéance dans ce nombre de jours (30 par défaut, phase B). */
  readonly inspectionSoonDays: number;
  /** Horizon N-1 en mois (12 par défaut, données initiales de la phase C). */
  readonly obsolescenceN1Months: number;
  /** Horizon N-2 en mois (24 par défaut). */
  readonly obsolescenceN2Months: number;
  /** RM-20 : délai d'emprunt long, en jours. Aucune valeur par défaut dans les sources. */
  readonly longLoanDays: number;
}

export const DEFAULT_ALERT_HORIZONS = {
  inspectionSoonDays: 30,
  obsolescenceN1Months: 12,
  obsolescenceN2Months: 24,
} as const;

/** Données qui manquent à une fiche (alerte « fiche à compléter »). */
export type IncompleteField = 'end_of_life' | 'length';

/** Ce que le verdict ne dit pas et que les alertes demandent. */
export interface AlertFacts {
  /** Le type suit la longueur (cordes) et elle est inconnue (phase C, valeurs inconnues). */
  readonly lengthUnknown: boolean;
}

/** Données obligatoires manquantes : date limite indéterminée (RM-08), longueur de corde. */
export function incompleteFields(eq: EquipmentState, facts: AlertFacts): IncompleteField[] {
  const fields: IncompleteField[] = [];
  if (eq.endOfLife.kind === 'undetermined') fields.push('end_of_life');
  if (facts.lengthUnknown) fields.push('length');
  return fields;
}

/** Alertes portées par un équipement. */
export function equipmentAlerts(
  eq: EquipmentState,
  verdict: Verdict,
  facts: AlertFacts,
  today: IsoDate,
  settings: AlertSettings,
): AlertType[] {
  if (eq.safety.recordedStatus === 'disposed') return [];
  const alerts: AlertType[] = [];

  // RM-31 : sans action automatique sur l'emprunt, seulement l'alerte.
  if (eq.availability === 'on_loan' && !verdict.usable) alerts.push('loaned_not_usable');

  const eol = eq.endOfLife;
  if (eol.kind === 'known' && compareDates(today, eol.date) > 0) alerts.push('end_of_life_passed');

  const due = eq.safety.nextInspectionDueOn;
  if (eq.safety.inspectionRequired && due !== undefined) {
    const days = daysBetween(today, due);
    if (days < 0) alerts.push('inspection_overdue');
    else if (days <= settings.inspectionSoonDays) alerts.push('inspection_soon');
  }

  if (eol.kind === 'known' && compareDates(today, eol.date) <= 0) {
    const n1 = addMonths(today, settings.obsolescenceN1Months);
    const n2 = addMonths(today, settings.obsolescenceN2Months);
    if (compareDates(eol.date, n1) <= 0) alerts.push('obsolescence_n1');
    else if (compareDates(eol.date, n2) <= 0) alerts.push('obsolescence_n2');
  }

  if (eq.availability === 'missing') alerts.push('missing');
  if (incompleteFields(eq, facts).length > 0) alerts.push('record_incomplete');

  return sortAlerts(alerts);
}

/** Un emprunt en cours. */
export interface OpenLoan {
  readonly loanedOn: IsoDate;
  /** Date de retour prévue, facultative (RM-20). */
  readonly dueOn?: IsoDate;
}

/** Alertes portées par un emprunt en cours : retard, ou emprunt long sans date (RM-20). */
export function loanAlerts(loan: OpenLoan, today: IsoDate, settings: AlertSettings): AlertType[] {
  if (loan.dueOn !== undefined) {
    return compareDates(today, loan.dueOn) > 0 ? ['loan_overdue'] : [];
  }
  return daysBetween(loan.loanedOn, today) > settings.longLoanDays ? ['long_loan'] : [];
}

/** Trie des alertes dans l'ordre d'affichage. */
export function sortAlerts(alerts: readonly AlertType[]): AlertType[] {
  return [...alerts].sort((a, b) => ALERT_TYPES.indexOf(a) - ALERT_TYPES.indexOf(b));
}
