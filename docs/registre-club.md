# Registre Excel du club

Réponse à Q46 du 03/12 : Guillaume a reçu le registre du matériel du club. Ce document décrit sa forme et propose comment l'importer (INV-06). Les points à trancher sont aussi listés dans [06-regles-metier.md](06-regles-metier.md).

## Ce que le registre change

- **Une ligne n'est pas un équipement.** Le registre compte des quantités par ligne : H8 est abandonnée. Une ligne décrit un lot d'unités identiques, et l'import crée une fiche par unité.
- **Les années, pas les dates.** Fabrication, achat, mise en service et fin d'utilisation sont des années (« A. » pour année). RM-32 s'applique : une année seule compte au plus prudent.
- **Pas de référence de modèle.** Le registre donne la désignation et la marque, mais aucune référence, taille ni longueur.
- **Six sites, pas deux.** Le registre cite six sites et quatre emplacements ; tous les sites servent au prêt (Q48, phase B révision 105).
- **Le code couleur, enfin expliqué.** Il repère le lieu (Q10 du cadrage) ; la couleur se règle sur le lieu (H39, phase C révision 36).

## Correspondance des colonnes

| Colonne du registre    | Dans l'application                                                                                             | Statut                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------- |
| Code club              | Gardé sur la fiche comme « ancien code », trouvable par la recherche ; l'identifiant reste attribué selon D-24 | [PROPOSITION] H34     |
| Numéro de série        | N° de série (RM-11) ; vide : « non fourni »                                                                    | Voir Q49              |
| Quantités achetées     | Aucune fiche ; reprise dans le rapport d'import                                                                | [QUESTION] Q49        |
| Quantités effectives   | Nombre de fiches créées, une par unité                                                                         | [PROPOSITION] H35     |
| Désignation            | Type (glossaire de la phase B) ; avec la marque, définit le modèle                                             | [PROPOSITION] H36     |
| Marque                 | Fabricant                                                                                                      |                       |
| Site d'utilisation     | Site, et emplacement quand il y en a un ; « Sur l'ensemble des sites » : pas de site                           | [VALIDÉ le 03/12] Q48 |
| Matériel au rebus      | Marqué d'un « x » : fiches rebutées                                                                            | [PROPOSITION] H40     |
| A. Fab                 | Date de fabrication, à l'année (RM-32)                                                                         |                       |
| A. achat               | Date d'achat, à l'année                                                                                        |                       |
| A. MES                 | Date de mise en service, à l'année                                                                             |                       |
| A. Fin Utilisation     | Année réelle du retrait : date du rebut, à l'année                                                             | [PROPOSITION] H40     |
| Dernier contrôle       | Année du dernier contrôle, au plus prudent ; statut selon RM-26                                                | [PROPOSITION] H41     |
| Commentaires           | Note gardée sur la fiche                                                                                       | [PROPOSITION] H37     |
| Durée de vie théorique | Règle de durée de vie du modèle, de source fabricant (Q43)                                                     | [PROPOSITION] H38     |

## Propositions

- **H34. Ancien code club.** Les équipements portent sans doute déjà ce code. Le garder sur la fiche, et le rendre trouvable par la recherche, permet de retrouver une fiche tant que l'étiquette QR n'est pas posée. L'identifiant de l'application reste celui de D-24.
- **H35. Une fiche par unité.** L'import crée autant de fiches que la quantité effective, chacune avec son identifiant. Elles partagent les autres valeurs de la ligne. Une ligne de 20 mousquetons donne 20 fiches à étiqueter.
- **H36. Modèles créés par l'import.** Chaque couple désignation et marque devient un modèle, sur ordinateur, au moment de l'import (décision du 03/12 : les modèles se créent sur ordinateur seulement). Le rapport liste les modèles créés.
- **H37. Commentaires.** Le texte est gardé tel quel sur la fiche, et rappelé dans le premier événement de son historique.
- **H38. Durée de vie théorique.** Elle devient la durée de vie de source fabricant du modèle. Si deux lignes du même modèle donnent deux durées différentes, le rapport le signale, et la plus courte s'applique, par prudence.
- **H39. Couleur portée par le lieu.** [VALIDÉ le 03/12, c'est aussi le fonctionnement du club] La phase C rattache un code couleur à chaque équipement (`color_code_id`). Puisque la couleur du club repère le lieu, elle se règle sur le site ou l'emplacement, et chaque équipement la reçoit de son lieu. La palette proposée est sur la planche « Couleurs des lieux » des maquettes.

- **H40. Matériel au rebut.** La colonne vaut « x » ou rien (Q50). Une ligne marquée devient des fiches rebutées, pour garder leur trace au registre ; leur date de rebut est l'année de « A. Fin Utilisation », l'année réelle du retrait (Q51). Le rebut est enregistré par l'auteur de l'import, qui doit être administrateur (RM-06). Une ligne marquée sans année de fin, ou une année de fin sur une ligne non marquée, est signalée dans le rapport.
- **H41. Dernier contrôle à l'année.** Le registre ne donne que l'année (Q52). Au plus prudent (RM-32), le contrôle compte au 1er janvier de cette année. [RISQUE] Avec une périodicité de 12 mois, tout équipement contrôlé l'an dernier sera « À contrôler » dès l'import. Le rapport d'import doit annoncer ce nombre, pour que le club planifie ces contrôles. Ensuite, l'application enregistre la date exacte de chaque contrôle.
- **H42. Site facultatif.** Un équipement sans site sert sur l'ensemble des sites (Q48). Le club choisit dans ses paramètres si le site est obligatoire, et si l'emplacement l'est ; par défaut, aucun des deux ne l'est.

## Questions pour le club

- **Q48. Sites et emplacements.** [RÉPONDUE le 03/12] Six sites et quatre emplacements ; tous les sites servent au prêt ; un équipement « sur l'ensemble des sites » n'a pas de site (H42).

  | Site                 | Emplacements            | Couleur du club   |
  | -------------------- | ----------------------- | ----------------- |
  | Aplemont             | Coffre ; Local matériel | #FFC000 ; aucune  |
  | Louis Blanc          | Placard sortie          | #00FFFF ; #F4CCCC |
  | Descartes            | Malle ouverture         | #FFFF00 ; aucune  |
  | Gonneville-la-Mallet |                         | #8E7CC3           |
  | Saint Jo             |                         | #B6D7A8           |
  | Simone Veil          |                         | #FF66CC           |

- **Q53. Un équipement sans site, compté où ?** [QUESTION] La disponibilité se compte par site (RM-16), et une réservation porte sur un site (RM-27). Un équipement « sur l'ensemble des sites » compte-t-il dans la disponibilité de chaque site, ou à part ?
- **Q49. Quantités et n° de série.** [Posée au club le 03/12, en attente] Que dit l'écart entre quantités achetées et effectives : perte, rebut, prêt ? Sur une ligne de plusieurs unités, le n° de série est-il un numéro de lot ?

Réponses du club du 03/12 : Q48 (sites), Q50 (« x »), Q51 (année réelle), Q52 (année seule) et H39. Q49 attend sa réponse.
