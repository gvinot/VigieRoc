# Règles métier : ce que le code traduit

Les règles viennent de la [phase B](https://claude.ai/artifact/JszQZQmrCkyfycnFLnQ9ih) (RM-01 à RM-33) et de la [phase C](https://claude.ai/artifact/FqrMmpBEL3RxG9BqhMeXak) (statut effectif, verdicts, valeurs inconnues). Elles sont écrites une seule fois, dans `packages/domain`, et testées par tables de cas. Le prototype et l'API appelleront ce même paquet (phase D).

`packages/domain` ne dépend de rien et ne lit jamais l'horloge : la date du jour lui est passée. ESLint refuse tout import non relatif et tout appel à `new Date()` ou `Date.now()` dans ce paquet.

## Règles traduites

| Règle                                                  | Code                                                            | Fichier                     |
| ------------------------------------------------------ | --------------------------------------------------------------- | --------------------------- |
| RM-01 : trois champs indépendants                      | `SafetyStatus`, `Availability`, `PhysicalCondition`             | `statuses.ts`               |
| RM-02 : Utilisable                                     | `evaluateVerdict` → `usable`, `restrictions`                    | `verdict.ts`                |
| RM-03 : Prêtable                                       | `evaluateVerdict` → `loanable`, `loanBlockers`                  | `verdict.ts`                |
| RM-04 : l'automatisme ne peut que restreindre          | `evaluateVerdict`, vérifié sur 34 560 combinaisons              | `verdict.ts`                |
| RM-08 : date limite la plus proche, ou indéterminée    | `computeEndOfLife`                                              | `lifespan.ts`               |
| RM-09 : règle la plus spécifique de chaque source      | `selectLifespanRules`, puis `computeEndOfLife` (Q43)            | `lifespan.ts`               |
| RM-10 : ensemble et composants                         | `combineEndOfLife`, restriction `component_not_usable`          | `lifespan.ts`, `verdict.ts` |
| RM-17 : modalité d'emprunt                             | `isLoanModeCompatible`                                          | `statuses.ts`               |
| RM-18 : participation de l'exercice, prêt perso        | `fiscalYearOf`, `participationFiscalYear`                       | `participation.ts`          |
| RM-28 : modalité ajustée par modèle                    | `effectiveLoanMode`                                             | `statuses.ts`               |
| RM-29 : composant rattaché, pas de prêt seul           | blocage `attached_to_set`                                       | `verdict.ts`                |
| RM-30 : prochaine échéance de contrôle                 | `nextInspectionDue`                                             | `inspection.ts`             |
| RM-32 : date imprécise ramenée au plus tôt             | `earliestPossibleDate`, `earliestAssumed`                       | `dates.ts`, `lifespan.ts`   |
| RM-33 : Fin de vie proche                              | `evaluateVerdict` → `endOfLifeNear`                             | `verdict.ts`                |
| Q34 : date limite avant le retour prévu (29/11)        | `endOfLifeBeforeReturn`                                         | `loan.ts`                   |
| Q39 : gravité d'une anomalie (validée le 03/12)        | `ANOMALY_SEVERITIES`, `isImmobilizationImposed`                 | `returns.ts`                |
| Q39 et section 4 : immobilisation par une anomalie     | `anomalyImmobilizes`, `safetyStatusAfterAnomaly`                | `returns.ts`                |
| P6 : scans rattachés aux emprunts, manquants           | `planReturn`                                                    | `returns.ts`                |
| Statut effectif (phase C)                              | `effectiveStatus`                                               | `inspection.ts`             |
| Ordre des raisons (validé le 27/11)                    | `VERDICT_TITLES`                                                | `verdict.ts`                |
| Maintenance et introuvable restent Utilisable (27/11)  | `loanBlockers` seulement                                        | `verdict.ts`                |
| D-24 : identifiant interne, saisie manuelle            | `parseInternalCode`, `formatInternalCode`, `normalizeTypedCode` | `identifiers.ts`            |
| OPS-02 : unité voisine, options de la série            | `findNeighbors`                                                 | `identifiers.ts`            |
| D-11 : permissions, rôles cumulables, habilitation EPI | `effectivePermissions`, `isQualifiedOn`                         | `access.ts`                 |
| Alertes de la phase B, par gravité                     | `equipmentAlerts`, `loanAlerts`, `ALERT_TYPES`                  | `alerts.ts`                 |
| RM-08 : fiche à compléter                              | `incompleteFields`                                              | `alerts.ts`                 |
| RM-20 : emprunt long                                   | `loanAlerts`                                                    | `alerts.ts`                 |
| RM-22 : obsolescence N-1 et N-2                        | `equipmentAlerts`                                               | `alerts.ts`                 |
| RM-31 : emprunté devenu non utilisable                 | `equipmentAlerts`                                               | `alerts.ts`                 |
| Les 23 types d'événements, les modes d'accès (R22)     | `EVENT_TYPES`, `ACCESS_MODES`                                   | `statuses.ts`               |

Les neuf cas du composant Verdict du design system sont repris tels quels dans `verdict.test.ts`, avec les mêmes dates.

## Règles des étapes suivantes

- Emprunt perso (P5) : écrans OPS-03 (`apps/web/src/pret`), branchés sur l'API simulée. L'écran affiche le verdict reçu pour un prêt perso et n'en calcule aucun ; l'avertissement de Q34 vient de `endOfLifeBeforeReturn`. Le verdict de chaque équipement est celui d'`evaluateVerdict` pour un prêt perso (RM-03, RM-17, H4). La lecture après un scan accepte la nature du prêt et renvoie ce même verdict. L'API n'ajoute que RM-18 (modifiée le 03/12 : sans participation, un avertissement et non plus un refus), RM-20 (date de retour facultative), RM-24 (`loan.write`) et l'email du matériel emprunté (phase B, section 8).
- Retour (P6) : écrans OPS-01 en rafale et OPS-04 (`apps/web/src/retour`), sur `POST /v1/returns` dans l'API simulée. L'API rattache chaque code scanné à son emprunt (`planReturn`), dès le scan par `POST /v1/returns/preview` (H18) ; l'écran affiche ce rattachement sans le calculer. Elle applique RM-21 (`loan.write`, par scan), la section 4 (le rendu redevient disponible, avec ses composants selon RM-29 ; un problème signalé ouvre une anomalie, qui immobilise selon Q39), RM-18 (l'alerte au retour) et l'email des manquants (phase B, section 8 : aucun email sans manquant).
- Emprunts de sortie et réservations : RM-16, RM-19, RM-27, avertissement de Q34.
- Contrôles et décisions après une anomalie : RM-05, RM-06, RM-15, RM-26, Q40, Q41 ; Q39 pour le rebut proposé en premier choix après une anomalie critique (P8).
- Indicateurs du tableau de bord : calculés pour l'instant par l'API simulée (`apps/web/src/mock/store.ts`).
- Identifiants : RM-11 (n° de série unique par fabricant), RM-12 (QR), à la création d'un équipement.
- Journal et conservation, côté API : RM-07, RM-14.

