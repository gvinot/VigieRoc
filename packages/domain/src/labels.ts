/**
 * Le suivi des étiquettes QR (demande de Guillaume du 06/12, [VALIDÉ le 06/12]).
 *
 * Trois états par équipement : sans étiquette, imprimée, confirmée. L'impression d'une planche
 * (INV-07) passe les équipements imprimés à « imprimée » ; le premier scan de leur code par la
 * caméra les passe à « confirmée » : l'étiquette est collée et se lit. Un code saisi à la main
 * (« Saisir le code ») ne confirme rien : il ne prouve pas que l'étiquette se lit. « Étiquette
 * manquante », depuis la fiche, remet l'équipement sans étiquette, à étiqueter. Ce n'est pas une
 * anomalie : le verdict n'en dépend pas.
 *
 * L'état se lit dans l'identifiant physique actif de nature QR (phase C, `physical_identifiers`) :
 * aucun, sans étiquette ; imprimé, imprimée ; lu par la caméra, confirmée ([HYPOTHÈSE H102]).
 */

export const LABEL_STATES = ['unlabeled', 'printed', 'confirmed'] as const;
export type LabelState = (typeof LABEL_STATES)[number];

/** Ce qui fait changer l'état d'une étiquette. */
export const LABEL_ACTIONS = ['print', 'camera_scan', 'typed_code', 'declare_missing'] as const;
export type LabelAction = (typeof LABEL_ACTIONS)[number];

export type LabelTransition =
  { readonly state: LabelState } | { readonly refusal: 'label.already_unlabeled' };

/**
 * L'état après une action ([HYPOTHÈSE H103]) :
 * - l'impression donne toujours « imprimée », même pour une étiquette confirmée : la nouvelle
 *   étiquette n'est pas encore collée ni lue ;
 * - un scan par la caméra donne « confirmée », quel que soit l'état : il prouve qu'une étiquette de
 *   ce code se lit ;
 * - un code saisi à la main ne change rien ;
 * - « Étiquette manquante » remet « sans étiquette », et se refuse sur un équipement qui n'en a déjà
 *   pas.
 */
export function labelTransition(state: LabelState, action: LabelAction): LabelTransition {
  switch (action) {
    case 'print':
      return { state: 'printed' };
    case 'camera_scan':
      return { state: 'confirmed' };
    case 'typed_code':
      return { state };
    case 'declare_missing':
      return state === 'unlabeled'
        ? { refusal: 'label.already_unlabeled' }
        : { state: 'unlabeled' };
  }
}

/** L'identifiant physique actif de nature QR, tel que la phase C le garde, colonnes à ajouter comprises. */
export interface ActiveQrIdentifier {
  /** Phase C, à ajouter : `printed_at`. Absente pour une étiquette lue sans avoir été imprimée ici. */
  readonly printedAt?: string;
  /** Phase C, à ajouter : `confirmed_at`, le premier scan par la caméra. */
  readonly confirmedAt?: string;
}

/** L'état de l'étiquette d'un équipement, lu dans son identifiant QR actif, s'il en a un. */
export function labelStateOf(active: ActiveQrIdentifier | undefined): LabelState {
  if (!active) return 'unlabeled';
  if (active.confirmedAt !== undefined) return 'confirmed';
  return active.printedAt !== undefined ? 'printed' : 'unlabeled';
}
