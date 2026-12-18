# Données fictives et API simulée

Le prototype est le vrai frontend, branché sur une API simulée (D-01). Les données sont fictives : aucune donnée réelle du club n'entre dans le prototype (phase C).

## Le jeu de données (`packages/fixtures`)

`buildDemoDataset(today)` construit le jeu opération par opération, comme le fera le service de l'API : chaque opération change l'état courant et écrit son événement au journal (D-09). Les dates limites et les échéances de contrôle sont calculées par `packages/domain`, jamais écrites à la main.

- **Volumes (phase C).** 120 équipements principaux, à Aplemont et à Louis Blanc (Q59), 40 dégaines et leurs 120 composants, 25 emprunteurs, 4 sorties, deux ans d'historique, 6 profils d'utilisateur ; depuis le 08/12, 4 adhérents de plus, avec leur compte et leur fiche d'emprunteur (section 11, H158), et la fiche de J. Durand (H173). S'y ajoutent 11 équipements des cinq types ajoutés le 03/12 (ci-dessous), et deux mousquetons neufs en réserve à Aplemont, MOU-00253 et MOU-00254, libres de tout ensemble : ce sont les composants que propose le remplacement de P8 (V8). Le type Mousqueton n'a pas de modèle de contrôle (H6) : ils sont autorisés dès leur création. Depuis le 05/12, 12 équipements de plus sur les quatre autres sites, 4 cordes et 8 dégaines avec leurs 24 composants, créés en dernier (de COR-00255 à DEG-00287 ; H95).
- **Lieux (Q48, H39, [HYPOTHÈSE] H59).** Les six sites et les quatre emplacements du registre, chacun avec sa couleur : Aplemont (indigo, depuis le 05/12), avec le Coffre (ocre) et le Local matériel (ardoise) ; Louis Blanc (sarcelle), avec le Placard sortie (vieux rose) ; Descartes (moutarde), avec la Malle ouverture (prune) ; Gonneville-la-Mallet (lavande) ; Saint Jo (mousse) ; Simone Veil (framboise). Tout équipement a un site (Q53). Le club prête le matériel de sortie perso depuis Aplemont ou Louis Blanc (Q59, [VALIDÉ le 05/12]) : depuis le 05/12, tout ce matériel est sur ces deux sites. Les 22 équipements « sortie perso autorisée » qui étaient ailleurs ont été déplacés, sans changer de code : à Aplemont, BAU-00008 à 00010 et BAU-00226 à 00229 (sans emplacement), BAU-00021 et BAU-00022 (Coffre ou Local matériel), LON-00243, DES-00247, MVR-00251 (sans emplacement) ; à Louis Blanc, CAS-00027 à 00029 et RAQ-00221 à 00224 (Placard sortie, comme les autres casques et raquettes), CDL-00245, DES-00246, MVR-00250 (sans emplacement). Les équipements des scénarios, des sorties et des réservations n'ont pas bougé. Les quatre autres sites ont chacun une corde à simple et deux dégaines, réservées aux sorties officielles ([HYPOTHÈSE] H95) : Saint Jo, COR-00255, DEG-00256 et DEG-00260 ; Gonneville-la-Mallet, COR-00264, DEG-00265 et DEG-00269 ; Descartes, dans la Malle ouverture, COR-00273, DEG-00274 et DEG-00278, le matériel d'ouverture des voies, non empruntable ; Simone Veil, COR-00282, DEG-00283 et DEG-00287 (sans emplacement). Chaque site et chaque emplacement a au moins trois lignes dans l'inventaire. Décision du club du 06/12 ([HYPOTHÈSE] H119) : seuls Aplemont et Louis Blanc prêtent du matériel (`lendsEquipment`) ; le matériel des quatre autres sites est utilisable, pas prêtable, et ces sites ne se réservent pas. L'état gardé de la démonstration est en version 9.
- **Étiquettes QR (06/12, [HYPOTHÈSE] H105).** Chaque équipement a son état d'étiquette, tiré de ses identifiants physiques (phase C, `physical_identifiers`). Sans étiquette : le matériel créé depuis moins de 30 jours (S13, les mousquetons de réserve MOU-00253 et MOU-00254) et un équipement sur six ; imprimée, pas encore scannée : le matériel des quatre autres sites (H95) et un sur six ; confirmée : le reste, imprimé à l'import (ou à la création) et scanné une semaine plus tard par A. Roux. Ces identifiants sont construits en dernier : aucun code ni identifiant d'avant ne bouge. L'état gardé de la démonstration passe en version 5.
- **Paramètres du club (PAR-09).** Ceux de `DEMO_SETTINGS` (`packages/fixtures/src/catalog.ts`), dont, depuis le 06/12, « Marge avant une sortie » à 0 jour ([HYPOTHÈSE] H113, Q62). L'état gardé est en version 8.
- **Sortie initiation (06/12, [HYPOTHÈSE] H114).** Une sortie officielle validée, dans 7 jours et pour deux jours, réserve à Aplemont autant de baudriers qu'une sortie officielle peut en emprunter le jour de la démonstration. Un prêt perso d'un baudrier d'Aplemont rendu pendant la sortie montre donc l'avertissement de P5 ([PROPOSITION] H112). Elle est écrite en dernier : aucun scénario ne change.
- **Dates relatives.** Toutes les dates partent du jour de construction. La démonstration montre les mêmes situations quel que soit le jour où on l'ouvre, et le même jour donne toujours le même jeu. Les codes des équipements ne changent pas d'un jour à l'autre.
- **Rien de réel.** Les fabricants s'appellent « Fabricant A » à « Fabricant D » et leurs règles de durée de vie sont marquées « données de démonstration ». Les adresses email finissent en `.invalid`. Les noms des emprunteurs sont inventés.
- **Listes de contrôle.** Celles de [listes-controle.md](listes-controle.md), tirées des recommandations EPI de la FFME de 2009. Chaque liste garde sa source, affichée au contrôle : « Recommandations EPI FFME 2009 ». Les listes du baudrier (7 points), du casque (6), de la corde à simple (6) et de la dégaine sont validées le 03/12 ; celle du baudrier remplace la grille d'exemple des maquettes. La liste de la dégaine couvre ses trois composants (P7, étape 5) : les 4 points du mousqueton s'appliquent à chacun des deux mousquetons, puis viennent les 3 points de la sangle, soit 11 points (H27). Les raquettes et le DVA n'ont pas de liste (H6, Q45).
- **Types ajoutés le 03/12.** Codes de type LON, CDL, DES, FRE et MVR [VALIDÉ le 05/12] par le club ; listes validées par le club le 04/12. Deux équipements par type, un à Louis Blanc et un à Aplemont (Q59), plus un frein d'assurage au contrôle échu, pour montrer une de ces listes dans la file. Ils sont créés en dernier : les codes des autres équipements ne changent pas.

