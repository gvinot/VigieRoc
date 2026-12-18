/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») [VALIDÉ le 12/12] : le panier est la sélection enregistrée, d'où
 * partent les actions groupées ; une rafale du scanner le remplit. Chaque équipement garde son
 * verdict : une action groupée s'applique un par un, et refuse avec sa raison.
 *
 * Ces fonctions ne lisent que des permissions et un état : elles ne jugent pas un verdict, qui
 * reste celui d'`evaluateVerdict`.
 */
import type { Permission } from './access';
import type { Availability, SafetyStatus } from './statuses';

/**
 * Les actions groupées du panier, dans l'ordre de l'écran : prêter (P5), enregistrer le retour
 * (P6), remettre pour une sortie (P4), déplacer (OPS-10), imprimer les étiquettes (INV-07),
 * contrôler en file (P7, jamais de contrôle groupé).
 */
export const BASKET_ACTIONS = [
  'loan',
  'return',
  'hand_over',
  'move',
  'print_labels',
  'inspect',
] as const;
export type BasketAction = (typeof BASKET_ACTIONS)[number];

/**
 * La permission de chaque action, celle du parcours qu'elle reprend (H197). Q93 [VALIDÉ le 18/12] :
 * imprimer les étiquettes demande `label.print`, comme depuis la sélection de l'Inventaire (au lieu
 * de `equipment.write`).
 */
export const BASKET_ACTION_PERMISSION: Readonly<Record<BasketAction, Permission>> = {
  loan: 'loan.write',
  return: 'loan.write',
  hand_over: 'loan.write',
  move: 'movement.write',
  print_labels: 'label.print',
  inspect: 'inspection.record',
};

/**
 * Les actions groupées de l'utilisateur, chacune selon sa permission (décision du 12/12).
 * Contrôler demande aussi une habilitation EPI valide ce jour (décision du 12/12, « Contrôler en
 * file ») : la permission seule ne suffit pas, comme pour l'onglet Contrôles (H170).
 *
 * [HYPOTHÈSE H197] Sans aucune action groupée, l'utilisateur n'a pas de panier : ni icône, ni
 * « Ajouter au panier », ni sélecteur « Unitaire / En rafale » au scanner (l'adhérent, le
 * président, le trésorier).
 */
export function basketActions(
  permissions: readonly Permission[],
  qualified: boolean,
): BasketAction[] {
  return BASKET_ACTIONS.filter(
    (a) => permissions.includes(BASKET_ACTION_PERMISSION[a]) && (a !== 'inspect' || qualified),
  );
}

/** Pourquoi un équipement ne se déplace pas (OPS-10). */
export const MOVE_REFUSALS = ['disposed', 'attached_component', 'on_loan', 'same_place'] as const;
export type MoveRefusal = (typeof MOVE_REFUSALS)[number];

/** Ce qu'un mouvement lit d'un équipement. */
export interface MoveState {
  readonly safetyStatus: SafetyStatus;
  readonly availability: Availability;
  /** Un composant rattaché à un ensemble (RM-15). */
  readonly attached: boolean;
  readonly siteId: string;
  readonly locationId?: string | undefined;
}

/** Le lieu où l'on déplace : un site, et un emplacement de ce site si on veut. */
export interface MoveTarget {
  readonly siteId: string;
  readonly locationId?: string | undefined;
}

/**
 * OPS-10 · Mouvement, unitaire ou groupé depuis le panier (décision du 12/12) : ce qui empêche de
 * déplacer un équipement, dans l'ordre où on le dit. Les trois premiers refus sont ceux de
 * l'action « Déplacer » de la fiche : un rebuté ne bouge plus ; un composant rattaché suit son
 * ensemble ; un équipement emprunté n'est pas au club. [HYPOTHÈSE H198] Un équipement déjà à ce
 * lieu est refusé aussi, pour que le journal ne note pas un mouvement qui n'en est pas un. Sans
 * lieu de destination, seuls les trois premiers comptent (la fiche).
 */
export function moveRefusal(state: MoveState, target?: MoveTarget): MoveRefusal | undefined {
  if (state.safetyStatus === 'disposed') return 'disposed';
  if (state.attached) return 'attached_component';
  if (state.availability === 'on_loan') return 'on_loan';
  if (
    target &&
    target.siteId === state.siteId &&
    (target.locationId ?? undefined) === (state.locationId ?? undefined)
  ) {
    return 'same_place';
  }
  return undefined;
}

/**
 * Ce qui reste au panier après une action groupée (décision du 12/12) : les équipements traités
 * en sortent, les refusés y restent, dans leur ordre. [HYPOTHÈSE H199] Le panier n'est vidé que
 * par l'utilisateur (« Tout vider », ou un équipement retiré), ou par une action lancée depuis le
 * panier, qui en retire ce qu'elle a traité : il est vide quand elle a tout traité. Une action
 * faite hors du panier ne le touche pas.
 */
export function remainingInBasket(
  basket: readonly string[],
  processed: readonly string[],
): string[] {
  const done = new Set(processed);
  return basket.filter((code) => !done.has(code));
}
