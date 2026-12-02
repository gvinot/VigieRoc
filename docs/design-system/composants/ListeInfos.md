# ListeInfos

Une carte de lignes libellé et valeur, pour les faits d'une fiche : contrôles, emplacement, dates.

## Ce que fournit l'écran

- Un `<dl class="ep-liste">`, une `ep-liste__ligne` par fait.
- Le libellé dans `<dt class="ep-liste__libelle legende">`, la valeur dans `<dd class="ep-liste__valeur etiquette">`.

## À faire, à éviter

- Écrire la personne à côté de toute décision de sécurité : « 12/10/2026 · C. Martin ».
- Quatre à six lignes au plus sur mobile ; au-delà, regrouper par `titre-section`.
- Ne pas y mettre de statut de sécurité : il va dans le `Verdict` ou une `Pastille`.
