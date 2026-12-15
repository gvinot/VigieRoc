/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») : les mots du panier et de ses actions groupées.
 */
import type { MovementRecorded } from '@app/contracts';
import type { BasketAction } from '@app/domain';
import { COLON } from '../controle/texte';

export const PANIER_HREF = '/panier';
export const PANIER_DEPLACER_HREF = '/panier/deplacer';
export const PANIER_REMISE_HREF = '/panier/remise';

/** Les actions groupées, dans l'ordre de l'API (`basketActions`). */
export const BASKET_ACTION_LABELS: Readonly<Record<BasketAction, string>> = {
  loan: 'Prêter',
  return: 'Enregistrer le retour',
  hand_over: 'Remettre pour une sortie',
  move: 'Déplacer',
  print_labels: 'Imprimer les étiquettes',
  inspect: 'Contrôler',
};

/** « 1 équipement », « 5 équipements ». */
export const countItems = (n: number) => `${String(n)} équipement${n > 1 ? 's' : ''}`;

/** Le nom de l'icône de l'en-tête : « Panier, 5 équipements ». */
export const basketButtonName = (n: number) => `Panier, ${countItems(n)}`;

/** Pourquoi un équipement n'est pas déplacé (`moveRefusal`), terminé par un point. */
export function moveRefusalText(r: MovementRecorded['refused'][number]): string {
  switch (r.reason) {
    case 'disposed':
      return 'rebuté, il ne se déplace plus.';
    case 'attached_component':
      return r.setCode
        ? `composant de ${r.setCode}${COLON} c'est l'ensemble qui se déplace.`
        : `composant rattaché${COLON} c'est l'ensemble qui se déplace.`;
    case 'on_loan':
      return `emprunté${COLON} il n'est pas au club.`;
    case 'same_place':
      return 'il est déjà à ce lieu.';
  }
}

/**
 * Ce que porte la navigation vers une action du panier : les équipements du panier, dans son
 * ordre. L'action les reprend, chacun avec son verdict, et l'API retire du panier ce qu'elle a
 * traité (`fromBasket`, H199).
 */
export interface PanierState {
  readonly basket: readonly string[];
}

/** Les codes du panier portés par la navigation, s'ils sont bien formés. */
export function readBasket(state: unknown): readonly string[] | undefined {
  if (typeof state !== 'object' || state === null || !('basket' in state)) return undefined;
  const { basket } = state;
  if (!Array.isArray(basket) || !basket.every((c) => typeof c === 'string')) return undefined;
  return basket.length > 0 ? basket : undefined;
}
