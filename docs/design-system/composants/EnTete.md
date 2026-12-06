# EnTete

La barre brune en haut de chaque écran mobile : un retour ou le logo, le titre de l'écran ou le code de l'équipement, et au plus une action.

## Ce que fournit l'écran

- Un `<header class="ep-entete">`.
- À gauche, sur tout écran qui n'est pas une racine de la barre du bas, un bouton `ep-entete__bouton` « Retour » (icône `chevron-left`, `aria-label` « Retour »). Il revient à l'écran précédent ; sur un écran ouvert directement (lien, QR, rechargement), il mène à l'écran parent (une fiche mène à l'Inventaire, une étape de saisie à l'étape d'avant).
- Sur les écrans racines (Accueil, Inventaire, Opérations, Plus), la même place à gauche reçoit le symbole de PeakMat (décision du club du 06/12) : `ep-logo`, en `on-brun`, 24 px, `aria-label` « PeakMat ». Voir `Logo`.
- Au centre, `ep-entete__titre` : le code de l'équipement en style `code`, ou le titre de l'écran en style `titre-section`.
- À droite, si besoin, un seul bouton `ep-entete__bouton` qui ouvre les actions secondaires.

## À faire, à éviter

- Garder l'en-tête court : le nom de l'équipement et le verdict vont dans le contenu, pas dans la barre.
- Ne jamais placer d'action principale dans l'en-tête : elle va dans un `Bouton` principal en bas de l'écran.
- Quitter une saisie en cours par Retour demande la même confirmation que le geste retour du téléphone.
- Sur `brun`, l'anneau de focus passe en `on-brun`.
