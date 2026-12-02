/**
 * Libellés de l'interface : les mots du glossaire (phase B, section 1), repris dans
 * docs/06-regles-metier.md, et le vocabulaire fixe du design system (Rédaction).
 */
import type { Availability, PhysicalCondition, SafetyStatus, VerdictTitle } from '@app/domain';

export const SAFETY_STATUS_LABELS: Readonly<Record<SafetyStatus, string>> = {
  authorized: 'Autorisé',
  to_inspect: 'À contrôler',
  immobilized: 'Immobilisé',
  disposed: 'Rebuté',
};

export const AVAILABILITY_LABELS: Readonly<Record<Availability, string>> = {
  available: 'Disponible',
  reserved: 'Réservé',
  on_loan: 'Emprunté',
  in_maintenance: 'En maintenance',
  missing: 'Introuvable',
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
