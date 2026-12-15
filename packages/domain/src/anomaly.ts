/**
 * P8 · Décider après une anomalie (OPS-11, OPS-09) : les quatre décisions d'une personne habilitée
 * et la validation du rebut par un administrateur. Règles : RM-04, RM-05, RM-06, RM-10, RM-15,
 * RM-29 et la section 4 de la phase B (statuts et transitions).
 */
import type { Permission } from './access';
import type { InspectionResult } from './inspection';
import type { Availability, SafetyStatus } from './statuses';

/**
 * P8, étape 2 : les suites possibles d'une anomalie ouverte. Les quatre de la phase B, et
 * « Clore, reste en service » ([PROPOSITION du 15/12], Q80) pour un équipement non immobilisé.
 */
export const ANOMALY_DECISIONS = [
  'return_to_service',
  'replace_component',
  'send_to_maintenance',
  'propose_disposal',
  'close_in_service',
] as const;
export type AnomalyDecision = (typeof ANOMALY_DECISIONS)[number];

/** La décision notée sur l'anomalie (phase C, table `anomalies`). */
export const DECISION_OUTCOMES = {
  return_to_service: 'returned_to_service',
  replace_component: 'component_replaced',
  send_to_maintenance: 'sent_to_maintenance',
  propose_disposal: 'disposal_proposed',
  close_in_service: 'closed_in_service',
} as const satisfies Record<AnomalyDecision, string>;
export type AnomalyOutcome = (typeof DECISION_OUTCOMES)[AnomalyDecision];

/**
 * La permission de chaque décision. Phase B, section 7 : `inspection.record` permet de remettre en
 * service, `disposal.propose` de proposer un rebut. [HYPOTHÈSE H45] Remplacer un composant et
 * envoyer en maintenance demandent aussi `inspection.record`, avec une habilitation EPI valide :
 * l'acteur de P8 est la personne habilitée. [PROPOSITION du 15/12] Clore une anomalie qui laisse
 * l'équipement en service : une personne habilitée EPI, comme la remise en service.
 */
export const DECISION_PERMISSION = {
  return_to_service: 'inspection.record',
  replace_component: 'inspection.record',
  send_to_maintenance: 'inspection.record',
  propose_disposal: 'disposal.propose',
  close_in_service: 'inspection.record',
} as const satisfies Record<AnomalyDecision, Permission>;

// --- Les suites possibles selon l'état -----------------------------------------------------------

/** Ce que les suites d'une anomalie lisent de l'équipement qu'elle touche. */
export interface DecisionState {
  /**
   * [HYPOTHÈSE H177] L'équipement de l'anomalie, ou ce qui se contrôle (l'ensemble d'un composant
   * rattaché), a le statut enregistré « Immobilisé ».
   */
  readonly immobilized: boolean;
  /** Ce qui se contrôle a des composants : un ensemble (RM-15). */
  readonly isSet: boolean;
  /** L'équipement de l'anomalie est un composant rattaché à un ensemble. */
  readonly attachedComponent: boolean;
}

export type DecisionRefusal =
  'not_immobilized' | 'immobilized' | 'not_a_set' | 'attached_component';

/**
 * Pourquoi une suite est sans objet, selon l'état ; `undefined` si elle est possible.
 *
 * - Remettre en service : seulement un équipement immobilisé (RM-05, audit du club du 12/12,
 *   [VALIDÉ le 12/12]).
 * - Remplacer un composant : seulement un ensemble (RM-15).
 * - Proposer le rebut : pas un composant rattaché, qui se rebute en le remplaçant ([HYPOTHÈSE H47]).
 * - Envoyer en maintenance : toujours possible.
 * - Clore, reste en service ([PROPOSITION du 15/12], Q80) : seulement un équipement non
 *   immobilisé. Rien n'est levé (RM-04) : le statut de sécurité ne change pas, l'anomalie est
 *   close. Un équipement immobilisé ne revient en service que par RM-05.
 */
export function decisionRefusal(
  decision: AnomalyDecision,
  state: DecisionState,
): DecisionRefusal | undefined {
  switch (decision) {
    case 'return_to_service':
      return state.immobilized ? undefined : 'not_immobilized';
    case 'replace_component':
      return state.isSet ? undefined : 'not_a_set';
    case 'propose_disposal':
      return state.attachedComponent ? 'attached_component' : undefined;
    case 'send_to_maintenance':
      return undefined;
    case 'close_in_service':
      return state.immobilized ? 'immobilized' : undefined;
  }
}

/** Les suites possibles selon l'état, dans l'ordre de `ANOMALY_DECISIONS`. */
export function possibleDecisions(state: DecisionState): AnomalyDecision[] {
  return ANOMALY_DECISIONS.filter((d) => decisionRefusal(d, state) === undefined);
}

// --- Remettre en service -------------------------------------------------------------------------

export type ReturnToServiceRefusal = 'inspection_missing' | 'inspection_non_compliant';

/**
 * RM-05 : la remise en service exige un contrôle conforme enregistré par une personne habilitée.
 * [HYPOTHÈSE H43] C'est le dernier contrôle lié à l'anomalie qui compte : non conforme, l'anomalie
 * reste ouverte.
 */
export function returnToServiceRefusal(
  latest: InspectionResult | undefined,
): ReturnToServiceRefusal | undefined {
  if (latest === undefined) return 'inspection_missing';
  return latest === 'compliant' ? undefined : 'inspection_non_compliant';
}

// --- Remplacer un composant ----------------------------------------------------------------------

