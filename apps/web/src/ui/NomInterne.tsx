/**
 * Le nom interne d'un équipement, quand il existe, en légende sous le modèle. Q97 [VALIDÉ le
 * 16/12] : dans les lignes de l'Inventaire ; Q104 [VALIDÉ le 16/12, décision de Guillaume] : aussi
 * dans les lignes du sac, de la file des contrôles et des écrans d'opération (remise, prêt,
 * retour). Le nom vient de l'API.
 * Réponse du club du 18/12 (suite de Q104) [VALIDÉ le 18/12] : aussi sous le modèle de l'écran d'une
 * anomalie, de l'en-tête du contrôle et de l'historique de la fiche, en paragraphe (`bloc`).
 */
export function NomInterne({
  name,
  bloc = false,
}: {
  name?: string | undefined;
  /** Sous un titre : un paragraphe à lui, plutôt qu'une ligne dans une rangée. */
  bloc?: boolean;
}) {
  if (!name) return null;
  return bloc ? (
    <p className="legende sans-marge">{name}</p>
  ) : (
    <span className="legende">{name}</span>
  );
}

/**
 * Q104 : dans la réponse d'un scan (prêt, remise), le modèle puis le nom interne, sur la même
 * ligne : « Petzl Grigri · Grigri du mur ». [HYPOTHÈSE H230] La réponse d'un scan n'a qu'une ligne
 * de texte sous son titre.
 */
export function modelText(modelName: string, internalName?: string): string {
  return internalName ? `${modelName} · ${internalName}` : modelName;
}
