# Pastille

Une étiquette arrondie qui donne un statut, une disponibilité ou un état en un ou deux mots.

## Quand l'utiliser

- Sous le `Verdict` d'une fiche, pour détailler les trois dimensions : « Sécurité : autorisé », « Disponible », « Bon état ».
- Dans les listes et tableaux d'équipements, à la place du verdict.

## Variantes

| Classe                    | Pour                                     |
| ------------------------- | ---------------------------------------- |
| `ep-pastille--autorise`   | Statut Autorisé                          |
| `ep-pastille--controle`   | Statut À contrôler                       |
| `ep-pastille--immobilise` | Statut Immobilisé                        |
| `ep-pastille--rebute`     | Statut Rebuté                            |
| `ep-pastille` seule       | Disponibilité et état physique (neutre)  |
| `ep-pastille--info`       | Réservé, ou une information sans gravité |

## Ce que fournit l'écran

- Le mot exact du vocabulaire fixe, en style `etiquette`.
- Pour les quatre statuts de sécurité, l'icône Lucide (`ep-icone`) avant le mot, de la même forme que le verdict : `check` pour Autorisé, `triangle-alert` pour À contrôler, `octagon-x` pour Immobilisé, `archive-x` pour Rebuté. Les pastilles neutres n'ont pas d'icône.

## À faire, à éviter

- Un statut de sécurité garde toujours son icône et son mot, même dans un tableau serré.
- Ne pas créer de nouvelle couleur de pastille : une nouvelle information prend la variante neutre.
- Ne jamais rendre une pastille cliquable : pour une action, utiliser un `Bouton`.
