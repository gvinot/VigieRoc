/**
 * Valeurs fixées par le code (D-21). Les codes sont en anglais, comme les tables ; les libellés
 * français vivent dans l'interface et suivent le glossaire de la phase B.
 *
 * RM-01 : état physique, statut de sécurité et disponibilité sont trois champs indépendants.
 */

/** Statut de sécurité enregistré : autorisé, à contrôler, immobilisé, rebuté. */
export const SAFETY_STATUSES = ['authorized', 'to_inspect', 'immobilized', 'disposed'] as const;
export type SafetyStatus = (typeof SAFETY_STATUSES)[number];

/** Disponibilité : disponible, réservé, emprunté, en maintenance, introuvable. */
export const AVAILABILITIES = [
  'available',
  'reserved',
  'on_loan',
  'in_maintenance',
  'missing',
] as const;
export type Availability = (typeof AVAILABILITIES)[number];

/** État physique : neuf, bon, usé, endommagé, hors d'usage. Un constat, sans effet sur le verdict. */
export const PHYSICAL_CONDITIONS = ['new', 'good', 'worn', 'damaged', 'unusable'] as const;
export type PhysicalCondition = (typeof PHYSICAL_CONDITIONS)[number];

/** Première utilisation : jamais utilisé, ou en service (date connue ou non). */
export const FIRST_USE_STATUSES = ['never_used', 'in_service'] as const;
export type FirstUseStatus = (typeof FIRST_USE_STATUSES)[number];

/**
 * RM-17 : modalité d'emprunt, portée par le type et ajustable par modèle (RM-28).
 * - not_loanable : non empruntable ;
 * - official_outing : sorties officielles seulement ;
 * - personal_allowed : sortie perso autorisée, donc aussi les sorties officielles (H4, VALIDÉ le 02/12).
 */
export const LOAN_MODES = ['not_loanable', 'official_outing', 'personal_allowed'] as const;
export type LoanMode = (typeof LOAN_MODES)[number];

/** Nature d'un emprunt : sortie officielle ou sortie perso. */
export const LOAN_KINDS = ['official_outing', 'personal'] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];

/** RM-28 : la modalité du modèle, si elle est ajustée, remplace celle du type. */
export function effectiveLoanMode(typeMode: LoanMode, modelMode?: LoanMode): LoanMode {
  return modelMode ?? typeMode;
}

/**
 * RM-17 : la modalité autorise-t-elle ce prêt ? Sans nature précisée (fiche d'un équipement),
 * il suffit que l'équipement soit empruntable d'une façon ou d'une autre.
 */
export function isLoanModeCompatible(mode: LoanMode, kind?: LoanKind): boolean {
  if (mode === 'not_loanable') return false;
  if (kind === 'personal') return mode === 'personal_allowed';
  return true;
}
