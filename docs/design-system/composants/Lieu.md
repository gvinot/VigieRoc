# Lieu

Repère de couleur d'un site ou d'un emplacement (H39, validée le 03/12). La couleur vient du lieu ; l'équipement la reçoit de son lieu.

## Quand l'utiliser

- Devant le nom du lieu, dans une ligne d'inventaire, une fiche, un filtre en cours ou la liste des lieux.
- Un équipement sans site (« sur l'ensemble des sites ») prend un carré vide : `ep-lieu--sans-couleur`.
- Un emplacement sans couleur prend celle de son site.

## Règles

- Toujours un carré de 12 px à côté du nom : la couleur seule ne dit rien.
- Jamais un disque, un triangle ou un octogone : ces formes restent aux statuts.
- Jamais en aplat ni sur un bouton : le bleu reste l'action, les couleurs de statut restent la sécurité.

## Couleurs

| Jeton               | Lieu (registre du club)      | Clair   | Sombre  |
| ------------------- | ---------------------------- | ------- | ------- |
| `--lieu-ocre`       | Aplemont · Coffre            | #AA6431 | #C27138 |
| `--lieu-moutarde`   | Descartes                    | #827626 | #9E8F2E |
| `--lieu-mousse`     | Saint Jo                     | #657F39 | #708D3F |
| `--lieu-sarcelle`   | Louis Blanc                  | #26827C | #2E9E97 |
| `--lieu-ardoise`    | Aplemont · Local matériel    | #567899 | #6687A9 |
| `--lieu-lavande`    | Gonneville-la-Mallet         | #7868BB | #8879C3 |
| `--lieu-prune`      | Descartes · Malle ouverture  | #9C5DAC | #A872B6 |
| `--lieu-framboise`  | Simone Veil                  | #C2478D | #C95E9B |
| `--lieu-vieux-rose` | Louis Blanc · Placard sortie | #B75767 | #C06D7B |
| `--lieu-indigo`     | Aplemont (depuis le 05/12)   | #2F3B8F | #9AA6D6 |

Chaque couleur a un contraste d'au moins 4,5:1 sur `--fond` et `--surface`, dans les deux thèmes.

## Exemple

```html
<span class="ep-lieu legende" style="--lieu-couleur: var(--lieu-sarcelle)"
  ><span class="ep-lieu__carre" aria-hidden="true"></span>Louis Blanc · Armoire 2</span
>
```
