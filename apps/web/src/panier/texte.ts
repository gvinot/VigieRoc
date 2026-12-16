/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») : les mots du panier et de ses actions groupées.
 */
import type { MovementRecorded } from '@app/contracts';
import type { BasketAction } from '@app/domain';
import { COLON } from '../controle/texte';

/**
 * Q95 (décision de Guillaume du 16/12) : l'adresse de l'écran du sac devient `/sac`, et ses
 * actions la suivent ; l'ancienne adresse `/panier` y mène ([HYPOTHÈSE H220]).
 */
export const PANIER_HREF = '/sac';
export const PANIER_DEPLACER_HREF = '/sac/deplacer';
export const PANIER_REMISE_HREF = '/sac/remise';
/** Les anciennes adresses, gardées pour un lien ou un favori : elles redirigent. */
export const ANCIENNES_ADRESSES_PANIER: readonly (readonly [string, string])[] = [
  ['/panier', PANIER_HREF],
  ['/panier/deplacer', PANIER_DEPLACER_HREF],
  ['/panier/remise', PANIER_REMISE_HREF],
];

/** Les actions groupées, dans l'ordre de l'API (`basketActions`). */
export const BASKET_ACTION_LABELS: Readonly<Record<BasketAction, string>> = {
  loan: 'Prêter',
  return: 'Enregistrer le retour',
  hand_over: 'Remettre pour une sortie',
  move: 'Déplacer',
  print_labels: 'Imprimer les étiquettes',
  inspect: 'Contrôler',
};

/**
 * Décision du 16/12 : en sélection, chaque action groupée dit combien d'équipements elle prend
 * (« Prêter 3 », « Contrôler 3 »). [HYPOTHÈSE H213] La tournure des actions dont le libellé ne
 * se termine pas par son verbe (« Remettre 3 pour une sortie »).
 */
export const basketSelectionLabel = (action: BasketAction, n: number): string => {
  // Rien de coché : le libellé ordinaire, comme « Contrôler » dans l'Inventaire.
  if (n === 0) return BASKET_ACTION_LABELS[action];
  const count = String(n);
  switch (action) {
    case 'loan':
      return `Prêter ${count}`;
    case 'return':
      return `Enregistrer le retour de ${count}`;
    case 'hand_over':
      return `Remettre ${count} pour une sortie`;
    case 'move':
      return `Déplacer ${count}`;
    case 'print_labels':
      return `Imprimer ${count} étiquette${n > 1 ? 's' : ''}`;
    case 'inspect':
      return `Contrôler ${count}`;
  }
};

/** « 1 équipement », « 5 équipements ». */
export const countItems = (n: number) => `${String(n)} équipement${n > 1 ? 's' : ''}`;

/**
 * Le nom de l'icône de l'en-tête : « Sac, 5 équipements ». Décision du 16/12 : le panier
 * s'appelle « Sac » à l'écran ; les identifiants du code ne changent pas, l'adresse devient
 * `/sac` (Q95).
 */
export const basketButtonName = (n: number) => `Sac, ${countItems(n)}`;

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
 * ordre, ou seulement ceux de la sélection (décision du 16/12). L'action les reprend, chacun avec son verdict, et l'API retire du panier ce qu'elle a
 * traité (`fromBasket`, H199).
 */
export interface PanierState {
  readonly basket: readonly string[];
}

/**
 * Les codes portés par la navigation, s'ils sont bien formés, gardés dans l'ordre du panier et
 * seulement s'ils y sont encore ; sans eux, tout le panier.
 */
export function basketSubset(state: unknown, basket: readonly string[]): readonly string[] {
  const chosen = readBasket(state);
  return chosen ? basket.filter((c) => chosen.includes(c)) : basket;
}

/** Les codes du panier portés par la navigation, s'ils sont bien formés. */
export function readBasket(state: unknown): readonly string[] | undefined {
  if (typeof state !== 'object' || state === null || !('basket' in state)) return undefined;
  const { basket } = state;
  if (!Array.isArray(basket) || !basket.every((c) => typeof c === 'string')) return undefined;
  return basket.length > 0 ? basket : undefined;
}
