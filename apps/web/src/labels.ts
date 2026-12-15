/**
 * Libellés de l'interface : les mots du glossaire (phase B, section 1), repris dans
 * docs/06-regles-metier.md, et le vocabulaire fixe du design system (Rédaction).
 */
import type {
  AnomalyNature,
  AnomalySeverity,
  Availability,
  EffectiveSafetyStatusCode,
  EventType,
  InspectionKind,
  LoanMode,
  NotAuthorizedReason,
  PhysicalCondition,
  SafetyStatus,
  VerdictTitle,
} from '@app/domain';

export const SAFETY_STATUS_LABELS: Readonly<Record<SafetyStatus, string>> = {
  authorized: 'Autorisé',
  to_inspect: 'À contrôler',
  immobilized: 'Immobilisé',
  disposed: 'Rebuté',
};

/**
 * [VALIDÉ le 07/12] Le statut de sécurité effectif, celui qu'affichent la fiche, l'inventaire et
 * ses filtres : les quatre statuts enregistrés et « Non autorisé », calculé.
 */
export const EFFECTIVE_SAFETY_STATUS_LABELS: Readonly<Record<EffectiveSafetyStatusCode, string>> = {
  ...SAFETY_STATUS_LABELS,
  not_authorized: 'Non autorisé',
};

/** La raison de « Non autorisé », suivie de « automatique » sur la fiche (design system, Verdict). */
export const NOT_AUTHORIZED_REASON_LABELS: Readonly<Record<NotAuthorizedReason, string>> = {
  end_of_life: 'Fin de vie',
  end_of_life_unknown: 'Date limite inconnue',
  component_unusable: 'Composant non utilisable',
  // Décision du 07/12 : un type EPI sans liste de contrôle (H118).
  checklist_missing: 'Liste de contrôle manquante',
};

export const AVAILABILITY_LABELS: Readonly<Record<Availability, string>> = {
  available: 'Disponible',
  reserved: 'Réservé',
  on_loan: 'Emprunté',
  in_maintenance: 'En maintenance',
  missing: 'Introuvable',
};

/**
 * RM-17 : les trois modalités d'emprunt, dans l'ordre des choix, avec les mots de la demande du
 * 07/12 (« sorties officielles seulement »).
 */
export const LOAN_MODE_LABELS: Readonly<Record<LoanMode, string>> = {
  not_loanable: 'Non empruntable',
  official_outing: 'Sorties officielles seulement',
  personal_allowed: 'Sortie perso autorisée',
};

/** « Bon état » plutôt que « Bon » seul, comme dans les maquettes et le composant Pastille. */
export const PHYSICAL_CONDITION_LABELS: Readonly<Record<PhysicalCondition, string>> = {
  new: 'Neuf',
  good: 'Bon état',
  worn: 'Usé',
  damaged: 'Endommagé',
  unusable: "Hors d'usage",
};

export const VERDICT_LABELS: Readonly<Record<VerdictTitle, string>> = {
  loanable: 'Prêtable',
  end_of_life_near: 'Fin de vie proche',
  usable: 'Utilisable',
  to_inspect: 'À contrôler',
  to_complete: 'À compléter',
  immobilized: 'Immobilisé',
  end_of_life: 'Fin de vie',
  not_usable: 'Non utilisable',
  disposed: 'Rebuté',
};

/** Gravité d'une anomalie (Q39, validée le 03/12 ; design system, Gravite). */
export const SEVERITY_LABELS: Readonly<Record<AnomalySeverity, string>> = {
  minor: 'Mineure',
  major: 'Majeure',
  critical: 'Critique',
};

/** Ce que veut dire chaque gravité, d'après la grille de la phase B (Q39). */
export const SEVERITY_HELP: Readonly<Record<AnomalySeverity, string>> = {
  minor: "défaut sans effet sur la sécurité, l'équipement reste utilisable.",
  major: "doute sur la sécurité, l'équipement est mis en retrait.",
  critical: 'défaut qui met la sécurité en jeu, sans réparation envisageable.',
};

/**
 * [VALIDÉ le 07/12] La nature d'une anomalie, au signalement : un dégât
 * constaté demande l'état physique ; un événement subi ou autre ne le change pas.
 */
export const ANOMALY_NATURE_LABELS: Readonly<Record<AnomalyNature, string>> = {
  damage: 'Dégât constaté',
  event: 'Événement subi',
  other: 'Autre',
};

/** Ce que recouvre chaque nature (proposition du 07/12). */
export const ANOMALY_NATURE_HELP: Readonly<Record<AnomalyNature, string>> = {
  damage: "un dégât visible : l'état physique constaté est demandé.",
  event: "chute importante, choc, produit chimique, chaleur : l'état physique ne change pas.",
  other: "manquant, marquage, notice : l'état physique ne change pas.",
};

/**
 * Les types d'événements du journal (phase C, table events), tels que l'historique les nomme
 * (OPS-12, maquette FicheComplete), plus « étiquette manquante », ajouté le 06/12.
 */
export const EVENT_TYPE_LABELS: Readonly<Record<EventType, string>> = {
  created: 'Création',
  updated: 'Modification',
  put_into_service: 'Mise en service',
  inspected: 'Contrôle',
  anomaly_reported: 'Anomalie signalée',
  immobilized: 'Immobilisation',
  returned_to_service: 'Remise en service',
  loaned: 'Emprunt',
  returned: 'Retour',
  moved: 'Mouvement',
  component_attached: 'Composant rattaché',
  component_detached: 'Composant détaché',
  component_replaced: 'Composant remplacé',
  length_changed: 'Longueur modifiée',
  sent_to_maintenance: 'Départ en maintenance',
  back_from_maintenance: 'Retour de maintenance',
  declared_missing: 'Déclaré introuvable',
  found: 'Retrouvé',
  disposal_proposed: 'Rebut proposé',
  disposal_approved: 'Rebut approuvé',
  disposal_cancelled: 'Rebut annulé',
  end_of_life_recalculated: 'Date limite recalculée',
  corrected: 'Correction',
  label_missing: 'Étiquette manquante',
  // [PROPOSITION du 15/12] Q80 : « Clore, reste en service » (H184).
  anomaly_closed: 'Anomalie close',
};

/** La nature d'un contrôle (phase C, table inspections). */
export const INSPECTION_KIND_LABELS: Readonly<Record<InspectionKind, string>> = {
  periodic: 'Contrôle périodique',
  commissioning: 'Contrôle de mise en service',
  after_anomaly: 'Contrôle après anomalie',
  after_repair: 'Contrôle après réparation',
};
