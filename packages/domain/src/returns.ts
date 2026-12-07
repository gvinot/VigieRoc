/**
 * P6 · Enregistrer un retour (RM-21) : les scans rattachés à leurs emprunts, et l'anomalie d'un
 * problème signalé au retour (OPS-08, phase B section 4, gravité Q39 validée le 03/12).
 */
import type { Permission } from './access';
import {
  DEGRADED_PHYSICAL_CONDITIONS,
  PHYSICAL_CONDITIONS,
  type Availability,
  type PhysicalCondition,
  type SafetyStatus,
} from './statuses';

/**
 * Gravité d'une anomalie (Q39, validée le 03/12), d'après les deux catégories des recommandations
 * EPI de la FFME, plus un niveau mineur :
 * - minor : défaut sans effet sur la sécurité, l'équipement reste utilisable ;
 * - major : doute sur la sécurité, l'équipement est mis en retrait ;
 * - critical : défaut qui met la sécurité en jeu, sans réparation envisageable.
 */
export const ANOMALY_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type AnomalySeverity = (typeof ANOMALY_SEVERITIES)[number];

/** Q39 : une anomalie majeure ou critique immobilise toujours (restriction permise par RM-04). */
export function isImmobilizationImposed(severity: AnomalySeverity): boolean {
  return severity !== 'minor';
}

/**
 * Q39 : l'anomalie immobilise-t-elle ? Imposé pour une gravité majeure ou critique ; pour une
 * mineure, c'est la personne qui signale qui choisit.
 */
export function anomalyImmobilizes(severity: AnomalySeverity, requested: boolean): boolean {
  return isImmobilizationImposed(severity) || requested;
}

/**
 * [PROPOSITION de Guillaume du 07/12, à valider] L'état physique constaté au signalement : une
 * anomalie majeure ou critique le demande, parmi Usé, Endommagé et Hors d'usage, la règle du
 * contrôle non conforme ; pour une mineure, il reste facultatif, parmi les cinq états. Pour tous les
 * profils, adhérent et lecteur compris.
 */
export function isPhysicalConditionRequired(severity: AnomalySeverity): boolean {
  return severity !== 'minor';
}

/** Les états physiques qu'un signalement de cette gravité peut noter. */
export function anomalyPhysicalConditions(severity: AnomalySeverity): PhysicalCondition[] {
  return isPhysicalConditionRequired(severity)
    ? [...DEGRADED_PHYSICAL_CONDITIONS]
    : [...PHYSICAL_CONDITIONS];
}

export type AnomalyConditionRefusal =
  'physical_condition_required' | 'physical_condition_not_allowed';

/** Ce que l'API refuse dans l'état physique d'un signalement. */
export function anomalyConditionRefusal(
  severity: AnomalySeverity,
  condition: PhysicalCondition | undefined,
): AnomalyConditionRefusal | undefined {
  if (condition === undefined) {
    return isPhysicalConditionRequired(severity) ? 'physical_condition_required' : undefined;
  }
  return anomalyPhysicalConditions(severity).includes(condition)
    ? undefined
    : 'physical_condition_not_allowed';
}

/**
 * Section 4 : « Autorisé, À contrôler → Immobilisé » par une anomalie avec immobilisation.
 * [VALIDÉ le 03/12, H15] Un équipement déjà immobilisé ou rebuté ne change pas : aucune transition n'en part
 * pour une anomalie. Le résultat n'est jamais moins restrictif que le statut enregistré (RM-04).
 */
export function safetyStatusAfterAnomaly(
  recorded: SafetyStatus,
  immobilizing: boolean,
): SafetyStatus {
  if (!immobilizing) return recorded;
  return recorded === 'authorized' || recorded === 'to_inspect' ? 'immobilized' : recorded;
}

