# Verdict

La carte qui ouvre chaque fiche d'équipement et répond à la question d'EasyPI : peut-on l'utiliser ou le prêter maintenant, et qui l'a décidé ?

> Version 3. Validée le 28/11/2026 avec le bandeau replié (option C). Le cas Fin de vie proche, demandé par le club pilote le 28/11/2026, est validé avec sa règle (RM-33) le 29/11/2026.

## Anatomie

1. **Le bandeau** (`ep-verdict__bandeau`) répond par une icône et un mot (style `verdict`, en capitales), sur une seule ligne (`ep-verdict__ligne`). Sa couleur et la forme de son icône disent la gravité. À droite, le bouton i (`ep-verdict__info`) déplie la consigne (`ep-verdict__consigne`, style `corps`) sous le titre ; un second appui la replie.
2. **Les deux réponses** (`ep-verdict__reponses`) : Utiliser et Prêter, chacune Oui ou Non, avec une coche ou une croix. Toujours visibles : on sait quoi faire sans rien ouvrir.
3. **La trace** (`ep-verdict__trace`) : qui a décidé, ou quelle règle automatique, et jusqu'à quand le verdict tient. Puis le lien « Voir l'historique » (`ep-verdict__lien`).

## Une gravité, une forme

| Famille           | Classe                | Bandeau                                                                          | Icône Lucide       |
| ----------------- | --------------------- | -------------------------------------------------------------------------------- | ------------------ |
| Oui               | `ep-verdict`          | `verdict-ok`, texte `on-brun`                                                    | `circle-check-big` |
| Oui, mais bientôt | `ep-verdict--proche`  | `verdict-ok`, liseré `controle`, icône sur disque `controle` cerclé de `on-brun` | `hourglass`        |
| Oui, sans prêt    | `ep-verdict--neutre`  | `brun-clair`, texte `encre`                                                      | `circle-check`     |
| Attendre          | `ep-verdict--attente` | `controle`, texte `controle-texte`                                               | `triangle-alert`   |
| Stop              | `ep-verdict--stop`    | `verdict-stop`, liseré et disque `immobilise` ; contour `verdict-stop-contour`   | `octagon-x`        |
| Retiré            | `ep-verdict--rebute`  | `surface`, contour `rebute`                                                      | `archive-x`        |

Cercle, disque jaune, triangle, octogone : la forme suffit à distinguer les familles, même en noir et blanc. Le liseré et le disque disent « attention » : rouge pour l'arrêt, jaune pour une échéance proche.

## Les neuf cas

Les conditions sont celles de la phase C (vue `equipment_effective_status` et module de règles). L'écran ne calcule jamais un verdict : il affiche celui que fournit le module de règles.

| Titre             | Quand                                                                                                    | Utiliser | Prêter | Famille           | Consigne type                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------- | -------- | ------ | ----------------- | ------------------------------------------------------------------ |
| Prêtable          | Utilisable, et disponible, interrupteur d'emprunt actif, modalité compatible, pas rattaché à un ensemble | Oui      | Oui    | Oui               | Peut être utilisé et prêté maintenant.                             |
| Fin de vie proche | Prêtable, et la date limite tombe dans 15 jours ou moins, aujourd'hui compris (RM-33)                    | Oui      | Oui    | Oui, mais bientôt | Prêtable, mais la date limite tombe le 10/12/2026 : dans 12 jours. |
| Utilisable        | Utilisable, mais une condition de prêt manque                                                            | Oui      | Non    | Oui, sans prêt    | Pas prêtable : emprunté, retour prévu le 30/11/2026.               |
| À contrôler       | Statut effectif À contrôler : statut enregistré, ou échéance de contrôle vide ou dépassée                | Non      | Non    | Attendre          | Ne pas utiliser ni prêter avant le contrôle.                       |
| À compléter       | Statut Autorisé, mais date limite inconnue (alerte « fiche à compléter », RM-08)                         | Non      | Non    | Attendre          | Date limite inconnue : ne pas utiliser ni prêter.                  |
| Immobilisé        | Statut enregistré Immobilisé                                                                             | Non      | Non    | Stop              | Ne pas utiliser ni prêter.                                         |
| Fin de vie        | Statut Autorisé, mais date limite dépassée                                                               | Non      | Non    | Stop              | Date limite dépassée : ne pas utiliser ni prêter.                  |
| Non utilisable    | Statut Autorisé, mais un composant de l'ensemble n'est pas utilisable                                    | Non      | Non    | Stop              | Composant immobilisé : ne pas utiliser ni prêter l'ensemble.       |
| Rebuté            | Statut enregistré Rebuté                                                                                 | Non      | Non    | Retiré            | Retiré du service le 03/09/2026.                                   |

Un équipement en maintenance ou introuvable reste Utilisable : seul le prêt est bloqué (règle de la phase C, confirmée le 27/11/2026).

Pour Utilisable, la consigne nomme la condition de prêt qui manque : emprunté (avec la date de retour prévue), réservé, en maintenance, introuvable, prêt désactivé pour cette unité, modalité d'emprunt du type, ou « se prête avec l'ensemble » suivi du code de l'ensemble.

Fin de vie proche n'enlève rien : l'équipement reste utilisable et prêtable. Il remplace seulement le titre Prêtable. Sur un équipement Utilisable (déjà emprunté, par exemple), la date limite proche s'ajoute à la trace, précédée de « Aussi : ».