/** Le composant qui entrerait dans l'ensemble. */
export interface ReplacementCandidate {
  readonly typeId: string;
  /** L'ensemble auquel il est déjà rattaché, s'il l'est. */
  readonly parentId?: string;
  readonly safetyStatus: SafetyStatus;
  readonly availability: Availability;
  /** Un rebut proposé ou validé (RM-06). */
  readonly disposalOpen: boolean;
  readonly openAnomaly: boolean;
}

export type ReplacementRefusal =
  | 'not_attached'
  | 'other_type'
  | 'attached'
  | 'not_authorized'
  | 'not_available'
  | 'disposal_open'
  | 'open_anomaly';

/**
 * RM-15 et P8, étape 3 : le composant retiré est rattaché à cet ensemble ; le nouveau vient des
 * composants libres du même type. [HYPOTHÈSE H44] Le nouveau est autorisé (RM-04 : rien ne lève
 * sa restriction en entrant dans l'ensemble), disponible, sans rebut en cours ni anomalie ouverte.
 */
export function replacementRefusal(
  removed: { readonly typeId: string; readonly parentId?: string },
  setId: string,
  added: ReplacementCandidate,
): ReplacementRefusal | undefined {
  if (removed.parentId !== setId) return 'not_attached';
  if (added.typeId !== removed.typeId) return 'other_type';
  if (added.parentId !== undefined) return 'attached';
  if (added.safetyStatus !== 'authorized') return 'not_authorized';
  if (added.availability !== 'available') return 'not_available';
  if (added.disposalOpen) return 'disposal_open';
  if (added.openAnomaly) return 'open_anomaly';
  return undefined;
}

/**
 * Le statut de l'ensemble après le remplacement. Section 4 : un ensemble ne revient à « autorisé »
 * que par un « contrôle conforme après réparation ou remplacement de composant » ; RM-04 : rien
 * d'automatique ne lève une restriction. [HYPOTHÈSE H44] L'ensemble est donc immobilisé jusqu'à
 * ce contrôle, sauf s'il est rebuté.
 */
export function setStatusAfterReplacement(status: SafetyStatus): SafetyStatus {
  return status === 'disposed' ? 'disposed' : 'immobilized';
}

// --- Envoyer en maintenance ----------------------------------------------------------------------

/**
 * Section 4 : « Disponible → En maintenance », envoi en réparation ou chez le fabricant. Un
 * équipement emprunté, réservé, déjà en maintenance ou introuvable n'y part pas.
 */
export function maintenanceRefusal(availability: Availability): 'not_available' | undefined {
  return availability === 'available' ? undefined : 'not_available';
}

/** Ce que devient un équipement qui revient de maintenance. */
export type BackFromMaintenance =
  | { readonly refusal: 'not_in_maintenance' }
  | {
      readonly availability: 'available';
      readonly safetyStatus: SafetyStatus;
      /** L'anomalie qui l'a envoyé en maintenance est rouverte, pour la décision de P8. */
      readonly reopenAnomaly: boolean;
    };

/**
 * Section 4 : « En maintenance → Disponible : retour de maintenance ; contrôle requis si EPI ».
 * [HYPOTHÈSE H46] L'équipement redevient disponible, et rien ne se lève (RM-04) :
 * - immobilisé, il le reste ; sa remise en service passe par la décision de P8, après un contrôle
 *   conforme (RM-05) : l'anomalie qui l'a envoyé en maintenance est rouverte ;
 * - autorisé, un EPI qui se contrôle passe « à contrôler » : c'est le contrôle requis ;
 * - sinon, son statut ne change pas.
 */
export function backFromMaintenance(input: {
  readonly availability: Availability;
  /** Le statut de ce qui revient : l'équipement, ou l'ensemble d'un composant rattaché. */
  readonly safetyStatus: SafetyStatus;
  /** Un EPI dont le type a une liste de contrôle. */
  readonly inspectedPpe: boolean;
  /** Le statut du composant de l'anomalie, quand c'est l'ensemble qui est parti (RM-29). */
  readonly componentStatus?: SafetyStatus;
}): BackFromMaintenance {
  if (input.availability !== 'in_maintenance') return { refusal: 'not_in_maintenance' };
  const restricted = input.safetyStatus === 'authorized' && input.inspectedPpe;
  return {
    availability: 'available',
    safetyStatus: restricted ? 'to_inspect' : input.safetyStatus,
    reopenAnomaly: [input.safetyStatus, input.componentStatus].includes('immobilized'),
  };
}

// --- Rebut ---------------------------------------------------------------------------------------

/** Phase C, table `disposals` : proposé, approuvé, refusé, annulé. */
export const DISPOSAL_STATUSES = ['proposed', 'approved', 'refused', 'cancelled'] as const;
export type DisposalStatus = (typeof DISPOSAL_STATUSES)[number];

export type DisposalAction = 'approve' | 'refuse' | 'cancel';

/**
 * RM-06 : le rebut est terminal ; seul un administrateur peut l'annuler, avec motif. Un rebut
 * proposé se valide ou se refuse ; un rebut validé s'annule. Rien d'autre.
 */
export function disposalTransition(
  status: DisposalStatus,
  action: DisposalAction,
): DisposalStatus | undefined {
  if (status === 'proposed' && action === 'approve') return 'approved';
  if (status === 'proposed' && action === 'refuse') return 'refused';
  if (status === 'approved' && action === 'cancel') return 'cancelled';
  return undefined;
}

/**
 * Section 4 : « Rebuté → statut précédent », par annulation motivée d'un administrateur.
 * [HYPOTHÈSE H47] Le statut d'avant le rebut est noté à la validation ; inconnu, l'équipement
 * revient immobilisé, le plus restrictif hors rebut (RM-04).
 */
export function statusAfterDisposalCancellation(previous: SafetyStatus | undefined): SafetyStatus {
  return previous === undefined || previous === 'disposed' ? 'immobilized' : previous;
}
