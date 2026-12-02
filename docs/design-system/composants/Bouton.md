# Bouton

Le déclencheur d'une action : un verbe à l'infinitif, une seule action principale par écran.

## Variantes

| Classe                 | Style de texte | Quand                                                                                      |
| ---------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| `ep-bouton--principal` | `bouton`       | L'action pour laquelle l'écran existe : Prêter, Enregistrer le retour, Valider le contrôle |
| `ep-bouton` seule      | `corps-fort`   | Les autres actions : Signaler une anomalie, Annuler                                        |
| `ep-bouton--danger`    | `corps-fort`   | Une action irréversible : Rebuter l'équipement                                             |
| attribut `disabled`    | inchangé       | Action impossible pour l'instant ; expliquer pourquoi à côté                               |

Ajouter `ep-bouton--pleine` pour occuper toute la largeur, ce qui est la règle sur mobile.

## Ce que fournit l'écran

- Un vrai `<button type="button">` ou `<button type="submit">`, jamais un `div` cliquable.
- Le libellé : un verbe à l'infinitif, sans point.

## À faire, à éviter

- Placer le bouton principal en bas de l'écran mobile, à portée du pouce, au-dessus du secondaire.
- Faire suivre un bouton danger d'une confirmation qui nomme l'équipement (« Rebuter BAU-00042 ? »).
- Ne pas mettre de texte blanc sur `bleu` : il n'est pas assez lisible.
