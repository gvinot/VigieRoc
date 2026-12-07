# Voisins

La barre sous l'en-tête de la fiche rapide (OPS-02) : l'unité précédente, le mode d'accès, l'unité suivante. Elle double le glissement pour ceux qui ne peuvent pas faire le geste.

## Ce que fournit l'écran

- Deux boutons `ep-voisins__lien` avec l'identifiant voisin et un `aria-label` complet, qui commence par le texte affiché (WCAG 2.5.3) : « BAU-00143, unité suivante » ; `disabled` et « Dernier » ou « Premier » en bout de série : « Dernier, dernière unité de la série ».
- Au centre, « Scannée » pour une fiche ouverte par scan, ou la pastille d'information « Non scannée » pour une fiche ouverte par glissement.
- Le centre est centré dans l'écran, quelle que soit la longueur des codes de part et d'autre (modifié le 07/12/2026) : trois colonnes, les deux côtés de même largeur.
- Fiche ouverte depuis l'inventaire filtré : la position et le filtre actif, par exemple « 3 sur 12 · Filtre : Louis Blanc ».

## Règles (validées le 29/11/2026, modifiées le 04/12/2026)

- Glisser vers la gauche ouvre l'unité suivante, vers la droite la précédente.
- Fiche ouverte par un scan : même code de type, même emplacement si l'équipement en a un, sinon même site, sans les rebutés, sauf options « Inclure les autres emplacements », « Inclure les autres sites » et « Tout voir ».
- Fiche ouverte depuis l'inventaire filtré : la liste filtrée, dans son ordre, tous types confondus.
