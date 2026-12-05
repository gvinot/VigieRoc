/**
 * Couleur des lieux (H39, validée le 03/12) : la couleur du club repère le lieu, site ou
 * emplacement, et chaque équipement la reçoit de son lieu. Les noms sont ceux des jetons
 * `--lieu-*` du design system (composant Lieu) ; la teinte de chaque nom est sur la planche
 * « Couleurs des lieux » des maquettes.
 */
export const PLACE_COLORS = [
  'ocre',
  'moutarde',
  'mousse',
  'sarcelle',
  'ardoise',
  'lavande',
  'prune',
  'framboise',
  'vieux-rose',
  // H59 corrigée (réponse du club du 05/12) : le site Aplemont, dont le Coffre garde l'ocre.
  'indigo',
] as const;
export type PlaceColor = (typeof PLACE_COLORS)[number];

/**
 * La couleur d'un équipement, prise à son lieu. Un emplacement sans couleur prend celle de son
 * site (composant Lieu). Sans site, l'équipement sert sur l'ensemble des sites (Q48, H42) : il n'a
 * pas de couleur, et l'écran montre un carré vide.
 */
export function placeColor(place: {
  readonly site?: { readonly color?: PlaceColor | undefined } | undefined;
  readonly location?: { readonly color?: PlaceColor | undefined } | undefined;
}): PlaceColor | undefined {
  if (!place.site) return undefined;
  return place.location?.color ?? place.site.color;
}
