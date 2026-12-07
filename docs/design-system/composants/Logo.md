# Logo

Le logo de PeakMat (décision du club du 06/12, Q32) : un symbole, une ligne de crêtes au-dessus d'une barre de rangement, et le nom écrit en grand. Le symbole hérite de la couleur du texte qui l'entoure.

## Le symbole

Un SVG de 64 × 64, au trait, en `currentColor` :

```html
<svg
  viewBox="0 0 64 64"
  fill="none"
  stroke="currentColor"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path stroke-width="5" d="M6 38 L20 16 L30 30 L40 12 L58 38" />
  <path stroke-width="4" d="M8 52 H56" />
  <circle cx="14" cy="52" r="3.5" fill="currentColor" stroke="none" />
  <circle cx="30" cy="52" r="3.5" fill="currentColor" stroke="none" />
  <circle cx="50" cy="52" r="6" fill="currentColor" stroke="none" />
</svg>
```

Dans l'application : `Symbole` et `Logo` (`apps/web/src/ui/Logo.tsx`).

## Où il va

- **En-tête des écrans racines** (`EnTete` : Accueil, Inventaire, Opérations, Plus) : le symbole en `on-brun`, 24 px, à la place du Retour, dans un `<span class="ep-logo">` de 44 px. Il est nommé : `role="img"`, `aria-label` « PeakMat ».
- **Icônes de l'application** (onglet, manifeste, écran d'accueil du téléphone) : le symbole blanc sur `brun` #584D4B. L'icône « any » le pose sur 75 % du carré ; l'icône masquable (« maskable ») le garde dans le cercle central de 80 %, que tout masque de lanceur préserve ; l'icône d'onglet a des coins arrondis. Sources SVG et PNG dans `apps/web/public/icones/`, PNG rendus par `apps/web/scripts/icones.mjs`.
- **Le nom écrit en grand** (À propos) : la marque `ep-marque`, « PEAKMAT » en Barlow Semi Condensed 700, espacement 0,06 em. Le texte reste « PeakMat » ; les capitales viennent du style, pour que les lecteurs d'écran le lisent comme un mot. Le symbole peut la précéder, en `encre`.

## À faire, à éviter

- Laisser le symbole hériter de la couleur : `on-brun` sur la barre brune, `encre` sur le fond. Jamais une couleur de statut.
- Ne pas déformer le symbole ni changer ses épaisseurs ; au-dessous de 16 px, il ne se lit plus.
- Ailleurs que dans la marque, le nom s'écrit « PeakMat », en texte courant.
- Ni le logo ni le nom de la fédération n'apparaissent dans l'application (Marque).
