# MenuLateral

Le menu des espaces sur ordinateur, en `brun` : Tableau de bord, Inventaire, Opérations ; puis la personne connectée et ses paramètres.

## Ce que fournit l'écran

- `<nav class="ep-menu" aria-label="Espaces">`, le lien de l'espace ouvert avec `aria-current="page"`.
- La page place le menu et le contenu dans une rangée qui passe à la ligne : sur un écran étroit, le menu remonte au-dessus du contenu.

## À faire, à éviter

- Un espace sans permission n'apparaît pas (Finance, hors prototype).
- Sur téléphone, c'est la `BarreNavigation` qui sert.
