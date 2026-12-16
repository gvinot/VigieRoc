/**
 * Le nom interne d'un équipement, quand il existe, en légende sous le modèle. Q97 [VALIDÉ le
 * 16/12] : dans les lignes de l'Inventaire ; Q104 [VALIDÉ le 16/12, décision de Guillaume] : aussi
 * dans les lignes du sac, de la file des contrôles et des écrans d'opération (remise, prêt,
 * retour). Le nom vient de l'API.
 */
export function NomInterne({ name }: { name?: string | undefined }) {
  return name ? <span className="legende">{name}</span> : null;
}

/**
 * Q104 : dans la réponse d'un scan (prêt, remise), le modèle puis le nom interne, sur la même
 * ligne : « Petzl Grigri · Grigri du mur ». [HYPOTHÈSE H230] La réponse d'un scan n'a qu'une ligne
 * de texte sous son titre.
 */
export function modelText(modelName: string, internalName?: string): string {
  return internalName ? `${modelName} · ${internalName}` : modelName;
}
