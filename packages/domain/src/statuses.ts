/**
 * Valeurs fixées par le code (D-21). Les codes sont en anglais, comme les tables ; les libellés
 * français vivent dans l'interface et suivent le glossaire de la phase B.
 *
 * RM-01 : état physique, statut de sécurité et disponibilité sont trois champs indépendants.
 */

/** Statut de sécurité enregistré : autorisé, à contrôler, immobilisé, rebuté. */
export const SAFETY_STATUSES = ['authorized', 'to_inspect', 'immobilized', 'disposed'] as const;
export type SafetyStatus = (typeof SAFETY_STATUSES)[number];

/**
 * [VALIDÉ le 07/12] Statut de sécurité effectif, celui qu'affiche l'application (phase B,
 * section 4 ; phase C, vue equipment_effective_status) : les quatre statuts enregistrés et
 * « non autorisé », calculé à chaque lecture, jamais enregistré. Dans l'ordre du filtre Statut.
 */
export const EFFECTIVE_SAFETY_STATUSES = [
  'authorized',
  'to_inspect',
  'not_authorized',
  'immobilized',
  'disposed',
] as const;
export type EffectiveSafetyStatusCode = (typeof EFFECTIVE_SAFETY_STATUSES)[number];

/**
 * Les raisons automatiques de « non autorisé » : fin de vie, date limite inconnue, composant non
 * utilisable ; et, décision du 07/12 (phase B section 4 révision 117, phase C révision 42), liste
 * de contrôle manquante pour un type EPI.
 */
export const NOT_AUTHORIZED_REASONS = [
  'end_of_life',
  'end_of_life_unknown',
  'component_unusable',
  'checklist_missing',
] as const;
export type NotAuthorizedReason = (typeof NOT_AUTHORIZED_REASONS)[number];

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

/**
 * Les états d'un équipement abîmé : usé, endommagé, hors d'usage. Ce que note un dégât constaté,
 * au signalement comme au contrôle non conforme qui l'ouvre, hors mise en service ([VALIDÉ le
 * 07/12], Q69).
 */
export const DEGRADED_PHYSICAL_CONDITIONS = [
  'worn',
  'damaged',
  'unusable',
] as const satisfies readonly PhysicalCondition[];

/** Première utilisation : jamais utilisé, ou en service (date connue ou non). */
export const FIRST_USE_STATUSES = ['never_used', 'in_service'] as const;
export type FirstUseStatus = (typeof FIRST_USE_STATUSES)[number];

/**
 * RM-17 : modalité d'emprunt, portée par le type et ajustable par modèle (RM-28), puis par
 * équipement ([PROPOSITION du 07/12, à valider]).
 * - not_loanable : non empruntable ;
 * - official_outing : sorties officielles seulement ;
 * - personal_allowed : sortie perso autorisée, donc aussi les sorties officielles (H4, VALIDÉ le 02/12).
 */
export const LOAN_MODES = ['not_loanable', 'official_outing', 'personal_allowed'] as const;
export type LoanMode = (typeof LOAN_MODES)[number];

/** Nature d'un emprunt : sortie officielle ou sortie perso. */
export const LOAN_KINDS = ['official_outing', 'personal'] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];

/**
 * [HYPOTHÈSE H136] La modalité quand aucun niveau n'en donne : non empruntable, la plus restrictive
 * (RM-04 : l'absence d'un réglage ne peut pas ouvrir le prêt).
 */
export const DEFAULT_LOAN_MODE: LoanMode = 'not_loanable';

/**
 * RM-28, modifiée par la [PROPOSITION du 07/12, à valider] : trois niveaux, le type, puis le
 * modèle, puis l'équipement ; le plus précis l'emporte. Sur le type, la modalité est facultative :
 * c'est la valeur par défaut de ses modèles et de ses équipements.
 */
export function effectiveLoanMode(
  typeMode?: LoanMode,
  modelMode?: LoanMode,
  equipmentMode?: LoanMode,
): LoanMode {
  return equipmentMode ?? modelMode ?? typeMode ?? DEFAULT_LOAN_MODE;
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

/**
 * Les types d'événements du journal (phase C, table events) : les 23 de la phase C, plus
 * « étiquette manquante », ajouté le 06/12 (phase C, révision 38 ; H102, H104), et [HYPOTHÈSE
 * H184] « anomalie close », pour « Clore, reste en service » (Q80), à reporter en phase C.
 */
export const EVENT_TYPES = [
  'created', // création
  'updated', // modification
  'put_into_service', // mise en service
  'inspected', // contrôle
  'anomaly_reported', // anomalie signalée
  'immobilized', // immobilisation
  'returned_to_service', // remise en service
  'loaned', // emprunt
  'returned', // retour
  'moved', // mouvement
  'component_attached', // composant rattaché
  'component_detached', // composant détaché
  'component_replaced', // composant remplacé
  'length_changed', // longueur modifiée (coupe)
  'sent_to_maintenance', // départ en maintenance
  'back_from_maintenance', // retour de maintenance
  'declared_missing', // déclaré introuvable
  'found', // retrouvé
  'disposal_proposed', // rebut proposé
  'disposal_approved', // rebut approuvé
  'disposal_cancelled', // rebut annulé
  'end_of_life_recalculated', // date limite recalculée
  'corrected', // correction
  'label_missing', // étiquette manquante (06/12), sans effet sur le verdict
  'anomaly_closed', // anomalie close, l'équipement reste en service ([PROPOSITION du 15/12], Q80)
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** R22 et OPS-02 : comment la fiche a été ouverte, noté dans le journal des actions qui suivent. */
export const ACCESS_MODES = ['scan', 'swipe', 'search'] as const;
export type AccessMode = (typeof ACCESS_MODES)[number];