| Code de type | Type                      | Points | Modèle fictif                    | Équipements                     |
| ------------ | ------------------------- | ------ | -------------------------------- | ------------------------------- |
| LON          | Longe                     | 6      | Longe double                     | LON-00242, LON-00243            |
| CDL          | Cordelette                | 5      | Cordelette 7 mm, 5 m             | CDL-00244, CDL-00245            |
| DES          | Descendeur                | 5      | Descendeur en huit               | DES-00246, DES-00247            |
| FRE          | Frein d'assurage          | 4      | Frein d'assurage tube            | FRE-00248, FRE-00249, FRE-00252 |
| MVR          | Mousqueton à verrouillage | 5      | Mousqueton à verrouillage, à vis | MVR-00250, MVR-00251            |

[HYPOTHÈSE] Données de démonstration, sans source : ces types sont des EPI prêtables en prêt perso, comme le baudrier ; leurs durées de vie suivent celles du jeu, 10 ans depuis la fabrication pour le textile (longe, cordelette), illimitée pour le métal (Q42).

### Scénarios

| #   | Situation                                                          | Parcours et règles    | Équipements                       |
| --- | ------------------------------------------------------------------ | --------------------- | --------------------------------- |
| S1  | Baudriers d'Aplemont au contrôle annuel échu                       | P1, P7 ; RM-02        | BAU-00011 à BAU-00016             |
| S2  | Casque dont la date limite tombe dans 8 mois                       | P10 ; RM-22           | CAS-00023                         |
| S3  | Corde de 70 m coupée à 66 m                                        | P2 ; RM-23            | COR-00035                         |
| S4  | Dégaine à la sangle remplacée l'an dernier, date limite recalculée | P8 ; RM-15            | DEG-00047 (SAN-00050 → SAN-00225) |
| S5  | Dégaine au mousqueton non conforme, ensemble immobilisé            | P7, P8 ; RM-10        | DEG-00059, MOU-00061              |
| S6  | Raquettes prêtées en perso, en retard, emprunteur avec email       | P6 ; RM-25            | RAQ-00213, Hugo Lambert           |
| S7  | Adhérent sans participation pour l'exercice en cours               | P5 ; RM-18            | Inès Robin                        |
| S8  | Sortie falaise validée : 6 cordes et 24 dégaines réservées         | P3, P4 ; RM-19, RM-27 | Aplemont, dans 4 jours            |
| S9  | Corde empruntée dont l'échéance est passée pendant l'emprunt       | P1 ; RM-31            | COR-00043                         |
| S10 | Baudrier réservé aux sorties officielles, refusé en prêt perso     | P5 ; RM-17, RM-28     | BAU-00230, BAU-00231              |
| S11 | Baudrier importé sans date de fabrication                          | P1 ; RM-08            | BAU-00003                         |
| S12 | Rebut proposé en attente d'un administrateur                       | P8 ; RM-06            | CAS-00024                         |
| S13 | Dix casques neufs à contrôler avant mise en service                | P9 ; RM-26            | CAS-00232 à CAS-00241             |
| S14 | DVA introuvable après la sortie raquettes                          | P1                    | DVA-00209                         |
| S15 | Trésorier et encadrant, sans habilitation EPI                      | Droits                | Profil B. Morel                   |
| V2  | Fin de vie proche : date limite dans 12 jours                      | Verdict ; RM-33       | BAU-00001                         |
| V7  | Fin de vie : seule l'année de fabrication est connue               | Verdict ; RM-32       | BAU-00002                         |
| V8  | Non utilisable : un mousqueton de la dégaine est immobilisé        | Verdict, P8 ; RM-15   | DEG-00063, MOU-00064              |

