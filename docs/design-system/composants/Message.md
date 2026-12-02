# Message

Un encadré qui explique une situation dans un écran : un blocage, un avertissement, une information.

## Variantes

| Classe                | Pour                                            | Icône                           |
| --------------------- | ----------------------------------------------- | ------------------------------- |
| `ep-message--stop`    | Une action bloquée ou une décision irréversible | `octagon-x`                     |
| `ep-message--attente` | Un avertissement qui laisse continuer           | `triangle-alert` ou `hourglass` |
| `ep-message--info`    | Une information utile pour la suite             | `info`                          |
| `ep-message--neutre`  | Ce qui se passe ensuite, un rappel              | `info` ou l'icône du sujet      |

## À faire, à éviter

- Un titre court, puis une phrase qui dit quoi faire.
- `role="alert"` pour un blocage, `role="status"` pour le reste.
- Pas plus d'un message d'arrêt par écran.