/** OPS-08 depuis la fiche : les raisons de refuser un signalement ([HYPOTHÈSE H55]). */
export const REPORT_REFUSALS = ['disposed', 'in_maintenance'] as const;
export type ReportRefusal = (typeof REPORT_REFUSALS)[number];

/**
 * OPS-08 depuis la fiche : peut-on signaler une anomalie sur cet équipement ? [HYPOTHÈSE H55]
 * Refusé pour un équipement rebuté (plus rien à décider) et en maintenance (l'équipement est chez
 * le réparateur ; ce qui revient se constate au retour de maintenance, H46). Un composant rattaché
 * suit la disponibilité de son ensemble (RM-29) : on passe celle de l'ensemble.
 *
 * Sont acceptés : un équipement emprunté (l'emprunteur voit le défaut le premier ; il reste
 * emprunté), un composant rattaché (l'anomalie porte sur lui), un équipement qui a déjà une
 * anomalie ouverte, et un rebut proposé : proposer le rebut laisse le statut tel quel (H47), et
 * l'équipement peut rester prêtable. Refuser cacherait un défaut.
 */
export function reportRefusal(input: {
  readonly availability: Availability;
  readonly safetyStatus: SafetyStatus;
}): ReportRefusal | undefined {
  if (input.safetyStatus === 'disposed') return 'disposed';
  if (input.availability === 'in_maintenance') return 'in_maintenance';
  return undefined;
}

/**
 * Q39 et section 7 : les permissions qu'un signalement demande ([VALIDÉ H56, 04/12]). Une
 * immobilisation imposée, pour une anomalie majeure ou critique, est une règle : `anomaly.report`
 * suffit, lecteur compris. Immobiliser une anomalie mineure est un choix, l'action « Immobiliser » :
 * il faut aussi `safety.restrict`.
 */
export function reportPermissions(
  severity: AnomalySeverity,
  immobilize: boolean,
): readonly Permission[] {
  return immobilize && !isImmobilizationImposed(severity)
    ? ['anomaly.report', 'safety.restrict']
    : ['anomaly.report'];
}

/** Une ligne d'emprunt pas encore rendue. */
export interface OpenLoanLine {
  readonly loanId: string;
  readonly code: string;
}

/** Un emprunt touché par le retour : ce qui revient, ce qui manque. */
export interface ReturnedLoan {
  readonly loanId: string;
  /** Dans l'ordre des scans. */
  readonly returned: string[];
  /** Dans l'ordre des lignes de l'emprunt : ils restent empruntés. */
  readonly missing: string[];
}

export interface ReturnPlan {
  /** Dans l'ordre du premier scan de chaque emprunt. */
  readonly loans: ReturnedLoan[];
  /** Les codes qui ne sont sur aucune ligne ouverte. */
  readonly notOnLoan: string[];
}

/**
 * P6, étapes 1 et 3 : les équipements scannés dans n'importe quel ordre sont rattachés à leurs
 * emprunts ; pour chaque emprunt touché, ce qui n'est pas scanné manque et reste emprunté. Un
 * emprunt dont rien n'est scanné n'est pas touché. Un code scanné deux fois compte une fois.
 */
export function planReturn(
  scanned: readonly string[],
  openLines: readonly OpenLoanLine[],
): ReturnPlan {
  const loanOf = new Map(openLines.map((l) => [l.code, l.loanId]));
  const loans = new Map<string, string[]>();
  const notOnLoan: string[] = [];
  for (const code of new Set(scanned)) {
    const loanId = loanOf.get(code);
    if (loanId === undefined) {
      notOnLoan.push(code);
      continue;
    }
    const returned = loans.get(loanId) ?? [];
    returned.push(code);
    loans.set(loanId, returned);
  }
  return {
    loans: [...loans].map(([loanId, returned]) => ({
      loanId,
      returned,
      missing: openLines
        .filter((l) => l.loanId === loanId && !returned.includes(l.code))
        .map((l) => l.code),
    })),
    notOnLoan,
  };
}
