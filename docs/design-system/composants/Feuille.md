# Feuille

Un panneau qui monte du bas de l'écran sur un voile : filtres, options du glissement, signalement d'un problème.

## Ce que fournit l'écran

- `ep-voile` (positionné sur l'écran) qui contient `ep-feuille` avec `role="dialog"`, `aria-modal="true"` et `aria-label`.
- La poignée `ep-feuille__poignee`, un titre, le contenu, puis un bouton qui ferme ou valide.
- Le focus va dans la feuille à l'ouverture et revient au bouton d'origine à la fermeture ; Échap la ferme.

## À faire, à éviter

- Une seule feuille à la fois. Au-delà des deux tiers de l'écran, préférer un écran à part.