V2, V7 et V8 complètent la phase C pour que la démonstration montre les neuf bandeaux du composant Verdict. Les tests de `packages/fixtures` vérifient chaque scénario, les neuf titres et toutes les alertes de la phase B.

Chaque scénario a son historique (H108) : S1 y ajoute un mouvement de BAU-00012 noté par glissement, puis annulé le lendemain (la seule correction du jeu, RM-07) ; S8 n'a pas d'événement d'équipement, la sortie réservant des quantités (RM-27). L'état gardé de la démonstration passe en version 6.

Autres situations présentes : la sortie couenne rendue en retard (12 dégaines et 2 cordes), un DVA prêté sans date de retour depuis 45 jours (emprunt long), des raquettes en maintenance, une corde réservée à l'encadrement (prêt désactivé), une anomalie mineure sans immobilisation, un baudrier rebuté il y a six mois.

### Profils de démonstration

| Profil     | Rôles                                 | Pour montrer                                                                                    |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A. Roux    | Responsable du matériel, habilité EPI | Profil par défaut ; voit les rebuts sans les valider                                            |
| C. Martin  | Encadrant, habilité EPI               | Contrôles, immobilisations et décisions après une anomalie ; ni création d'équipement ni rebuts |
| M. Garnier | Président                             | Valide lui-même une sortie officielle ; consulte tout                                           |
| A. Leroy   | Administrateur                        | Validation des rebuts                                                                           |
| J. Durand  | Adhérent                              | Signalement ; ni emprunteurs ni prix ; licence payée, sans cotisation, réserve (08/12)          |
| B. Morel   | Trésorier et encadrant, non habilité  | S15 : prête et voit la finance, ne contrôle pas ; pas d'onglet Contrôles (08/12)                |
| N. Girard  | Adhérent                              | Adhérent à jour : licence et cotisation payées ; réserve pour une sortie perso (P11)            |
| S. Vidal   | Adhérent                              | Adhérent sans cotisation : licence payée ; sa demande part avec le rappel de la cotisation      |
| P. Dumas   | Adhérent                              | Adhérent sans licence : sa réservation est refusée, avec la raison                              |
| L. Henry   | Adhérent                              | Adhérent non majeur : ne réserve pas (Q65), pas d'entrée Réserver, pas de cotisation (08/12)    |

Section 11 (08/12, H158) : les quatre adhérents ont le seul rôle Adhérent, donc la barre du bas à quatre entrées, et une fiche d'emprunteur reliée à leur compte (Nina Girard, Samuel Vidal, Pierre Dumas, Louise Henry). Tous les emprunteurs existants ont leur licence de l'exercice et une majorité confirmée ; la liste des diplômes du club compte quatre diplômes fictifs.

