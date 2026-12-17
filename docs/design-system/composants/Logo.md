# Logo

Le logo de PeakMat : le monogramme « PM » au mousqueton, retenu par le club le 18/12 (il remplace la ligne de crêtes du 06/12). Le P est un mousqueton en D dans lequel passe un œil de corde torsadée, fermé par une épissure, qui descend en hampe jusqu'à sa surliure ; le M est fait de deux sommets en chevron, le second devant le premier.

## Le symbole

Un SVG de 64 × 64, en formes pleines, à deux tons : `docs/design-system/assets/peakmat-symbole.svg` (source, à ne pas redessiner).

- `--marque-accent` : le mousqueton, la corde et le premier sommet ; sans valeur, la couleur du texte.
- `currentColor` : le second sommet.
- `--marque-fond` : la couleur du fond sous le symbole. Elle détoure le second sommet et sépare la corde de la barre du mousqueton là où elle passe devant ; elle doit toujours valoir le fond réel.

| Sur                                 | Couleur du texte | `--marque-accent` | `--marque-fond` |
| ----------------------------------- | ---------------- | ----------------- | --------------- |
| Brun (en-tête, icône)               | blanc            | sable #CFC3BF     | brun #584D4B    |
| Fond clair                          | encre #2A2423    | taupe #8A7C79     | blanc           |
| Une couleur (étiquette, impression) | encre            | sans valeur       | blanc           |

Le symbole contient deux `clipPath` : dans l'application, leurs identifiants sont rendus uniques par instance (`useId`), sinon deux symboles sur la même page se mélangent.

Dans l'application : `Symbole` et `Logo` (`apps/web/src/ui/Logo.tsx`).

## Où il va

- **En-tête des écrans racines** (`EnTete` : Accueil, Inventaire, Opérations, Plus) : le symbole sur le brun, 36 px (demande du club : plus grand), dans un `<span class="ep-logo">` de 44 px. Il est nommé : `role="img"`, `aria-label` « PeakMat ».
- **Icônes de l'application** (onglet, manifeste, écran d'accueil du téléphone) : le symbole sur `brun` #584D4B, version brun. L'icône « any » le pose sur 75 % du carré ; l'icône masquable (« maskable ») le garde dans le cercle central de 80 % ; l'icône d'onglet a des coins arrondis. Sources SVG et PNG dans `apps/web/public/icones/`, PNG rendus par `apps/web/scripts/icones.mjs`. En 16 px, il ne reste que la silhouette : c'est attendu.
- **Le nom écrit en grand** (À propos) : la marque `ep-marque`, « PEAKMAT » en Barlow Semi Condensed 700, espacement 0,06 em. Le texte reste « PeakMat » ; les capitales viennent du style, pour que les lecteurs d'écran le lisent comme un mot. Le symbole peut la précéder, version fond clair.

## À faire, à éviter

- Toujours l'une des trois versions du tableau ; jamais une couleur de statut, ni le bleu des actions.
- Ne pas déformer le symbole, ni changer ses proportions ou ses épaisseurs.
- Ailleurs que dans la marque, le nom s'écrit « PeakMat », en texte courant.
- Ni le logo ni le nom de la fédération n'apparaissent dans l'application (Marque).
- Sable et taupe sont des couleurs de marque, pas des jetons d'interface : elles ne servent qu'au symbole.
