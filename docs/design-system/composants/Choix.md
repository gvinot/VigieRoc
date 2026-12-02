# Choix

Une option en carte, avec une phrase qui dit sa conséquence : décision après une anomalie, choix d'un adhérent, composant à remplacer.

## Ce que fournit l'écran

- Un groupe `role="radiogroup"` avec `aria-label`, et pour chaque option un `<label class="ep-choix">` qui contient un vrai `<input type="radio">`.
- La carte cochée prend un contour `bleu-texte`.

## À faire, à éviter

- Toujours une aide : on choisit en connaissant la suite.
- Masquer une option sans objet ou l'expliquer en une ligne sous le groupe, plutôt que de la griser sans raison.
