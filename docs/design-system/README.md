# Design system

> Copie du design system validé le 28/11/2026, exportée le 2 décembre 2026. Source : [design system en ligne](https://claude.ai/artifact/CAYL3byCnmCamWNUAFDMXF). Le nom EasyPI qui y figure est l'ancien nom de travail du produit.

- `tokens.json` : les jetons (couleurs des thèmes clair et sombre, typographie, espacements, rayons, ombres).
- `easypi.css` : jetons et composants en une seule feuille, celle que l'application reprendra.
- `composants/` : le mode d'emploi de chaque composant (anatomie, cas, règles, à faire, à éviter).
- `apercus/` : chaque composant rendu en HTML ; ouvrir le fichier dans un navigateur, avec une connexion pour les polices.

Composants : [Avancement](composants/Avancement.md), [BarreNavigation](composants/BarreNavigation.md), [Bouton](composants/Bouton.md), [Champ](composants/Champ.md), [Choix](composants/Choix.md), [Compteur](composants/Compteur.md), [EnTete](composants/EnTete.md), [Feuille](composants/Feuille.md), [FicheRapide](composants/FicheRapide.md), [Gravite](composants/Gravite.md), [Icones](composants/Icones.md), [Interrupteur](composants/Interrupteur.md), [LigneEquipement](composants/LigneEquipement.md), [Lieu](composants/Lieu.md), [ListeInfos](composants/ListeInfos.md), [Logo](composants/Logo.md), [MenuLateral](composants/MenuLateral.md), [Message](composants/Message.md), [Onglets](composants/Onglets.md), [Pastille](composants/Pastille.md), [Puce](composants/Puce.md), [RetourScan](composants/RetourScan.md), [Selecteur](composants/Selecteur.md), [Tableau](composants/Tableau.md), [Themes](composants/Themes.md), [Verdict](composants/Verdict.md), [Voisins](composants/Voisins.md).

> Design system validé le 28/11/2026, thèmes clair et sombre compris. Le cas de verdict Fin de vie proche est validé le 29/11/2026 (voir `Verdict`).

PeakMat (nom de travail : EasyPI) aide un club à répondre en un coup d'œil à une seule question : **puis-je utiliser ou prêter ce matériel maintenant, et qui l'a décidé ?** Tout le système sert cette réponse : le verdict d'abord, des couleurs qui ont un sens, et une interface lisible sur un téléphone, en falaise comme dans un local mal éclairé.

## Principes

1. **Le verdict d'abord.** Chaque fiche d'équipement s'ouvre sur un `Verdict`. Les détails viennent ensuite.
2. **Une couleur, un rôle.** `brun` structure l'écran, `bleu` déclenche une action, les couleurs de statut disent la sécurité. Aucune couleur n'est décorative.
3. **Jamais la couleur seule.** Un statut a toujours sa couleur, la forme de son icône et son mot.
4. **Lisible partout.** Texte à 4,5:1 au minimum, aucune cible tactile sous `cible-min`, mobile d'abord.
5. **On voit qui décide.** Toute décision de sécurité affiche la personne et la date : « Contrôlé le 12/10/2026 par C. Martin ».

## Rédaction

- Écrire en français, en phrases courtes, avec la casse d'une phrase : « Enregistrer le retour », jamais « Enregistrer Le Retour ».
- Nommer les boutons par un verbe à l'infinitif : « Prêter », « Signaler une anomalie », « Rebuter l'équipement ».
- Vouvoyer dans les messages, sans point d'exclamation ni emoji.
- Garder le vocabulaire fixe, sans synonyme :
  - sécurité : Autorisé, À contrôler, Immobilisé, Rebuté ;
  - disponibilité : Disponible, Réservé, Emprunté, En maintenance, Introuvable ;
  - verdicts : Prêtable, Fin de vie proche, Utilisable, À contrôler, À compléter, Immobilisé, Fin de vie, Non utilisable, Rebuté ;
  - réponses du verdict : Utiliser, Prêter, Oui, Non ;
  - décision sans auteur humain : Automatique.
- Écrire les dates en JJ/MM/AAAA et les identifiants dans le style `code` (BAU-00042), sans jamais les couper. Une seule exception, voulue (demande du club du 06/12) : la date de retour d'un équipement emprunté, sur sa ligne de l'inventaire, s'écrit JJ/MM/AA (`LigneEquipement`).

## Couleurs

- Poser les écrans sur `fond`, les cartes et listes sur `surface`, les zones discrètes sur `brun-clair`. Texte en `encre`, texte secondaire en `encre-douce`.
- Réserver `brun` à la barre d'en-tête (`EnTete`) et aux grands aplats de marque, avec du texte `on-brun`. Jamais pour un statut ni pour un bouton.
- Réserver `bleu` au bouton principal et au bouton Scanner : une seule action principale par écran. Texte `on-bleu` (l'encre), jamais du blanc. Survol et pression : `bleu-presse`. Liens et texte bleu : `bleu-texte`.
- Séparer avec `trait`, border les contrôles avec `trait-fort`.
- Ne pas utiliser les oranges de la palette FFCAM : ils se confondraient avec `controle` et `immobilise`.

## Thèmes clair et sombre

- Deux thèmes : **Clair**, par défaut, et **Sombre**. L'application suit le réglage du téléphone (`prefers-color-scheme`) et pose `data-theme="sombre"` sur `<html>` ; les contrôles natifs suivent grâce à `color-scheme`.
- Le sombre n'est pas une inversion. Restent identiques : `brun`, `bleu` et le texte sombre `on-bleu` posé dessus, les aplats de statut `verdict-ok`, `controle` et `immobilise`. Changent : les fonds (`fond`, `surface`, `brun-clair`, `trait`), les textes (`encre`, `encre-douce`, `bleu-texte`, `immobilise-texte`, `rebute-texte`) et les fonds de pastille (`autorise-fond`, `bleu-clair`).
- Le verdict d'arrêt garde son bandeau presque noir, plus foncé que la carte, et prend en sombre un contour rouge (`verdict-stop-contour`) : sans lui, il perdrait son poids sur un écran déjà sombre.
- Les écarts de clarté entre verdicts tiennent dans les deux thèmes : Prêtable et arrêt à 3,2:1 en clair et 3,7:1 en sombre.
- Ne jamais écrire une couleur en dur : un écran qui n'utilise que les tokens fonctionne dans les deux thèmes. Vérifier chaque nouvel écran dans les deux, le composant `Themes` sert de référence.

## Statuts de sécurité

| Statut      | Pastille                                | Verdicts possibles                                                                                                                                                                                                                   | Icône Lucide     |
| ----------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| Autorisé    | `autorise-fond`, texte `autorise-texte` | Prêtable (`verdict-ok`), Fin de vie proche (`verdict-ok`, liseré et disque `controle`), Utilisable (`brun-clair`), À contrôler si l'échéance est dépassée et À compléter (`controle`), Fin de vie et Non utilisable (`verdict-stop`) | `check`          |
| À contrôler | `controle`, texte `controle-texte`      | À contrôler (`controle`)                                                                                                                                                                                                             | `triangle-alert` |
| Immobilisé  | `immobilise`, texte `on-brun`           | Immobilisé (`verdict-stop`, liseré et disque `immobilise`)                                                                                                                                                                           | `octagon-x`      |
| Rebuté      | contour `rebute`, texte `rebute-texte`  | Rebuté (contour `rebute`)                                                                                                                                                                                                            | `archive-x`      |

- Le statut est enregistré ; le verdict est calculé à partir du statut, des dates et de la disponibilité. Le composant `Verdict` détaille les neuf cas.
- Une gravité, une forme : cercle pour oui, disque jaune pour oui mais bientôt, triangle pour attendre, octogone pour stop, archive pour retiré.

- Afficher la disponibilité et l'état physique en pastille neutre (`brun-clair`, texte `encre`), et Réservé en pastille d'information (`bleu-clair`, texte `bleu-texte`).
- `verdict-ok` et `verdict-stop` diffèrent en clarté (3,2:1 en clair, 3,7:1 en sombre) : on les distingue même sans percevoir le vert et le rouge.
- Réserver le rouge `immobilise` au statut Immobilisé. Les actions destructives utilisent `immobilise-texte`.

## Typographie

- Composer tout le texte en Barlow, une police proche du DIN de la charte FFCAM. Barlow Semi Condensed sert au seul style `verdict`, IBM Plex Mono au seul style `code`.
- Styles : `titre-ecran` pour le titre de page, `titre-carte` pour le nom d'un équipement, `titre-section`, `corps`, `corps-fort`, `bouton`, `legende` pour les libellés, `etiquette` pour les pastilles et les valeurs, `surtitre` en capitales espacées, `mini` pour la barre de navigation, `verdict` toujours en capitales, `code` pour les identifiants.
- Les trois familles sont hébergées par Google Fonts sous licence libre OFL ; `components/bundle.css` les charge.

## Composants des écrans

Nés des maquettes du noyau (décembre 2026), ils suivent les mêmes couleurs et les deux thèmes :

- **Saisie** : `Champ`, `Selecteur`, `Puce`, `Interrupteur`, `Compteur`, `Choix`.
- **Contenu** : `LigneEquipement`, `Message`, `Avancement`.
- **Actions** : `RetourScan` pour la réponse d'un scan en rafale, `Feuille` pour un panneau qui monte du bas.
- **Navigation** : `Voisins`, la barre précédente et suivante de la fiche rapide.
- **Lieux** : `Lieu` (repère de couleur d'un site ou d'un emplacement, H39, palette du 03/12).
- **Ordinateur** : `MenuLateral`, `Onglets`, `Tableau`, `Gravite` (alertes du tableau de bord ; gravité des anomalies, Q39 validée le 03/12).

## Espacements, arrondis, tailles

- Suivre la grille de 4px, de `espace-1` à `espace-12`. Marges d'un écran mobile : `espace-5`. Écart entre blocs et padding des cartes : `espace-4`. Écart entre sections : `espace-6`.
- Arrondir les blocs avec `rayon-md` (boutons, cartes, verdict, champs), et seulement les pastilles et le bouton Scanner avec `rayon-pilule`.
- Hauteurs : `hauteur-bouton` pour le bouton principal, `hauteur-bouton-secondaire` pour les autres, `taille-scanner` pour le bouton Scanner, `hauteur-nav` pour la barre du bas.
- Ombres : `ombre-scanner` sous le bouton Scanner, `ombre-carte` pour une feuille qui flotte. Les cartes ordinaires n'ont qu'un `trait`.

## Iconographie

- Jeu retenu : **Lucide**, version 1.66.0, licence ISC (MIT pour les icônes héritées de Feather). Joindre les deux mentions de licence aux mentions légales de l'application.
- Icônes au trait, sur 24px, épaisseur 2 à 2,5, extrémités arrondies, couleur héritée du texte (`currentColor`) : la classe `ep-icone` règle tout cela.
- Une icône pour un sens, toujours la même : le composant `Icones` donne le tableau, le groupe d'éléments `Icones` les fichiers SVG.
- Pas d'emoji ni d'illustration dans l'application.

## Marque

- L'application s'appelle **PeakMat** (décision du club du 06/12, Q32). Son logo : un symbole au trait en couleur héritée, en `on-brun` 24 px dans l'en-tête des écrans racines, blanc sur `brun` pour les icônes de l'application ; le nom écrit en grand, « PEAKMAT », en Barlow Semi Condensed 700, espacement 0,06 em. Mode d'emploi : `Logo`. Le dépôt et les identifiants du code gardent leur nom.
- La palette s'inspire de la charte FFCAM, mais ni le logo ni le nom de la fédération n'apparaissent dans l'application.

## Accessibilité

- Focus clavier : un anneau plein de 2px en `focus`, décalé de 2px. Sur `brun`, l'anneau passe en `on-brun`.
- Chaque note de couleur indique les fonds sur lesquels le texte reste lisible, avec son contraste dans chaque thème.
- Une action irréversible (rebut, suppression) passe par un `Bouton` danger, puis par une confirmation qui nomme l'équipement.