**Plusieurs raisons à la fois** (validé le 27/11/2026) : le titre prend la plus grave, dans l'ordre Rebuté, Immobilisé, Fin de vie, Non utilisable, À contrôler, À compléter. Les autres raisons s'ajoutent à la trace, précédées de « Aussi : ».

## La trace

- **Une décision d'une personne** : icône `user-round`, le nom en gras, puis l'acte et la date. « **C. Martin** · contrôle conforme le 12/10/2026 ».
- **Une décision automatique** : icône `calculator`, le mot **Automatique** en gras, puis la cause et sa date. Ne jamais laisser croire qu'une personne a décidé à la place de la règle.
- **Jusqu'à quand** (Prêtable et Utilisable) : icône `calendar-clock`, « Valable jusqu'au … », avec la plus proche des deux dates, prochain contrôle ou date limite, et la date qui la fixe.
- **Calcul prudent** : quand la date limite vient d'une date imprécise (RM-32), le dire : « Seule l'année de fabrication est connue : date calculée au plus prudent ».
- Deux lignes, trois au plus. Le reste va dans l'historique.
- **Compléter la fiche** (demande du club du 06/12) : avec la permission de modifier la fiche, la ligne automatique d'une date qui manque (« **Automatique** · date de fabrication non renseignée ») est un lien, souligné, en `bleu-texte` (`ep-verdict__trace-lien`) ; il ouvre la saisie de cette date. Sans la permission, elle reste du texte.

## La ligne Sécurité de la fiche

[VALIDÉ le 07/12, phase B section 4] Sous la carte, la ligne Sécurité montre le statut de sécurité effectif, jamais plus permissif que le verdict, en une seule pastille, alignée avec celles de l'état physique et de la disponibilité :

- Autorisé, À contrôler, Immobilisé, Rebuté ;
- ou « Non autorisé », calculé, avec la couleur et l'icône de la famille du verdict, suivi de sa raison et de « automatique » en `legende` dans la même cellule (« Fin de vie · automatique », « Date limite inconnue · automatique », « Composant non utilisable · automatique », « Liste de contrôle manquante · automatique » pour un type EPI créé sans liste).

Le statut enregistré ne s'affiche plus sur la ligne : il est dans l'historique. Les trois pastilles (sécurité, état physique, disponibilité) restent côte à côte sur une ligne, alignées par le haut ; la raison s'écrit en légende sous la pastille de sécurité, sans décaler les deux autres. L'API dit quoi montrer ; l'écran ne le calcule pas.

## Ce que fournit l'écran

```html
<section class="ep-verdict ep-verdict--attente" aria-label="Verdict">
  <div class="ep-verdict__bandeau" role="status">
    <div class="ep-verdict__ligne">
      <svg class="ep-icone">…triangle-alert…</svg>
      <p class="ep-verdict__titre verdict">À contrôler</p>
      <button
        type="button"
        class="ep-verdict__info"
        aria-expanded="false"
        aria-controls="consigne-1"
        aria-label="Afficher la consigne"
      >
        <span class="ep-verdict__info-cercle"><svg class="ep-icone">…info…</svg></span>
      </button>
    </div>
    <p class="ep-verdict__consigne corps" id="consigne-1" hidden>
      Ne pas utiliser ni prêter avant le contrôle.
    </p>
  </div>
  <dl class="ep-verdict__reponses">…Utiliser, Prêter…</dl>
  <ul class="ep-verdict__trace legende">
    …
  </ul>
  <a class="ep-verdict__lien corps-fort" href="…">…Voir l'historique…</a>
</section>
```

- Le bouton i : au clic, basculer `aria-expanded` entre `false` et `true`, `aria-label` entre « Afficher la consigne » et « Masquer la consigne », et retirer ou remettre `hidden` sur la consigne. Ouvert, le i s'entoure d'un cercle. La zone tactile fait `cible-min`, même si le cercle n'en montre que 32px.
- La consigne est repliée à chaque ouverture d'une fiche ; l'application ne retient pas l'état.
- Une réponse Oui prend `ep-verdict__valeur--oui` (texte `autorise-texte`) et l'icône `check` ; une réponse Non garde `encre` et l'icône `x`.
- `role="status"` sur le bandeau : le titre est annoncé par les lecteurs d'écran dès que le verdict change. La consigne repliée reste lisible par eux une fois dépliée.
- `ep-verdict--scan` sur la carte qui s'ouvre juste après un scan : le bandeau apparaît en 200 ms, sauf si l'utilisateur a demandé de limiter les animations.
- Le bouton i sert aussi hors de la carte (06/12, H110) : à côté du titre « Historique », il déplie la règle du journal. Mêmes classes (`ep-verdict__info`, `ep-verdict__info-cercle`), couleur `encre-douce` sur le fond de l'écran, et un nom accessible qui dit ce qu'il déplie.

## À faire, à éviter

- Un seul verdict par écran, juste sous le nom de l'équipement. Dans une liste, utiliser une `Pastille`.
- Écrire une consigne utile : « Ne pas utiliser ni prêter avant le contrôle », jamais « Statut non conforme ».
- Ne jamais afficher un verdict plus permissif que celui du module de règles : l'automatisme peut seulement restreindre (RM-04), et lever une restriction exige un motif.
- Ne jamais changer la couleur ou l'icône d'un cas : chacune porte un sens.
- Ne pas mettre d'action dans la carte, à part le bouton i et le lien vers l'historique : le bouton adapté au verdict va en bas de l'écran (voir `FicheRapide`).
