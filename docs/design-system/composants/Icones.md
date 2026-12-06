# Icones

Le vocabulaire d'icônes d'EasyPI, tiré de Lucide : une icône pour un sens, toujours la même.

## Source

- Lucide, version 1.66.0 (paquet `lucide-static` ou `lucide-react`, à fixer à cette version). Licence ISC ; les icônes héritées de Feather, comme `check` ou `x`, sont sous licence MIT. Joindre les deux mentions de licence aux mentions légales de l'application.
- Les fichiers SVG d'origine sont dans le groupe d'éléments `Icones` du design system.

## Règles

- Grille de 24px, trait de 2 à 2,5 selon la taille, extrémités arrondies, couleur héritée du texte (`currentColor`). La classe `ep-icone` règle tout cela.
- Une icône accompagne toujours un mot, sauf dans un bouton qui porte un `aria-label` (Retour, Scanner, Plus).
- Garder les formes du verdict pour la sécurité : cercle pour oui, triangle pour attendre, octogone pour stop, archive pour retiré. Ne jamais les réutiliser pour autre chose.
- Avant d'ajouter une icône, vérifier qu'aucune du tableau ne porte déjà ce sens, puis l'ajouter ici et dans le groupe `Icones`.

## Tableau

Les types d'événements de l'historique (06/12, H106) reprennent l'icône de leur sens quand le tableau l'a déjà : Création `plus`, Modification `pencil`, Contrôle `clipboard-check`, Anomalie signalée `message-square-warning`, Immobilisation `octagon-x`, Remise en service `check`, Emprunt `hand-helping`, Retour `undo-2`, Rebut proposé et approuvé `archive-x`, Date limite recalculée `calendar-x`. Les autres s'ajoutent en fin de tableau.

| Sens                                       | Icône                    |
| ------------------------------------------ | ------------------------ |
| Prêtable                                   | `circle-check-big`       |
| Utilisable                                 | `circle-check`           |
| Fin de vie proche                          | `hourglass`              |
| À contrôler, À compléter                   | `triangle-alert`         |
| Immobilisé, Fin de vie, Non utilisable     | `octagon-x`              |
| Rebuté                                     | `archive-x`              |
| Oui, Autorisé                              | `check`                  |
| Non                                        | `x`                      |
| Décision d'une personne                    | `user-round`             |
| Calcul automatique                         | `calculator`             |
| Valable jusqu'au                           | `calendar-clock`         |
| Date limite calculée                       | `calendar-x`             |
| Historique                                 | `history`                |
| Afficher ou masquer la consigne du verdict | `info`                   |
| Conservation de la fiche                   | `archive`                |
| Accueil                                    | `house`                  |
| Inventaire                                 | `package`                |
| Scanner                                    | `scan-line`              |
| Opérations                                 | `arrow-right-left`       |
| Plus, autres actions                       | `ellipsis`               |
| Retour                                     | `chevron-left`           |
| Ouvrir le détail                           | `chevron-right`          |
| Prêter                                     | `hand-helping`           |
| Enregistrer le retour                      | `undo-2`                 |
| Contrôler                                  | `clipboard-check`        |
| Signaler une anomalie                      | `message-square-warning` |
| Réserver                                   | `calendar-plus`          |
| Rechercher                                 | `search`                 |
| Trier une liste                            | `arrow-up-down`          |
| Filtrer une liste                          | `sliders-horizontal`     |
| Imprimer une étiquette                     | `printer`                |
| Importer un fichier Excel                  | `file-spreadsheet`       |
| Modifier                                   | `pencil`                 |
| Ajouter                                    | `plus`                   |
| Retirer d'une liste                        | `trash-2`                |
| Nouvel emprunteur                          | `user-plus`              |
| Mise en service                            | `play`                   |
| Mouvement                                  | `move`                   |
| Composant rattaché                         | `link`                   |
| Composant détaché                          | `unlink`                 |
| Composant remplacé                         | `replace`                |
| Longueur modifiée (coupe)                  | `scissors`               |
| Maintenance, départ et retour              | `wrench`                 |
| Déclaré introuvable                        | `search-x`               |
| Retrouvé                                   | `search-check`           |
| Rebut annulé                               | `archive-arrow-up`       |
| Correction (annulation au journal)         | `rotate-ccw`             |
| Étiquette manquante                        | `qr-code`                |
