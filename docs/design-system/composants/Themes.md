# Themes

La planche de comparaison des deux thèmes : la fiche rapide en clair et en sombre, côte à côte, puis les huit verdicts en sombre.

## À quoi elle sert

- Vérifier d'un coup d'œil qu'un changement de couleur tient dans les deux thèmes.
- Servir de référence quand un nouvel écran est maquetté : il doit rester lisible dans les deux.

## Comment ça marche

- Un thème s'applique à tout un sous-arbre : `data-theme="clair"` ou `data-theme="sombre"` sur un élément suffit, les tokens y sont redéfinis.
- Dans l'application, l'attribut se pose sur `<html>`, selon le réglage du téléphone.

## À faire, à éviter

- Ne jamais créer une couleur réservée à un seul thème dans un composant : ajouter un token avec ses deux valeurs, comme `verdict-stop-contour`.
- Ne pas affaiblir un contraste en sombre sous prétexte que l'écran est sombre : les seuils sont les mêmes, 4,5:1 pour le texte et 3:1 pour les contrôles et les icônes.
