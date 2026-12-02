# Champ

Un libellé, une boîte de saisie et, si besoin, une icône ou une aide.

## Ce que fournit l'écran

- Un `<label>` relié au champ par `for` : jamais de champ sans libellé visible.
- `ep-champ__boite--zone` pour un texte sur plusieurs lignes (`textarea`).
- `ep-champ--erreur` et une aide `ep-champ__aide` reliée par `aria-describedby` : l'erreur dit quoi faire, pas seulement ce qui ne va pas.

## À faire, à éviter

- Indiquer « (obligatoire) » ou « (facultative) » dans le libellé quand ce n'est pas évident.
- Dates en JJ/MM/AAAA. Ne pas utiliser le texte indicatif (`placeholder`) comme libellé.
