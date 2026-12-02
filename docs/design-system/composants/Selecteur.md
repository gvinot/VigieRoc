# Selecteur

Un choix unique parmi deux ou trois options courtes, toujours visibles : mode de scan, type d'emprunt, point d'une grille de contrôle, gravité.

## Ce que fournit l'écran

- Un conteneur `role="group"` avec `aria-label`, et des `<button aria-pressed>` : un seul à `true`.
- `ep-selecteur--compact` quand les libellés sont longs, par exemple dans une grille de contrôle.

## À faire, à éviter

- Au-delà de trois options, utiliser des `Puce` ou des `Choix`.
- Laisser un point de grille sans réponse tant que la personne n'a pas choisi : pas de valeur par défaut sur un point de sécurité.