## Choix de lecture validés le 02/12

Ces choix n'étaient écrits ni en phase B ni en phase C. Guillaume les a validés le 02/12/2026.

- **H1.** La date limite est le dernier jour d'utilisation. Elle tombe le même quantième que la date de départ, par exemple 15/03/2016 + 10 ans = 15/03/2026. L'équipement reste utilisable ce jour-là et ne l'est plus le lendemain. Même chose pour l'échéance de contrôle : on est en règle le jour de l'échéance, et « à contrôler » le lendemain. Quand ce jour n'existe pas dans le mois d'arrivée, on prend le dernier jour du mois, au plus tôt.
- **H2.** La durée de stockage ne s'applique qu'à un équipement jamais utilisé. Elle se compte depuis la fabrication.
- **H3.** On retient la version de règle valide à la date du calcul, puisqu'une nouvelle version déclenche un recalcul (phase C). Le dernier jour de validité est inclus.
- **H4.** « Sortie perso autorisée » vaut aussi pour les sorties officielles. Sur une fiche, sans prêt précis, toute modalité empruntable suffit pour être prêtable. Au prêt perso, seule « sortie perso autorisée » passe.
- **H5.** Si un composant a une date limite indéterminée, celle de l'ensemble l'est aussi : on ne peut pas savoir quelle date est la plus proche.
- **Q42. Matériel sans date limite.** Une règle de durée de vie peut dire « illimitée », sur la foi de la notice. Un type qui n'est pas un EPI et qui n'a pas de règle n'a pas de date limite. La base distingue « sans date limite » (`kind: 'none'`) de « indéterminée » (`kind: 'undetermined'`) : la phase C reçoit une colonne d'état de la date limite, et une règle peut ne porter aucune durée si elle est « illimitée ».
- **Q43. RM-09, « entre norme et fabricant, la plus contraignante ».** Chaque règle indique sa source, norme ou fabricant (`LifespanRule.source`). On retient la plus spécifique de chaque source, puis la date la plus proche des deux. Un fabricant « illimité » ne lève pas la limite d'une norme.
- **Accueil.** Sur téléphone, la barre du bas nomme « Accueil » l'entrée du tableau de bord (TDB-01), comme le design system et les maquettes. Le menu latéral de l'ordinateur garde « Tableau de bord ».
- **Quitter une saisie.** La barre du bas est masquée pendant une saisie (OPS-03, OPS-04, OPS-07, OPS-09) ; on en sort par Retour. Si un scan ou une réponse devait être perdu, l'application demande confirmation avant de quitter. Le geste retour du téléphone fait comme le bouton Retour de l'écran : il revient à l'étape précédente, ou demande la même confirmation.
- **Validés par le club le 03/12.** La grille de gravité des anomalies, mineure, majeure, critique (Q39, phase B) ; la date de retour, quand elle est fixée, dans l'email envoyé à l'emprunteur au prêt ; la durée de conservation des emprunteurs, 3 ans après le dernier emprunt et paramétrable (Q28), annoncée dans la mention d'information.

