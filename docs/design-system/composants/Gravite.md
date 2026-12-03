# Gravite

Deux échelles de gravité, et la ligne d'alerte du tableau de bord (TDB-01).

## Alertes (phase B, validée)

| Gravité  | Classe                 |
| -------- | ---------------------- |
| Critique | `ep-gravite--critique` |
| Haute    | `ep-gravite--haute`    |
| Moyenne  | `ep-gravite--moyenne`  |
| Basse    | `ep-gravite--basse`    |

Une alerte s'affiche en `ep-alerte` : la gravité, le nombre, le libellé, la condition, puis un lien vers la liste déjà filtrée (P1). Les alertes se trient par gravité, la sécurité d'abord.

## Anomalies (Q39, validée le 03/12/2026)

| Gravité  | Classe                 | Effet                                            |
| -------- | ---------------------- | ------------------------------------------------ |
| Critique | `ep-gravite--critique` | Immobilisation ; le rebut est proposé en premier |
| Majeure  | `ep-gravite--majeure`  | Immobilisation, mise en retrait                  |
| Mineure  | `ep-gravite--mineure`  | L'équipement reste utilisable                    |

## À faire, à éviter

- La gravité s'écrit toujours en toutes lettres : la couleur ne suffit pas.