Décisions du 08/12 (H171, H173) : J. Durand reçoit sa fiche d'emprunteur, Jeanne Durand, majeure, avec sa licence de l'exercice et sans cotisation, créée après le reste pour qu'aucun identifiant ne bouge ; L. Henry, non majeure, n'a plus de cotisation, qui ne peut pas être notée. 30 emprunteurs en tout. L'état gardé de la démonstration passe en version 12.

Rôles par défaut du 07/12 (H146) : M. Garnier, président, prend la place de L. Petit, dont les actions du jeu fictif passent à C. Martin. Les identifiants ne changent pas.

## L'API simulée (`apps/web/src/mock`)

`MockStore` garde le jeu en mémoire et le lit à travers les règles de `packages/domain`. `createHandlers(store)` sert les routes du contrat v0 avec MSW, dans le navigateur comme dans les tests. Chaque réponse est validée contre `packages/contracts` avant de partir.

Routes de lecture servies aujourd'hui :

| Route                                                     | Écrans                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /v1/scan/{code}`                                     | Scanner, fiche rapide (OPS-01, OPS-02), prêt (OPS-03)        |
| `GET /v1/equipment`                                       | Inventaire filtré (INV-01, P1, P2)                           |
| `GET /v1/equipment/{id}`                                  | Fiche complète (INV-02)                                      |
| `GET /v1/equipment/{id}/events`                           | Historique (OPS-12), filtré par `eventType` (H106)           |
| `GET /v1/inspections/{id}`                                | Un contrôle enregistré, depuis l'historique (H107)           |
| `GET /v1/equipment/{id}/neighbors`                        | Glissement (OPS-02)                                          |
| `GET /v1/dashboard/summary`, `GET /v1/alerts`             | Tableau de bord (TDB-01, P1)                                 |
| `GET /v1/reservations/upcoming`                           | Tuile Réservés : les quantités réservées sur 30 jours (H111) |
| `GET /v1/sites`, `GET /v1/equipment-types`                | Filtres                                                      |
| `GET /v1/models`                                          | Nouvel équipement : le catalogue (INV-03)                    |
| `GET /v1/categories`, `GET /v1/inspection-templates`      | Nouveau type : catégories et listes existantes (06/12, H117) |
| `GET /v1/me`                                              | Droits de l'utilisateur                                      |
| `GET /v1/borrowers?q=`                                    | Prêt, étape 2 : adhérents et participation (OPS-03)          |
| `GET /v1/inspections/due`                                 | Contrôles à faire (OPS-11, P7)                               |
| `GET /v1/equipment/{id}/inspection-template`              | Contrôle : la liste de points, ou le refus (OPS-07)          |
| `/v1/demo/profiles`, `/v1/demo/profile`, `/v1/demo/reset` | Démonstration seulement : profil et réinitialisation         |

La route des unités voisines s'ajoute au contrat v0 de la phase D pour OPS-02. Le scan accepte `loanKind` (`personal` ou `official_outing`) : le verdict et les actions sont alors ceux d'`evaluateVerdict` pour ce prêt. Sans `loanKind`, toute modalité empruntable suffit (H4). La recherche d'emprunteurs (`borrower.read`) ignore accents et casse ; chaque adhérent porte sa participation de l'exercice, et la réponse donne l'exercice et le montant du club (RM-18).

Routes d'écriture servies aujourd'hui :

| Route                                         | Parcours et règles                                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `POST /v1/loans`                              | P5, emprunt perso : RM-03, RM-17, RM-18, RM-20, RM-24, H4                                    |
| `POST /v1/loans/preview`                      | P5 : réservations que le prêt entamerait, sans écriture ([PROPOSITION] H112)                 |
| `POST /v1/borrowers/{id}/participations`      | P5, OPS-13 : RM-18                                                                           |
| `POST /v1/returns`                            | P6, retour : RM-18, RM-21, RM-29, section 4, Q39                                             |
| `POST /v1/returns/preview`                    | P6, OPS-04 : rattachement des codes, sans écriture                                           |
| `POST /v1/inspections`                        | P7, contrôle : RM-04, RM-05, RM-10, RM-30, Q39, Q40, D-11                                    |
| `POST /v1/inspections/preview`                | P7, OPS-07 : résultat du contrôle, sans écriture                                             |
| `POST /v1/equipment`                          | INV-03, création : D-24, RM-08, RM-11, RM-26, RM-32, H31, H32                                |
| `POST /v1/models`                             | INV-03, nouveau modèle sur téléphone (06/12) : H116, H120                                    |
| `POST /v1/equipment-types`                    | INV-03, nouveau type sur téléphone (06/12) : D-24, H117, H118                                |
| `POST /v1/equipment/batch`                    | Création en quantité, 2 à 50 unités (décision du 12/12) : D-24, RM-26, H218                  |
| `POST /v1/equipment-types/{id}/lifespan-rule` | Durée de vie d'un type EPI créé sur téléphone (16/12) : RM-08, H217                          |
| `PATCH /v1/equipment/{id}`                    | Modifier l'équipement (16/12) : RM-11, RM-32, RM-34, H216 ; compléter, H124 ; modalité, H136 |
| `PATCH /v1/equipment-types/{id}`              | Liste de contrôle existante pour un type EPI qui n'en a pas (07/12) : H118, H138             |
| `POST /v1/disposals`                          | Proposer le rebut d'un équipement en Fin de vie ([PROPOSITION] 07/12) : RM-06, H126          |
| `POST /v1/labels/prints`                      | INV-07, « Imprimer » la planche : H102, H103                                                 |
| `POST /v1/labels/scans`                       | Premier scan par la caméra : H102, H103                                                      |
| `POST /v1/equipment/{id}/label-missing`       | « Étiquette manquante » sur la fiche : H102, H104                                            |

- **Étiquettes** (06/12). `POST /v1/labels/prints` (`label.print` depuis le 18/12, Q93 ; `equipment.write` avant ; clé d'idempotence) note « imprimée » chaque code de la planche ; une étiquette déjà posée est remplacée (`reprinted`). `POST /v1/labels/scans` (`equipment.read`) reçoit la valeur lue par la caméra et confirme l'étiquette ; un QR qui n'est pas du club est refusé (`scan.invalid_code`, `scan.unknown_code`). `POST /v1/equipment/{id}/label-missing` (`label.print` depuis le 18/12, H231 ; clé d'idempotence) retire l'étiquette (`label_missing`), écrit une « étiquette manquante » au journal, avec l'état avant et après (H109), et rend la fiche ; refus `label.already_unlabeled` (409) pour un équipement déjà sans étiquette. La liste de l'inventaire accepte plusieurs valeurs par filtre, séparées par des virgules, et `label` (`unlabeled`, `printed`, `confirmed`) ; `locationId=none` pour « Sans emplacement » (H100, H101).
- **Emprunt perso.** L'emprunteur est choisi ou créé sur place ; sa participation peut être jointe s'il vient de payer. Chaque équipement remis porte le mode d'accès à sa fiche (H7). L'API vérifie tout avant d'écrire, puis enregistre l'emprunteur, la participation, l'emprunt et les événements du journal ensemble (D-09) : un refus n'écrit rien.
- **Participation manquante** (RM-18, modifiée le 03/12). Le prêt est enregistré quand même. La réponse porte l'avertissement `participation_missing` avec l'exercice, et l'événement « emprunt » de chaque équipement le note (H12).
- **Email à l'emprunteur** (phase B, section 8). À la validation, si son adresse est connue, l'API range dans une boîte d'envoi un message avec le matériel emprunté (codes et désignations) et, quand elle est fixée, la date de retour (validé le 03/12). La réponse en donne l'aperçu, ou `null` sans adresse. Rien n'est envoyé (phase B, section 9), et la réinitialisation vide la boîte. Le retour s'en sert aussi, pour les manquants seulement.
- **Refus.** En problem+json : `loan.not_loanable` avec le verdict de chaque équipement refusé, `participation.already_recorded` (409), `loan.due_before_loan` et `participation.paid_in_future` (H9).
- **Clé d'idempotence.** L'en-tête `Idempotency-Key` (un uuid) est exigé. Si l'écran renvoie la même clé avec la même requête, il reçoit la réponse déjà donnée, et rien n'est écrit une deuxième fois. Avec une autre requête, la clé est refusée (`idempotency.key_reused`). Seules les réussites sont gardées : une requête refusée peut être corrigée puis renvoyée avec la même clé. La réinitialisation de la démonstration oublie les clés.

- **Retour** (P6). `POST /v1/returns` reçoit les codes scannés, dans n'importe quel ordre, chacun « sans remarque » ou avec un problème (description, gravité, immobilisation). L'API rattache chaque code à son emprunt (`planReturn`), puis enregistre ensemble les lignes rendues (date et bénévole), la disponibilité, un événement « retour » par équipement rendu, et les anomalies (H14). Un emprunt dont rien ne manque est clos ; les manquants restent empruntés. Clé d'idempotence comme au prêt.
- **Rattachement avant validation.** `POST /v1/returns/preview` donne, pour les codes déjà scannés, les emprunts touchés, ce qui revient et ce qui manque, et les codes refusés avec leur raison (H16). Rien n'est écrit, sans clé d'idempotence. Cette route s'ajoute au contrat v0 de la phase D pour l'écran OPS-04, comme celle des unités voisines pour OPS-02.
- **Après le retour**, pour chaque emprunteur touché : l'email de ses manquants s'il en a et si son adresse est connue, aucun sinon (H17) ; l'avertissement `participation_missing` si la participation de l'exercice du prêt perso manque toujours (RM-18, H13). Refus : `return.not_on_loan` avec les codes refusés, `equipment.not_found`, et `request.invalid` pour un problème majeur ou critique sans immobilisation (Q39) ; depuis le 07/12, `anomaly.physical_condition_required` et `anomaly.physical_condition_not_allowed` pour un problème majeur ou critique sans état physique, ou avec « Neuf » ou « Bon » ([PROPOSITION] H134).

- **Contrôle** (P7). `GET /v1/equipment/{id}/inspection-template` donne la liste de points du type, ou refuse le contrôle. Pour une dégaine, chaque point dit le composant qu'il vise (P7, étape 5, H27). Les refus : `inspection.no_checklist` pour une liste vide (Q22), `inspection.no_template` pour un type sans modèle de contrôle (H6), `inspection.component` pour un composant, qui se contrôle avec son ensemble, `inspection.immobilized` (P8, H20) et `inspection.disposed`. `POST /v1/inspections` reçoit une réponse par point (conforme, à surveiller, non conforme, avec un commentaire facultatif), l'état physique, les observations et, pour un contrôle non conforme, la gravité de l'anomalie (Q39, H23). L'API calcule le résultat (Q40), le nouveau statut (section 4, RM-10) et la prochaine échéance (RM-30), puis enregistre ensemble le contrôle, l'état physique, l'événement « contrôle » et, s'il est non conforme, l'anomalie et l'immobilisation. Pour une dégaine, chaque réponse garde son composant, et un composant dont un point est non conforme est immobilisé avec l'ensemble (H27). La réponse porte la fiche après le contrôle, avec le verdict d'`evaluateVerdict`. `POST /v1/inspections/preview` rend le même résultat sans rien écrire (H24). Clé d'idempotence comme au prêt.
- **Refus du contrôle.** `inspection.not_qualified` (403) sans habilitation EPI valide le jour du contrôle (D-11 ; profils B. Morel et A. Leroy), `auth.forbidden` sans la permission (J. Durand), `inspection.answers_incomplete` avec les points sans réponse, `inspection.template_changed` (409) si la liste a changé depuis sa lecture, `request.invalid` pour un contrôle non conforme sans gravité, ou d'une gravité mineure (H23).
- **Contrôles à faire.** `GET /v1/inspections/due` liste les équipements dont le statut enregistré, lu avec l'échéance (`inspectionDueStatus`), est « à contrôler » (phase C) : échéance dépassée, mise en service (H22), contrôle jamais enregistré ou statut enregistré. Les plus anciennes échéances d'abord, puis les autres par code. Chaque ligne dit si le type a une liste de points (Q22). Les rebutés, les immobilisés et les composants n'y sont pas.

Les autres routes d'écriture (anomalie, sortie, réservation) viendront parcours par parcours, avec les règles du domaine qu'elles appliquent.

Choix de présentation :

- Les composants rattachés n'apparaissent ni dans l'inventaire ni dans les compteurs : ils se consultent depuis leur ensemble (phase B, fiche équipement).
- Les alertes se comptent en équipements, comme « 12 contrôles échus » dans P1. L'anomalie ouverte d'un composant compte sur son ensemble.
- Sans `borrower.read`, la fiche montre « emprunté jusqu'au … » sans le nom ; sans `finance.read`, ni prix ni valeur du parc (phase B section 7).
