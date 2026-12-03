# Registre Excel du club

Réponse à Q46 du 03/12 : Guillaume a reçu le registre du matériel du club. Ce document décrit sa forme et propose comment l'importer (INV-06). Les points à trancher sont aussi listés dans [06-regles-metier.md](06-regles-metier.md).

## Ce que le registre change

- **Une ligne n'est pas un équipement.** Le registre compte des quantités par ligne : H8 est abandonnée. Une ligne décrit un lot d'unités identiques, et l'import crée une fiche par unité.
- **Les années, pas les dates.** Fabrication, achat, mise en service et fin d'utilisation sont des années (« A. » pour année). RM-32 s'applique : une année seule compte au plus prudent.
- **Pas de référence de modèle.** Le registre donne la désignation et la marque, mais aucune référence, taille ni longueur.
- **Plus de deux sites.** Le registre cite neuf lieux d'utilisation, et non les deux sites de la phase B (Louis Blanc, Aplemont).
- **Le code couleur, enfin expliqué.** Il repère le lieu (Q10 du cadrage).

## Correspondance des colonnes

| Colonne du registre    | Dans l'application                                                                                             | Statut            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------- |
| Code club              | Gardé sur la fiche comme « ancien code », trouvable par la recherche ; l'identifiant reste attribué selon D-24 | [PROPOSITION] H34 |
| Numéro de série        | N° de série (RM-11) ; vide : « non fourni »                                                                    | Voir Q49          |
| Quantités achetées     | Aucune fiche ; reprise dans le rapport d'import                                                                | [QUESTION] Q49    |
| Quantités effectives   | Nombre de fiches créées, une par unité                                                                         | [PROPOSITION] H35 |
| Désignation            | Type (glossaire de la phase B) ; avec la marque, définit le modèle                                             | [PROPOSITION] H36 |
| Marque                 | Fabricant                                                                                                      |                   |
| Site d'utilisation     | Site, et emplacement quand il y en a un                                                                        | [QUESTION] Q48    |
| Matériel au rebus      | À préciser                                                                                                     | [QUESTION] Q50    |
| A. Fab                 | Date de fabrication, à l'année (RM-32)                                                                         |                   |
| A. achat               | Date d'achat, à l'année                                                                                        |                   |
| A. MES                 | Date de mise en service, à l'année                                                                             |                   |
| A. Fin Utilisation     | À préciser                                                                                                     | [QUESTION] Q51    |
| Dernier contrôle       | Date du dernier contrôle ; statut selon RM-26                                                                  | [QUESTION] Q52    |
| Commentaires           | Note gardée sur la fiche                                                                                       | [PROPOSITION] H37 |
| Durée de vie théorique | Règle de durée de vie du modèle, de source fabricant (Q43)                                                     | [PROPOSITION] H38 |

## Propositions

- **H34. Ancien code club.** Les équipements portent sans doute déjà ce code. Le garder sur la fiche, et le rendre trouvable par la recherche, permet de retrouver une fiche tant que l'étiquette QR n'est pas posée. L'identifiant de l'application reste celui de D-24.
- **H35. Une fiche par unité.** L'import crée autant de fiches que la quantité effective, chacune avec son identifiant. Elles partagent les autres valeurs de la ligne. Une ligne de 20 mousquetons donne 20 fiches à étiqueter.
- **H36. Modèles créés par l'import.** Chaque couple désignation et marque devient un modèle, sur ordinateur, au moment de l'import (décision du 03/12 : les modèles se créent sur ordinateur seulement). Le rapport liste les modèles créés.
- **H37. Commentaires.** Le texte est gardé tel quel sur la fiche, et rappelé dans le premier événement de son historique.
- **H38. Durée de vie théorique.** Elle devient la durée de vie de source fabricant du modèle. Si deux lignes du même modèle donnent deux durées différentes, le rapport le signale, et la plus courte s'applique, par prudence.
- **H39. Couleur portée par le lieu.** La phase C rattache un code couleur à chaque équipement (`color_code_id`). Puisque la couleur du club repère le lieu, elle se règle sur le site ou l'emplacement, et chaque équipement la reçoit de son lieu. La palette proposée est sur la planche « Couleurs des lieux » des maquettes.

## Questions pour le club

- **Q48. Sites et emplacements.** Le registre cite neuf lieux. Je propose de les lire comme six sites et quatre emplacements :

  | Site                 | Emplacements            | Couleur du club   |
  | -------------------- | ----------------------- | ----------------- |
  | Aplemont             | Coffre ; Local matériel | #FFC000 ; aucune  |
  | Louis Blanc          | Placard sortie          | #00FFFF ; #F4CCCC |
  | Descartes            | Malle ouverture         | #FFFF00 ; aucune  |
  | Gonneville-la-Mallet |                         | #8E7CC3           |
  | Saint Jo             |                         | #B6D7A8           |
  | Simone Veil          |                         | #FF66CC           |

  Est-ce juste ? Les quatre nouveaux sites ont-ils un créneau d'accès et un emprunt, comme Louis Blanc et Aplemont, ou servent-ils seulement au stockage ? Pour « Sur l'ensemble des sites », faut-il une valeur à part, sans site fixe ?

- **Q49. Quantités et n° de série.** Que dit l'écart entre quantités achetées et effectives : perte, rebut, prêt ? Sur une ligne de plusieurs unités, le n° de série est-il un numéro de lot ?
- **Q50. Matériel au rebus.** Cette colonne contient-elle « oui » ou une quantité ? Faut-il importer ces lignes comme des fiches rebutées, pour garder leur trace, ou les laisser de côté ?
- **Q51. A. Fin Utilisation.** Est-ce l'année où le matériel doit être retiré (la date limite prévue), ou celle où il l'a été ?
- **Q52. Dernier contrôle.** Une date complète ou une année ? Avec une année seule, l'échéance du contrôle suivant compte au plus prudent (RM-32).
