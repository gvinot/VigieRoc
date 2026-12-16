/**
 * La recherche de l'Inventaire (INV-01). Q104 [VALIDÉ le 16/12, décision de Guillaume] : elle
 * ignore les accents et la casse, pour le nom interne comme pour le reste (« securite » trouve
 * « Sécurité »). Le texte cherché est contenu dans l'un des champs, comme avant.
 */

/**
 * La forme comparée d'un texte : sans accents (décomposition canonique, signes diacritiques
 * retirés), en minuscules, espaces de bord retirés. [HYPOTHÈSE H229] Les ligatures du français
 * s'écrivent en deux lettres (« œ » trouve « oe », « æ » trouve « ae »), comme on les tape sur un
 * téléphone.
 */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .trim();
}

/** Le texte cherché est-il dans l'un des champs ? Une recherche vide trouve tout. */
export function matchesSearch(fields: readonly (string | undefined)[], query: string): boolean {
  const key = searchKey(query);
  if (key === '') return true;
  return fields.some((f) => f !== undefined && searchKey(f).includes(key));
}