## Points à trancher (02/12)

- **H6. Types sans modèle de contrôle.** [HYPOTHÈSE] RM-26 fait démarrer un équipement créé « à contrôler », jusqu'au contrôle de mise en service. Un type qui n'a pas de modèle de contrôle (raquettes, DVA dans les données fictives) n'aurait jamais de contrôle possible : il démarre Autorisé. Les composants d'une dégaine n'ont pas de contrôle propre : ils sont contrôlés avec leur dégaine (P7).
- **H7. Saisie manuelle du code et mention « Scannée » (OPS-01, OPS-02, R22).** [HYPOTHÈSE] Un code saisi à la main dans le scanner compte comme un scan : on le lit sur l'étiquette de l'équipement qu'on tient. La fiche porte « Scannée ». À l'inverse, une fiche ouverte sans scan connu (lien direct, page rechargée) porte « Non scannée », par prudence. Le mode d'accès est gardé par l'écran et sera joint aux opérations quand elles arriveront.
- **H9. Dates d'un prêt et d'une participation (P5).** [VALIDÉ le 03/12] La date de retour prévue ne précède pas le jour du prêt (`loan.due_before_loan`). La date de paiement déclarée d'une participation n'est pas dans le futur (`participation.paid_in_future`).
- **H10. Participation saisie (RM-18).** [VALIDÉ le 03/12] Une participation est toujours enregistrée pour l'exercice en cours le jour de la saisie. Sans montant déclaré, c'est le montant fixé par le club qui s'applique. On ne peut pas en enregistrer une deuxième pour le même exercice (contrainte de la phase C).
- **H11. Un prêt refusé en entier.** [VALIDÉ le 03/12] Si un seul équipement n'est pas prêtable, l'API refuse tout l'emprunt et renvoie, pour chaque équipement refusé, le verdict d'`evaluateVerdict`. Comme dans la maquette de l'étape 1, l'écran retire l'équipement refusé avant de valider.
- **H12. Journal et participation.** [VALIDÉ le 03/12] La phase B liste « participation éventuelle, emprunt » parmi les événements de P5, mais le journal de la phase C est la fiche de vie d'un équipement (`equipment_id` obligatoire). Le prêt écrit donc un événement « emprunt » par équipement, et « mise en service » à la première utilisation. Ajouté le 03/12 : sans participation pour l'exercice, l'événement « emprunt » de chaque équipement le note, avec l'exercice (RM-18 modifiée). La participation et l'emprunteur créé sur place n'ont pas d'équipement : leur trace, c'est leur propre ligne, avec l'auteur de la saisie.
- **Q44. Délai d'emprunt long (RM-20).** [QUESTION] Les sources prévoient un paramètre du club, sans valeur par défaut. Les données fictives prennent 30 jours. Quelle valeur le club veut-il ?
- **Q45. Le DVA est-il suivi comme un EPI ?** [QUESTION] Dans les données fictives, non : pas de date limite ni de contrôle. Si le club le suit comme un EPI, il lui faut une règle de durée de vie et une checklist.
- **H8. Une ligne du registre, un équipement (INV-06).** [HYPOTHÈSE] Les maquettes de l'import supposent une ligne par unité, avec ses dates et son n° de série. Le cadrage parle d'environ 1 500 unités pour une cinquantaine de désignations, sans dire comment le fichier est tenu.
- **Q46. Forme du registre Excel du club.** [QUESTION] Une ligne par unité, ou une ligne par désignation avec une quantité ? Quelles colonnes ? Un extrait anonymisé du fichier suffirait pour régler l'import. Posée au club le 03/12, réponse attendue le 04/12.
- **Lignes bloquées à l'import (INV-06).** [VALIDÉ le 03/12, à revoir avec la réponse à Q46] Une ligne n'est pas importée si sa désignation n'a pas de type, si son n° de série est en double pour un même fabricant (RM-11, dans le fichier ou avec une fiche existante), ou si une date est illisible ou dans le futur. Toute autre donnée manquante est importée vide, selon les valeurs inconnues de la phase C : la fiche passe « à compléter » quand la règle le prévoit (RM-08). Le statut suit RM-26, une année seule RM-32, l'identifiant D-24.
- **Mention d'information sur l'email d'un adhérent (OPS-03).** [VALIDÉ le 03/12] La phase B (section 8) prévoit une mention au moment de la saisie, et la phase D demande que l'écran rappelle à quoi sert l'adresse et que la date de cette information soit enregistrée. Texte affiché sous le champ « Email (facultatif) » quand un adhérent est créé sur place : « Dites-le à l'adhérent : son adresse sert seulement à lui envoyer la liste du matériel emprunté et les rappels de retour. Le club ne s'en sert pas pour autre chose et ne la transmet à personne ; il l'efface sur simple demande, et au plus tard 3 ans après son dernier emprunt. » L'API enregistre la date de l'information (`emailInformedOn`) avec l'adhérent. La durée annoncée est celle de Q28, validée le 03/12.
- **H13. Participation rappelée au retour (RM-18).** [VALIDÉ le 03/12] L'alerte au retour porte sur l'exercice du jour du prêt perso, celui qui manquait au prêt (« toujours absente », P6). Une participation enregistrée depuis le prêt fait disparaître l'alerte. Un emprunt de sortie officielle n'en demande pas.
- **H14. Un problème part avec le retour (P6, OPS-08).** [VALIDÉ le 03/12] Le problème signalé sur une ligne est envoyé avec le retour, en une seule opération (`POST /v1/returns`) : l'anomalie n'existe que si le retour est validé, et elle garde l'emprunt de sa ligne d'origine (phase C). L'équipement est rendu, donc disponible, même immobilisé (RM-01). L'événement « anomalie signalée », puis « immobilisation » s'il y a lieu, suivent son « retour » au journal.
- **H15. Anomalie sur un équipement déjà immobilisé ou rebuté.** [VALIDÉ le 03/12] La section 4 fait partir l'immobilisation d'Autorisé ou d'À contrôler. Ailleurs, l'anomalie est ouverte sans transition ni événement « immobilisation » : rien ne se lève (RM-04).
- **H16. Un code qui ne peut pas être rendu (P6).** [VALIDÉ le 03/12] Comme au prêt (H11), l'API refuse tout le retour si un seul code n'est sur aucun emprunt en cours (`return.not_on_loan`), et nomme chaque code refusé. Un composant rattaché à son ensemble est refusé avec le code de l'ensemble : il le suit (RM-29), c'est l'ensemble qu'on scanne. Condition posée à la validation : un code égaré ne bloque pas le retour au moment de valider. L'écran le signale dès le scan, avec sa raison, grâce au rattachement (H18), et ne l'ajoute pas au retour. Un code rendu entre-temps par un autre bénévole est refusé à la validation : l'écran le retire du retour, le nomme, et le reste se valide.
- **H17. Email des manquants (phase B, section 8).** [VALIDÉ le 03/12] Un seul email par emprunteur touché, qui liste ses manquants de tous les emprunts rendus en partie dans ce retour. Pour une sortie officielle, c'est le responsable de sortie, emprunteur du matériel (glossaire), qui le reçoit.
- **H18. Rattachement dès le scan (P6).** [VALIDÉ le 03/12] Le récapitulatif montre, avant la validation, à quel emprunt chaque code se rattache et ce qui manque. Le contrat v0 reçoit donc une lecture sans écriture, `POST /v1/returns/preview`, qui rend ce rattachement et les codes refusés avec leur raison (H16). Le scan en rafale l'appelle à chaque code accepté.
- **H19. Écrans du retour (P6).** [VALIDÉ le 03/12] Le mode « En rafale » du scanner ouvre le retour, et « Unitaire » ramène au scanner. Un code déjà scanné n'est pas ajouté une deuxième fois. Pour un problème de gravité mineure, « Immobiliser maintenant » est désactivé par défaut. Dans le récapitulatif, un type rendu en plusieurs unités forme une ligne qui se déplie, comme les dégaines de la maquette. La barre du bas reste masquée pendant le scan en rafale, selon « Quitter une saisie », bien que la maquette RetourRafale la montre.
- **État au retour (phase C, `loan_lines`).** [VALIDÉ le 03/12] L'état physique n'est pas demandé au retour. Par défaut, un équipement revient « sans remarque » ; un état dégradé passe par le signalement d'un problème (OPS-08). Un geste suffit, comme le veut P6.
- **Trace de l'import.** [PROPOSITION] L'historique de chaque fiche créée par l'import commence par cette création, avec le fichier, la ligne d'origine, la date et l'auteur.
- **Listes de contrôle (Q22).** [PROPOSITION du 03/12] Une liste par type (baudrier, casque, corde à simple, dégaine et ses composants), tirée des recommandations EPI de la FFME de 2009, dans [listes-controle.md](listes-controle.md). À valider avant d'entrer dans le jeu fictif.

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
