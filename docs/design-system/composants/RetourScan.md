# RetourScan

La réponse qui suit chaque scan en rafale (P4, P5 depuis le 07/12/2026, P6) : verte si l'équipement est accepté, sombre à liseré rouge s'il est refusé, avec la raison.

## Ce que fournit l'écran

- Accepté : l'identifiant et le verdict, puis le nom et l'avancement.
- Refusé (`ep-retour-scan--refus`, `role="alert"`) : l'identifiant, la raison, puis l'alternative, par exemple combien d'unités prêtables du même type restent sur le site.
- Posé sous la caméra, il doit passer au-dessus d'elle (`position: relative` et `z-index` sur son conteneur).

## À faire, à éviter

- Le refus ne s'efface pas tout seul : il reste jusqu'au scan suivant.
