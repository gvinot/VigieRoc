# BarreNavigation

La barre du bas des écrans mobiles : quatre rubriques et, au centre, le bouton Scanner, l'action la plus fréquente.

## Ce que fournit l'écran

- Un `<nav class="ep-nav" aria-label="Navigation principale">` avec, dans l'ordre : Accueil, Inventaire, Scanner, Opérations, Plus.
- Pour chaque rubrique, un lien `ep-nav__lien` en style `mini` avec son icône ; `aria-current="page"` sur la rubrique ouverte.
- Au centre, un `<button class="ep-nav__scanner" aria-label="Scanner">`.

## À faire, à éviter

- Garder ces cinq entrées fixes, dans cet ordre, sur tous les écrans racines.
- Masquer la barre pendant une saisie (formulaire de prêt, contrôle) pour laisser la place au bouton principal.
- Ne pas changer la couleur du Scanner : c'est la seule autre surface `bleu` de l'écran avec le bouton principal.
