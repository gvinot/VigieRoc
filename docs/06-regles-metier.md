# Règles métier : ce que le code traduit

Les règles viennent de la [phase B](https://claude.ai/artifact/JszQZQmrCkyfycnFLnQ9ih) (RM-01 à RM-33) et de la [phase C](https://claude.ai/artifact/FqrMmpBEL3RxG9BqhMeXak) (statut effectif, verdicts, valeurs inconnues). Elles sont écrites une seule fois, dans `packages/domain`, et testées par tables de cas. Le prototype et l'API appelleront ce même paquet (phase D).

`packages/domain` ne dépend de rien et ne lit jamais l'horloge : la date du jour lui est passée. ESLint refuse tout import non relatif et tout appel à `new Date()` ou `Date.now()` dans ce paquet.

## Règles traduites

| Règle                                                 | Code                                                   | Fichier                     |
| ----------------------------------------------------- | ------------------------------------------------------ | --------------------------- |
| RM-01 : trois champs indépendants                     | `SafetyStatus`, `Availability`, `PhysicalCondition`    | `statuses.ts`               |
| RM-02 : Utilisable                                    | `evaluateVerdict` → `usable`, `restrictions`           | `verdict.ts`                |
| RM-03 : Prêtable                                      | `evaluateVerdict` → `loanable`, `loanBlockers`         | `verdict.ts`                |
| RM-04 : l'automatisme ne peut que restreindre         | `evaluateVerdict`, vérifié sur 34 560 combinaisons     | `verdict.ts`                |
| RM-08 : date limite la plus proche, ou indéterminée   | `computeEndOfLife`                                     | `lifespan.ts`               |
| RM-09 : règle la plus spécifique (première moitié)    | `selectLifespanRule`                                   | `lifespan.ts`               |
| RM-10 : ensemble et composants                        | `combineEndOfLife`, restriction `component_not_usable` | `lifespan.ts`, `verdict.ts` |
| RM-17 : modalité d'emprunt                            | `isLoanModeCompatible`                                 | `statuses.ts`               |
| RM-28 : modalité ajustée par modèle                   | `effectiveLoanMode`                                    | `statuses.ts`               |
| RM-29 : composant rattaché, pas de prêt seul          | blocage `attached_to_set`                              | `verdict.ts`                |
| RM-30 : prochaine échéance de contrôle                | `nextInspectionDue`                                    | `inspection.ts`             |
| RM-32 : date imprécise ramenée au plus tôt            | `earliestPossibleDate`, `earliestAssumed`              | `dates.ts`, `lifespan.ts`   |
| RM-33 : Fin de vie proche                             | `evaluateVerdict` → `endOfLifeNear`                    | `verdict.ts`                |
| Statut effectif (phase C)                             | `effectiveStatus`                                      | `inspection.ts`             |
| Ordre des raisons (validé le 27/11)                   | `VERDICT_TITLES`                                       | `verdict.ts`                |
| Maintenance et introuvable restent Utilisable (27/11) | `loanBlockers` seulement                               | `verdict.ts`                |

Les neuf cas du composant Verdict du design system sont repris tels quels dans `verdict.test.ts`, avec les mêmes dates.

## Règles des étapes suivantes

- Emprunts et réservations : RM-16 à RM-21, RM-24, RM-27, avertissement de Q34.
- Contrôles et anomalies : RM-05, RM-06, RM-15, RM-26, Q39 à Q41.
- Alertes et tableau de bord : RM-22, RM-31, indicateurs de la phase B.
- Identifiants et unité voisine : RM-11, RM-12, D-24, OPS-02.
- Journal et conservation, côté API : RM-07, RM-14.

## Hypothèses de lecture

Ces choix ne sont écrits nulle part dans les phases B et C. Ils sont à confirmer.

- **H1.** La date limite est le dernier jour d'utilisation. Elle tombe le même quantième que la date de départ, par exemple 15/03/2016 + 10 ans = 15/03/2026. L'équipement reste utilisable ce jour-là et ne l'est plus le lendemain. Même chose pour l'échéance de contrôle : on est en règle le jour de l'échéance, et « à contrôler » le lendemain. Quand ce jour n'existe pas dans le mois d'arrivée, on prend le dernier jour du mois, au plus tôt.
- **H2.** La durée de stockage ne s'applique qu'à un équipement jamais utilisé. Elle se compte depuis la fabrication.
- **H3.** On retient la version de règle valide à la date du calcul, puisqu'une nouvelle version déclenche un recalcul (phase C). Le dernier jour de validité est inclus.
- **H4.** « Sortie perso autorisée » vaut aussi pour les sorties officielles. Sur une fiche, sans prêt précis, toute modalité empruntable suffit pour être prêtable. Au prêt perso, seule « sortie perso autorisée » passe.
- **H5.** Si un composant a une date limite indéterminée, celle de l'ensemble l'est aussi : on ne peut pas savoir quelle date est la plus proche.

## Questions ouvertes

- **Q42. Matériel sans date limite.**
  - Dans la phase C, une date limite vide veut dire « indéterminée » : l'équipement est alors À compléter, ni utilisable ni prêtable. Or certains matériels n'ont pas de date limite du tout :
    - le matériel qui n'est pas un EPI, comme les raquettes ;
    - certains produits métalliques, si leur notice annonce une durée de vie illimitée (à vérifier sur les notices du club).
  - Proposition :
    - une règle de durée de vie peut dire « illimitée », sur la foi de la notice ;
    - un type qui n'est pas un EPI et qui n'a pas de règle n'a pas de date limite.
  - La base devra distinguer « sans date limite » de « indéterminée ». Le code suit déjà cette proposition (`kind: 'none'`), marquée `[PROPOSITION Q42]`.
- **Q43. RM-09, « entre norme et fabricant, la plus contraignante ».**
  - En base, deux règles de même portée ne peuvent pas être valides le même jour. Une règle « norme » et une règle « fabricant » ont donc forcément des portées différentes, par exemple le type et le modèle, et « la plus spécifique » choisirait toujours celle du fabricant.
  - Proposition : chaque règle indique sa source (norme ou fabricant). On retient la plus spécifique de chaque source, puis la date la plus proche des deux.
  - Ce n'est pas encore codé.

## Libellés de l'interface

Les codes sont en anglais, comme les tables ; l'écran affiche les mots du glossaire (phase B).

| Code                                                                                | Libellé                                                                  |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `authorized`, `to_inspect`, `immobilized`, `disposed`                               | Autorisé, À contrôler, Immobilisé, Rebuté                                |
| `available`, `reserved`, `on_loan`, `in_maintenance`, `missing`                     | Disponible, Réservé, Emprunté, En maintenance, Introuvable               |
| `new`, `good`, `worn`, `damaged`, `unusable`                                        | Neuf, Bon, Usé, Endommagé, Hors d'usage                                  |
| `not_loanable`, `official_outing`, `personal_allowed`                               | Non empruntable, Sorties officielles, Sortie perso autorisée             |
| `loanable`, `end_of_life_near`, `usable`                                            | Prêtable, Fin de vie proche, Utilisable                                  |
| `to_inspect`, `to_complete`, `immobilized`, `end_of_life`, `not_usable`, `disposed` | À contrôler, À compléter, Immobilisé, Fin de vie, Non utilisable, Rebuté |
