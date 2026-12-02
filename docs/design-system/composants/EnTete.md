# EnTete

La barre brune en haut de chaque écran mobile : un retour, le titre de l'écran ou le code de l'équipement, et au plus une action.

## Ce que fournit l'écran

- Un `<header class="ep-entete">`.
- À gauche, un bouton `ep-entete__bouton` « Retour » avec `aria-label`, sauf sur les écrans racines (Accueil, Inventaire).
- Au centre, `ep-entete__titre` : le code de l'équipement en style `code`, ou le titre de l'écran en style `titre-section`.
- À droite, si besoin, un seul bouton `ep-entete__bouton` qui ouvre les actions secondaires.

## À faire, à éviter

- Garder l'en-tête court : le nom de l'équipement et le verdict vont dans le contenu, pas dans la barre.
- Ne jamais placer d'action principale dans l'en-tête : elle va dans un `Bouton` principal en bas de l'écran.
- Sur `brun`, l'anneau de focus passe en `on-brun`.
