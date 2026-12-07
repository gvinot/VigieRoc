# Cadrage — Application de gestion logistique du matériel d'escalade

> Copie du document de référence « Cadrage (phase A) », révision 126, exportée le 2 décembre 2026. Source : [document en ligne](https://claude.ai/artifact/Vs4LNXFRWaF8VdARfda4EN). Les schémas restent dans le document en ligne.

25 novembre 2026 · @Guillaume

Version 2 du 25 novembre 2026 : ce livrable de la phase A intègre tes arbitrages, les réponses du club et les orientations produit validées le 25 novembre. Il ne contient aucun code et aucune décision prise à ta place : seulement des propositions à arbitrer.

## En bref

1. **Le cœur de valeur** est de répondre de façon fiable et traçable à « puis-je utiliser ou prêter ce matériel maintenant, et qui l'a décidé ? ». L'inventaire, le tableau de bord et la finance en découlent.
2. **Le prêt d'EPI relève probablement d'obligations existantes** (fiche de gestion, registre EPI). L'application devient le registre numérique du club, sans jamais certifier la sécurité à la place d'une personne habilitée.
3. **Principe directeur proposé** : l'automatisme ne peut que restreindre, jamais autoriser (RM-04).
4. **Trois choix de modélisation conditionnent tout le reste** : séparer le modèle catalogue de l'équipement, distinguer n° de série et n° de lot, définir l'identité d'un équipement composé.
5. **Le prototype doit être le vrai frontend**, branché sur une API simulée, et non une maquette.
6. **Les réponses du club sont intégrées** ; D-13 à D-17 sont tranchées. D-18 reporte la démonstration au prototype réel, et la phase B est lancée.
7. **Les orientations produit sont validées (v2, 25/11)** : conception complète conservée, construction limitée au noyau, règle des deux clubs, entretiens avec le comité, domaine et serveur mutualisés au nom de ton entreprise.

### Légende des étiquettes

| Étiquette   | Sens                                                                               |
| ----------- | ---------------------------------------------------------------------------------- |
| VALIDÉ      | Exigence explicite de ton brief. À confirmer par le client quand elle le concerne. |
| PROPOSITION | Ma recommandation, en attente de ta validation.                                    |
| HYPOTHÈSE   | Supposition faite faute d'information, à vérifier.                                 |
| QUESTION    | Information manquante, à obtenir du client ou de toi.                              |
| RISQUE      | Risque identifié, avec sa mitigation (section 5).                                  |

## Mise à jour v2 — orientations produit

Tu as validé neuf orientations le 25 novembre 2026 [VALIDÉ]. La conception reste complète, mais seul le noyau est construit, et l'outil se prépare à accueillir d'autres clubs du comité régional. Les montants du modèle économique restent des hypothèses à tester.

**Mise à jour du 26/11** : réservations maintenues dans le prototype (Q31) ; durée de conservation des emprunteurs paramétrable (Q28) ; décisions techniques D-25 à D-29 et D-31 retenues ; nom provisoire EasyPI (Q32) ; entretiens avec d'autres clubs reportés après l'adoption par le club pilote (O-03, Q33).

### Orientations validées

| N°   | Orientation                                                                                                          | Conséquence dans les documents                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-01 | Garder la conception complète comme référence, mais ne construire que le noyau                                       | Phases B, C et D inchangées sur le fond ; six écrans passent hors prototype ([Phase B](02-fonctionnel.md))                                                       |
| O-02 | Règle des deux clubs : une fonction hors noyau n'est construite que si au moins deux clubs la demandent              | Le club pilote compte comme un club                                                                                                                              |
| O-03 | Interroger 3 à 5 clubs du comité après l'adoption de l'outil par le club pilote (révisée le 26/11)                   | [Guide d'entretien](https://claude.ai/artifact/3g9ZYZp1Umrbu4FtJiPRVm) conservé pour cette étape ; d'ici là, vérification du besoin sans présenter l'outil (Q33) |
| O-04 | Se positionner sur l'adéquation aux pratiques des clubs plutôt que sur le prix                                       | Argumentaire de la démonstration au comité ; risque R20                                                                                                          |
| O-05 | Domaine .fr au nom de ton entreprise, avec une adresse par club                                                      | D-30 révisée ([Phase D](04-architecture-technique.md)) ; nom du produit à choisir (Q32)                                                                          |
| O-06 | QR contenant le code seul                                                                                            | D-24 révisée retenue ([Phase C](03-modele-donnees.md))                                                                                                           |
| O-07 | Continuité garantie par contrat : export complet à tout moment, compte administrateur du président, sortie organisée | Risque R18 révisé ; Q30 répondue (Phase D)                                                                                                                       |
| O-08 | Un seul serveur en France pour tous les clubs ; une base par club dès qu'un deuxième club signe                      | D-19 révisée et D-31 (Phase D) ; risque R21                                                                                                                      |
| O-09 | Abonnement annuel par club, aligné sur l'exercice d'octobre à septembre                                              | Forme retenue ; montants à tester (ci-dessous)                                                                                                                   |

### Périmètre du noyau

Le prototype et la V1 couvrent huit parcours sur dix, plus l'import du registre Excel. Les deux autres restent conçus mais ne sont pas construits.

| Parcours                                         | Noyau                                                   | Écrans concernés                               |
| ------------------------------------------------ | ------------------------------------------------------- | ---------------------------------------------- |
| P1. Piloter depuis une alerte                    | Oui                                                     | TDB-01, TDB-02, OPS-11                         |
| P2. Retrouver un équipement et sa fiche de vie   | Oui                                                     | INV-01, INV-02, OPS-01, OPS-02, OPS-10, OPS-12 |
| P3. Préparer une sortie officielle               | Oui ; retrait possible après avis du club (Q31)         | OPS-06                                         |
| P4. Remettre le matériel d'une sortie officielle | Oui                                                     | OPS-03, OPS-05 en version simple               |
| P5. Prêter pour une sortie perso                 | Oui                                                     | OPS-03, OPS-13                                 |
| P6. Enregistrer un retour                        | Oui                                                     | OPS-04                                         |
| P7. Contrôler un équipement                      | Oui                                                     | OPS-07                                         |
| P8. Décider après une anomalie                   | Oui                                                     | OPS-08, OPS-09                                 |
| P9. Enregistrer du matériel neuf                 | Reporté ; création unitaire conservée                   | INV-03 conservé, INV-04 reporté                |
| P10. Anticiper les renouvellements               | Reporté ; obsolescence N-1 et N-2 conservée dans TDB-02 | FIN-01, FIN-03                                 |

- **Aussi dans le noyau, en version simple :** import du registre (INV-06), étiquettes QR (INV-07), catalogue et règles de durée de vie en lecture (INV-05, PAR-05), utilisateurs et profil (PAR-01, PAR-10), paramètres du club réduits à quelques champs dont la durée de conservation des emprunteurs (PAR-09).
- **Reportés :** statistiques d'emprunt (TDB-03), finance (FIN-01 à FIN-04), centre de notifications (NOT-01), paramétrage avancé (PAR-02 à PAR-04, PAR-06 à PAR-08). Le paramétrage du club pilote est chargé par l'import et les données initiales.
- **Règles métier :** les 32 règles sont validées, dont RM-32 (phase C). Celles des fonctions reportées s'appliqueront quand la fonction sera construite.
- **Rôle Trésorier :** il reste défini, mais n'a pas d'écran propre tant que la finance est reportée.

### Concurrence et positionnement

Deux outils peu chers visent déjà les clubs ; l'argument retenu est donc l'adéquation aux pratiques, pas le prix. Tarifs relevés le 25 novembre 2026 sur les sites des éditeurs.

| Outil                                             | Prix annuel                                                                                     | Ce que la page décrit                                                                                                                                                            |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [EPI Tranquille](https://epitranquille.com/)      | Gratuit jusqu'à 50 EPI ; 54 € jusqu'à 250 EPI ; 140 € jusqu'à 500 EPI ; 540 € jusqu'à 2 000 EPI | Registre, export PDF, import, alertes de contrôle, application mobile avec scan QR ou datamatrix. Prêts d'EPI à partir de l'offre à 140 €                                        |
| [Intraclub](https://intraclub.fr/sports/escalade) | 1 € par adhérent et par saison, 30 adhérents offerts à l'ouverture                              | Registre EPI (fiches, statuts, historique des contrôles, alertes par e-mail) inclus avec les inscriptions et myFFME. La page ne mentionne ni prêts, ni réservations, ni QR codes |

- **Prix :** avec environ 1 500 pièces, le club pilote dépasserait probablement les 500 EPI de l'offre à 140 € chez EPI Tranquille. Un petit club, lui, paie peu ou rien. Être moins cher ne tient donc que pour les gros parcs.
- **Argument retenu [HYPOTHÈSE] :** un outil qui suit la façon dont un club gère son matériel, au-delà du registre. Sorties officielles et emprunts perso, participation annuelle, matériel non EPI, plusieurs sites, registre conforme à la fiche de gestion. À confirmer auprès d'autres clubs (Q33), puis en entretien après l'adoption.
- **C****ondition pour faire changer un club****:** un club déjà équipé ne changera que si l'import de son registre existant est simple. C'est une raison de plus de garder INV-06 dans le noyau.

### Modèle économique à tester

La forme est retenue : un abonnement annuel par club. Le reste est à vérifier auprès d'autres clubs (Q33, puis entretiens après l'adoption). Ce sont des pistes de travail, pas un conseil financier.

| Élément         | Proposition                                                                                                                   | Statut      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Forme           | Abonnement annuel par club, sur l'exercice d'octobre à septembre, hébergement, sauvegardes et mises à jour compris            | VALIDÉ      |
| Montant         | Fixé après les entretiens ; au minimum le coût annuel par club (part du serveur, domaine, temps de maintenance et de support) | HYPOTHÈSE   |
| Comité régional | Tarif groupé pour les clubs du comité                                                                                         | HYPOTHÈSE   |
| Club pilote     | Abonnement gratuit la première année en échange de son témoignage, à articuler avec Q26 (maintenance payée par le club)       | PROPOSITION |
| Contrat type    | Droit d'usage (R16), réversibilité (R18), sous-traitance des données (R21), rôle de l'outil (R1), relu par un juriste         | QUESTION    |

### Nouvelles questions

| N°  | Question                                                                               | Pourquoi                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q31 | Le club pilote peut-il démarrer la V1 sans réservations (P3, OPS-06) ?                 | Réponse du 26/11 : les réservations restent dans le prototype ; le club pilote dira s'il est possible de les retirer                                                                                             |
| Q32 | Quel nom pour le produit ?                                                             | Il fixe le domaine et les adresses par club. Utile avant la mise en production, pas pour le prototype. Réponse du 26/11 : EasyPI, provisoire ; marque et domaine à vérifier. Décision du club du 06/12 : PeakMat |
| Q33 | Comment vérifier que d'autres clubs ont le même problème sans leur présenter l'outil ? | Réponse du 26/11 : [recherche documentaire](https://claude.ai/artifact/Ezw52w5559TE6BXLaxkA2p) faite ; questionnaire sur les pratiques relayé par le club pilote, sans mention de l'outil                        |

## Mise à jour v1 : ce que changent les réponses du club

Tes réponses confirment l'essentiel du cadrage, y compris le suivi à l'unité. Deux d'entre elles changent la modélisation : les deux régimes d'emprunt du club et un périmètre élargi à tout le matériel de montagne. La démonstration, d'abord envisagée entre le 30 novembre et le 6 décembre, est reportée au prototype réel (D-18).

### Ce que le club nous apprend

| Ce que dit le club (source)                                                                                                                                                                                      | Conséquence sur le produit                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Club alpin affilié FFCAM ; matériel d'escalade, d'alpinisme, de neige, de randonnée et de bivouac (Q1, Q13, page d'emprunt)                                                                                      | Taxonomie élargie. Les références FFME deviennent indicatives : la FFCAM demande au président de désigner un responsable des EPI qualifié et renvoie à sa propre note sur la gestion des EPI ([note FFCAM, 2018](https://forum.camptocamp.org/uploads/default/original/2X/c/c134c5e17cfe587589d6f67fd1be35501cc3ef68.pdf)) |
| Deux sites, Louis Blanc et Aplemont, chacun avec un créneau d'accès (page d'emprunt)                                                                                                                             | Lieux avec créneaux ; une même désignation existe sur les deux sites ; mouvements entre sites                                                                                                                                                                                                                              |
| Environ 1 500 unités pour une cinquantaine de désignations, suivies à la main dans Excel (Q2)                                                                                                                    | Import Excel prioritaire : environ 1 500 fiches unitaires créées en série depuis le fichier existant                                                                                                                                                                                                                       |
| Une fiche de vie par matériel, par exemple par baudrier ou par dégaine (Q3 corrigée)                                                                                                                             | Suivi à l'unité confirmé ; D-13 sans objet                                                                                                                                                                                                                                                                                 |
| Unités de compte variées : pièce, paire, jeu (page d'emprunt)                                                                                                                                                    | Unité de compte portée par le modèle                                                                                                                                                                                                                                                                                       |
| Dégaine gérée en 3 pièces ; on remplace la sangle ou la dégaine abîmée (Q4)                                                                                                                                      | Une fiche par dégaine, avec ses 3 composants rattachés (D-15 : D-08 maintenue)                                                                                                                                                                                                                                             |
| Contrôle annuel par des personnes habilitées, selon une liste officielle de critères (Q5)                                                                                                                        | Modèles de contrôle construits depuis cette liste (Q22) ; habilitation confirmée (D-11)                                                                                                                                                                                                                                    |
| EPI réservés aux sorties officielles et empruntés en totalité par le responsable de sortie ; autre matériel emprunté par tout adhérent pour une sortie perso, contre une participation annuelle (page d'emprunt) | Deux régimes d'emprunt (D-14)                                                                                                                                                                                                                                                                                              |
| Emprunteurs : adhérents et encadrants majeurs, pas de scolaires (Q6)                                                                                                                                             | [HYPOTHÈSE] Aucun emprunteur mineur : risque RGPD réduit (R11)                                                                                                                                                                                                                                                             |
| Seuls les bénévoles ont un compte ; un habilité scanne et rattache à un adhérent ; emprunt autonome possible, retour scanné par le responsable ; date de retour facultative (Q7)                                 | En V1, le responsable valide chaque emprunt ; l'emprunt autonome viendra avec les comptes adhérents (Q23, RM-24) ; alerte de retard sans date de retour (RM-20)                                                                                                                                                            |
| Ni amortissement ni expert-comptable ; trésorier bénévole sur le logiciel fédéral (Q8)                                                                                                                           | Espace finance recentré (D-16)                                                                                                                                                                                                                                                                                             |
| Réseau sur tous les sites (Q9)                                                                                                                                                                                   | Application en ligne confirmée (D-12) ; risque R13 levé                                                                                                                                                                                                                                                                    |
| Tailles surtout pour les cordes ; statistiques d'emprunt pour connaître les besoins (Q11)                                                                                                                        | Cordes suivies à l'unité avec leur longueur ; statistiques d'emprunt au tableau de bord                                                                                                                                                                                                                                    |
| Pas de seuil de stock ; alertes d'obsolescence à N-2 et N-1 (Q12)                                                                                                                                                | L'alerte « stock insuffisant » disparaît ; deux horizons d'obsolescence paramétrables (RM-22)                                                                                                                                                                                                                              |
| Réservation à implémenter, droit paramétrable (Q14)                                                                                                                                                              | Réservation dans la V1 pour les bénévoles ; RBAC confirmé                                                                                                                                                                                                                                                                  |
| Notifications par email et sur téléphone selon la préférence de chacun (Q15)                                                                                                                                     | Notifications de l'application pour les comptes ; email pour tout emprunteur dont l'email est connu (Q24, RM-25)                                                                                                                                                                                                           |
| Smartphones personnels, ordinateur, tablette ; pas d'imprimante d'étiquettes ; budget possible pour une imprimante, du NFC ou du RFID (Q16, Q17)                                                                 | PWA ; sessions révocables en cas de perte d'un téléphone ; choix du marquage (D-17)                                                                                                                                                                                                                                        |
| Démonstration quand la maquette sera finalisée (Q17)                                                                                                                                                             | Démonstration reportée au prototype réel, en fin de F2, avec l'accord du club (D-18)                                                                                                                                                                                                                                       |
| Livraison contre un témoignage ; licences revendues à d'autres clubs ; socle réutilisé pour d'autres entreprises (Q19)                                                                                           | D-04 reste valable, avec un déploiement automatisé dès le 2e club ; propriété du code à prévoir au contrat (R16)                                                                                                                                                                                                           |
| Tu travailles seul (Q20)                                                                                                                                                                                         | Dépendance à une seule personne (R15) : périmètre serré, tests et ADR non négociables                                                                                                                                                                                                                                      |
| Photo du matériel au retrait ; retrait possible par un tiers muni de la liste ; rendez-vous 2 semaines avant (page d'emprunt)                                                                                    | Photos jointes à l'emprunt ; « retiré par » distinct de l'emprunteur ; réservation liée à la sortie                                                                                                                                                                                                                        |
| La liste publiée compte 365 unités empruntables sur une trentaine de désignations : 121 à Louis Blanc, 244 à Aplemont (page d'emprunt)                                                                           | Écart expliqué : environ 1 100 unités non empruntables (Q21), d'où une modalité « non empruntable » (RM-17)                                                                                                                                                                                                                |

### Nouvelles décisions à arbitrer

| ID   | Décision                                | Ma recommandation                                                       | Ton arbitrage                       |
| ---- | --------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| D-13 | Granularité du suivi                    | Mode de suivi choisi par modèle : lot par défaut, unité pour les cordes | Sans objet : une fiche par matériel |
| D-14 | Régimes d'emprunt                       | Deux types : sortie officielle et sortie perso                          | **Recommandation retenue**          |
| D-15 | Composition avec des lots (amende D-08) | Nomenclature au modèle et lots homogènes                                | Suivi à l'unité (D-08 maintenue)    |
| D-16 | Périmètre de l'espace finance           | Finance recentrée, amortissement désactivé                              | **Recommandation retenue**          |
| D-17 | Marquage physique                       | QR en V1, test d'étiquettes avant tout achat                            | **Recommandation retenue**          |

#### D-13 : granularité du suivi (sans objet)

Le club tient une fiche de vie par matériel, par exemple une par baudrier et une par dégaine (Q3 corrigée). Le suivi à l'unité du cadrage initial s'applique partout ; RM-03, RM-10 et RM-11 restent valables telles quelles.

#### D-14 : régimes d'emprunt

- **Problème** : le club distingue sortie officielle et sortie perso, avec des règles différentes.
- **Options** : un seul type d'emprunt avec un champ « motif » (simple, sans contrôle) ; deux types d'emprunt avec contrôles automatiques.
- **Recommandation** : deux types. « Sortie officielle » : rattaché à une sortie validée, emprunteur = responsable de sortie, tout matériel. « Sortie perso » : un adhérent, matériel autorisé uniquement, participation de l'exercice enregistrée.
- **Conséquences** : nouvelles entités Sortie et Participation ; modalité d'emprunt portée par le modèle. L'application enregistre la participation mais n'encaisse rien : le paiement reste sur le portail du club.

#### D-15 : composition (suivi à l'unité retenu)

Une fiche et un QR par dégaine. Ses 3 composants sont des équipements rattachés, visibles dans la fiche de la dégaine (D-08 maintenue). Remplacer une sangle est un événement daté sur la dégaine, qui garde son identité (RM-15 reformulée).

- [PROPOSITION] Les composants n'ont pas de QR propre en V1.
- [PROPOSITION] Le modèle « dégaine » décrit sa composition type (2 mousquetons, 1 sangle) pour créer les composants automatiquement à la saisie.

#### D-16 : périmètre de l'espace finance

- **Problème** : le club n'amortit pas son matériel, et sa comptabilité vit dans le logiciel fédéral.
- **Options** : finance complète avec amortissements ; finance recentrée ; pas de finance.
- **Recommandation** : finance recentrée sur les achats, la valeur d'achat du parc, la prévision de renouvellement à N-1 et N-2 et le budget par catégorie. L'amortissement reste un paramètre, désactivé par défaut.
- **Conséquences** : moins d'écrans dans le prototype. Un export CSV pour le trésorier pourrait suffire, à confirmer avec lui.

#### D-17 : marquage physique

- **Problème** : le club peut acheter une imprimante d'étiquettes, des tags NFC ou du RFID.
- **Options** :
  - QR imprimé : lu par n'importe quel smartphone depuis le navigateur ; étiquettes peu coûteuses.
  - NFC : une application web ne lit les tags que sur Chrome pour Android ; Safari sur iOS ne prend pas en charge Web NFC ([caniuse](https://caniuse.com/webnfc)). Avec des smartphones personnels, une partie des bénévoles ne pourrait pas scanner depuis l'application.
  - RFID : lecteur dédié, utile pour l'inventaire de masse, disproportionné pour 1 500 unités gérées en lots.
- **Recommandation** : QR en V1. Tester 2 ou 3 supports d'étiquettes sur de vrais équipements pendant F1, avant tout achat. Le NFC reste possible plus tard grâce à l'entité Identifiant physique.
- **Conséquences** : aucun achat de matériel avant la fin de F1.

### Nouvelles décisions : démonstration et hébergement

| ID   | Décision                                                 | Ma recommandation                                                                                                        | À trancher avant        | Ton arbitrage                                             |
| ---- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------- | --------------------------------------------------------- |
| D-18 | Contenu de la démonstration du 30 novembre au 6 décembre | Démo 1 sur maquette navigable, prototype réel en démo 2                                                                  | Phase B, dès maintenant | Démonstration reportée au prototype réel (accord du club) |
| D-19 | Hébergement                                              | Gratuit pour le prototype ; pour la production, un serveur en France partagé par tous les clubs (révisée le 25/11, O-08) | Phase D                 | **Recommandation retenue**                                |

#### D-18 : contenu de la démonstration

- **Problème** : il reste 3 à 8 jours ouvrés selon la date retenue. Le plan place six étapes avant la démonstration (B, C, D, E, F1, F2), soit environ 16 à 38 jours de travail selon ses propres estimations.
- **Options** :
  - Prototype fonctionnel d'ici là : impossible sans sauter les phases C, D et E, ce que le brief exclut.
  - Démo 1 sur maquette navigable : phase B, puis maquettes haute fidélité des parcours 1 à 6 sur données fictives, sans code de production. Le prototype réel (D-01) est montré en démo 2.
  - Reporter la démonstration jusqu'au prototype réel, soit environ 3 à 8 semaines de travail.
- **Recommandation** : démo 1 sur maquette, le plus tard possible dans la fenêtre (4 ou 5 décembre). C'est le principe « E avant F » appliqué au calendrier du club : les retours arrivent avant la modélisation des données, là où ils coûtent le moins cher.
- **Conséquences** : nouvel ordre : B, maquette, démo 1, puis C et D, design system complet, F1, F2 et démo 2. La phase B est limitée à 2 ou 3 jours. Je peux produire la maquette ici, sous forme de canvas de design partageable avec le club.

#### D-19 : hébergement

- **Problème** : le club souhaite un hébergement gratuit et paiera la maintenance (Q26).
- **Options** : tout en offres gratuites ; gratuit pour le prototype et payant modeste dans l'UE pour la production ; payant dès le prototype.
- **Recommandation** : gratuit pour le prototype et les démos, qui n'utilisent que des données fictives. Pour la production, un hébergement payant modeste dans l'UE, avec sauvegardes, intégré à la maintenance facturée au club.
- **Pourquoi** : le registre EPI doit rester consultable au moins 3 ans après le rebut (RM-14) et contient des données personnelles. Les offres gratuites imposent souvent des limites (mise en veille, suppression des bases inactives, usage non commercial, sauvegardes non garanties, hébergement hors UE), à vérifier offre par offre en phase D.
- **Conséquences** : coût chiffré en phase D. Cette décision ne bloque pas la phase B.
- **Révision du 25/11** : un seul serveur en France, au nom de ton entreprise, partagé par tous les clubs ; une base par club dès qu'un deuxième club signe (O-08, D-31 en phase D). Recommandation retenue.

### Nouvelles règles métier

| ID    | Règle                                                                                                                                                                                                                          | Statut                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| RM-15 | Un ensemble, une dégaine par exemple, garde son identité quand un composant est remplacé. Le remplacement est un événement daté ; le composant retiré est rebuté ou réaffecté, et la date limite de l'ensemble est recalculée. | VALIDÉ (J2)                           |
| RM-16 | La disponibilité d'une désignation se compte en unités prêtables, par site. Le statut de sécurité reste porté par chaque unité.                                                                                                | VALIDÉ (J2)                           |
| RM-17 | Chaque modèle porte une modalité d'emprunt : « sortie officielle », « sortie perso autorisée » ou « non empruntable ». Un emprunt contraire à la modalité est bloqué.                                                          | VALIDÉ (J2), avec « non empruntable » |
| RM-18 | Un emprunt perso exige une participation enregistrée pour l'exercice en cours. Montant et dates d'exercice sont paramétrables, jamais codés.                                                                                   | VALIDÉ                                |
| RM-19 | Un emprunt de sortie officielle est rattaché à une sortie validée. L'emprunteur est son responsable ; la personne qui retire le matériel est tracée si elle diffère.                                                           | VALIDÉ                                |
| RM-20 | La date de retour est facultative. Sans date, une alerte « emprunt long » se déclenche après un délai paramétrable.                                                                                                            | VALIDÉ                                |
| RM-21 | Tout retour est enregistré par un bénévole habilité, par scan, y compris après un emprunt autonome.                                                                                                                            | VALIDÉ                                |
| RM-22 | Alertes d'obsolescence à N-2 et N-1 avant la date limite, horizons paramétrables. L'alerte « stock insuffisant » est retirée.                                                                                                  | VALIDÉ                                |
| RM-23 | La longueur d'une corde est suivie. Une coupe est un événement qui réduit la longueur sans changer l'identité de la corde.                                                                                                     | VALIDÉ                                |
| RM-24 | En V1, tout emprunt est validé par un bénévole habilité. L'emprunt autonome viendra avec les comptes adhérents, réservé aux adhérents autorisés par une permission dédiée.                                                     | VALIDÉ (J2)                           |
| RM-25 | Les titulaires d'un compte reçoivent les notifications de l'application et des emails, selon leur préférence. Tout emprunteur dont l'email est renseigné reçoit les rappels par email, avec ou sans compte.                    | VALIDÉ (J2)                           |

### Questions restantes

| #   | Question                                                                       | Réponse                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q21 | À quoi correspondent les quelque 1 100 unités absentes de la liste d'emprunt ? | Matériel non disponible à l'emprunt ; données fictives pour le prototype                                                                                                                                                                                                                                                                                                                                                                                           |
| Q22 | Quelle est la « liste officielle » de critères de contrôle ?                   | Non disponible, et aucune liste FFCAM trouvée publiquement. Le prototype utilisera les défauts types des [recommandations FFME](https://www.ffme.fr/wp-content/uploads/2019/09/recommandation-epi.pdf), à remplacer plus tard. Les fiches de contrôle des fabricants sont une autre source : [Petzl](https://www.petzl.com/FR/fr/Professionnel/Actu/2021-5-14/Comment-Petzl-accompagne-ses-utilisateurs-dans-le-suivi-de-leurs-EPI) en publie par type de matériel |
| Q23 | Qui saisit un emprunt autonome ?                                               | Comptes adhérents plus tard, emprunt autonome réservé aux adhérents autorisés ; en attendant, le responsable valide chaque emprunt                                                                                                                                                                                                                                                                                                                                 |
| Q24 | Notification de l'application ou SMS ? Rappels aux adhérents ?                 | Notifications de l'application et emails pour les comptes ; email à tout emprunteur dont l'email est renseigné. Sur iPhone, une application web doit être ajoutée à l'écran d'accueil pour recevoir des notifications (iOS 16.4 ou plus, [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/))                                                                                                                                         |
| Q25 | Date cible de la démonstration ?                                               | Reportée au prototype réel, avec l'accord du club (D-18)                                                                                                                                                                                                                                                                                                                                                                                                           |
| Q26 | Qui paie l'hébergement et la maintenance ?                                     | Hébergement idéalement gratuit ; maintenance payée par le club (D-19)                                                                                                                                                                                                                                                                                                                                                                                              |
| Q27 | Dates de l'exercice du club ?                                                  | D'octobre à fin septembre                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## 1. Compréhension du besoin

Le club doit savoir à tout instant, pour chaque pièce de matériel, si elle peut être utilisée, où elle se trouve, qui l'a, ce qu'elle vaut, et pouvoir le prouver.

### Le contexte

- **Client** : un club alpin affilié FFCAM, avec deux sites de stockage et environ 1 500 unités de matériel (voir la mise à jour v1).
- **Prestataire** : ton entreprise. C'est son premier projet client, donc aussi une référence commerciale et une base réutilisable.
- **Matériel** : surtout des EPI (baudriers, cordes, mousquetons, dégaines, casques, systèmes d'assurage), plus du matériel de neige, d'alpinisme, de randonnée et de bivouac (DVA, crampons, piolets, raquettes, tipis). [VALIDÉ]
- **Utilisateurs** : des bénévoles (responsable matériel, encadrants, trésorier), sur leur smartphone personnel, un ordinateur ou une tablette. [VALIDÉ]

### Un cadre réglementaire existe déjà : l'application doit le servir

Le prêt répété d'EPI d'occasion impose au club une fiche de gestion par matériel, conservée trois ans après le rebut ou la sortie du stock ([Code du sport, art. A322-177](https://french-business-law.com/rench-legislation-art/article-a322-177-of-the-french-sports-code)). Son contenu minimal couvre l'identification, la notice, la date d'achat ou de mise en service, la date de rebut prévue, les réparations, les incidents, les composants interchangeables remplacés, l'hygiène et la date effective de rebut ([annexe III-27, traduction](https://french-business-law.com/french-legislation-art/article-annexe-iii-27-of-the-french-sports-code)).

Les recommandations FFME demandent une fiche de vie par équipement ou par lot, un contrôle complet au moins annuel et après tout événement exceptionnel, confié à une personne compétente, identifiée et mandatée ([FFME, recommandations EPI, 2009](https://www.ffme.fr/wp-content/uploads/2019/09/recommandation-epi.pdf)). Après un incident, le registre EPI fait partie des premières vérifications et le gestionnaire EPI est interrogé sur sa méthode ([FFME, questions-réponses sécurité](https://www.ffme.fr/wp-content/uploads/2022/12/RDV-FFME-Q.R-Securite-Responsabilite.pdf)).

- [VALIDÉ] Le Code du sport s'applique au club (RM-14 confirmée). Le club étant affilié FFCAM, les recommandations FFME ne sont qu'indicatives.
- [QUESTION] La note FFCAM sur la gestion des EPI et la liste officielle de contrôle restent à obtenir (Q22). Je n'en tire aucune règle codée en dur.
- **Conséquence** : l'application devient le registre EPI numérique du club. Trois besoins absents du brief en découlent : l'export de la fiche de vie, la traçabilité des composants remplacés et la conservation après rebut.

### Le cœur de valeur

Après un scan, l'application doit répondre en quelques secondes à trois questions :

1. Puis-je utiliser ou prêter cet équipement maintenant ? (sécurité, durée de vie, composants)
2. Où est-il et qui l'a ? (logistique)
3. Que lui est-il arrivé depuis sa mise en service, et qui l'a décidé ? (historique opposable)

Le tableau de bord et la finance se calculent à partir des mêmes données. Ils ajoutent de la valeur, mais ce n'est pas pour eux qu'un club adopte l'outil. [PROPOSITION] Prioriser dans cet ordre.

### Tensions repérées dans le brief

| Tension                                                      | Pourquoi c'est un problème                                                                              | Piste                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| « 4 espaces maximum » et un paramétrage riche                | Utilisateurs, catégories, règles et lieux n'ont pas d'espace                                            | Zone « Paramètres » hors des 4 espaces (D-05) |
| « En maintenance » (logistique) et « Immobilisé » (sécurité) | Deux valeurs proches dans deux dimensions censées être indépendantes                                    | Définir chaque valeur dans un glossaire       |
| Valeur « Réservé »                                           | Aucune fonction de réservation n'est décrite                                                            | Réservation retenue dans la V1 (Q14)          |
| Finance pour le trésorier                                    | Aucun des 3 rôles ne correspond au trésorier ; le tableau de bord montre la valeur du parc aux lecteurs | Permissions fines (D-11)                      |
| N° de série unique                                           | Les mousquetons portent souvent un n° de lot partagé par plusieurs unités                               | Champ lot séparé (D-07)                       |
| Base réutilisable et « pas de besoins hypothétiques »        | Risque de sur-ingénierie                                                                                | Conçu pour être généralisable, pas généralisé |
| Prototype « non jetable » et données fictives                | Une maquette serait jetée                                                                               | Vrai frontend et API simulée (D-01)           |
| État physique « bon, usé, rayé, défectueux »                 | « Rayé » est un type de défaut, pas un niveau d'état                                                    | Échelle d'état et liste de défauts séparées   |
| Événements listés sans « mise en service »                   | La date de première utilisation sert au calcul de la durée de vie                                       | Ajouter l'événement de mise en service        |

## 2. Objectifs du produit

Il y a trois niveaux d'objectifs, à ne pas mélanger : ce que le club gagne, ce que le prototype doit prouver, et ce que la base logicielle doit permettre ensuite.

### Objectifs métier du club

Les indicateurs sont des cibles proposées, à valider avec le client.

| Objectif                                 | Indicateur de succès proposé                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| Aucun EPI hors règle n'est prêté         | Le prêt d'un équipement non utilisable est bloqué, sans exception               |
| Tenir le registre EPI sans double saisie | Fiche de vie exportable pour 100 % des EPI                                      |
| Réduire les pertes                       | Chaque prêt en retard est visible ; chaque équipement a une localisation connue |
| Gagner du temps                          | Un emprunt ou un retour prend moins de 30 secondes après le scan                |
| Anticiper les renouvellements            | Prévision des remplacements par catégorie sur 3 ans                             |
| Connaître la valeur du parc              | Valeur d'achat et valeur nette comptable indicative, par catégorie              |

### Objectifs du prototype (livrable 1)

- Faire comprendre le fonctionnement sans explication.
- Faire réagir le client sur les parcours et les données. C'est la vraie finalité : révéler les besoins manquants avant de figer quoi que ce soit.
- Valider le vocabulaire métier du club (noms des statuts, des catégories, du code couleur).
- Être réutilisable tel quel : composants, design system, contrat d'API, règles métier.

**Critère de sortie proposé** : le client déroule seul les 6 parcours prioritaires (section 3) et produit une liste de retours classée par priorité.

### Objectifs de fondation pour ton entreprise

- Un noyau « gestion d'actifs traçables » réutilisable : équipement, modèle, emplacement, événement, contrôle, prêt.
- Le vocabulaire et les règles propres à l'escalade vivent dans la configuration et les données, pas dans le code.
- Des décisions tracées (ADR) et une documentation à jour, pour reprendre ou décliner le projet.

### Hors périmètre de la V1 [PROPOSITION]

- Fonctions d'IA dans l'application (brief, section 9).
- Multi-club ou SaaS multi-client (voir D-04).
- Mode hors ligne complet (voir D-12).
- Comptabilité légale : l'application n'est pas un logiciel comptable.
- Portail adhérent et encaissement de la participation annuelle. La réservation par les bénévoles entre, elle, dans la V1.
- NFC et RFID : seulement prévus dans le modèle de données.
- Structure d'escalade et prises : hors périmètre (Q13).

## 3. Architecture fonctionnelle recommandée

Je recommande 4 espaces métier, plus une zone Paramètres réservée aux administrateurs, avec le scan QR comme point d'entrée principal sur mobile. [PROPOSITION]

> Schéma « architecture fonctionnelle · 4 espaces, 1 fiche, 1 journal, paramètres » : à voir dans le document en ligne.

Le scan mène directement aux opérations. Toutes les actions écrivent dans le journal, que l'onglet Historique de la fiche relit ; les paramètres alimentent les quatre espaces.

### Écrans par espace

| Espace             | Écrans                                                                                                                                                                                                       | Usage principal            | Appareil             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- | -------------------- |
| Tableau de bord    | Synthèse (indicateurs et alertes) ; échéances à 30, 60 et 90 jours ; répartition par catégorie et par lieu                                                                                                   | Piloter, prioriser         | Ordinateur et mobile |
| Inventaire         | Liste filtrable avec vues enregistrées ; fiche équipement ; création unitaire et en série depuis un modèle ; catalogue des modèles ; import CSV ; impression des étiquettes QR                               | Consulter, créer, corriger | Surtout ordinateur   |
| Opérations         | Scanner ; fiche rapide ; contrôle ; signalement de défaut ; emprunt et retour, unitaires ou en lot ; mouvement ; rebut ; files de travail (contrôles à faire, anomalies ouvertes, prêts en retard) ; journal | Agir vite                  | Mobile d'abord       |
| Finance            | Valeur du parc ; achats et fournisseurs ; amortissements ; prévision de renouvellement ; budget par catégorie                                                                                                | Prévoir, justifier         | Ordinateur           |
| Paramètres (admin) | Utilisateurs et rôles ; catégories, types, sous-types ; fabricants ; règles de durée de vie ; modèles de contrôle ; lieux ; codes couleur ; champs personnalisés ; emprunteurs                               | Configurer                 | Ordinateur           |

### La fiche équipement, écran de référence

Le bandeau du haut affiche toujours les trois dimensions séparément, puis un verdict calculé « Utilisable » ou « Non utilisable » avec sa raison (par exemple : contrôle échu depuis 12 jours).

Onglets proposés : Synthèse, Identification, Caractéristiques, Composition, Sécurité et contrôles, Cycle de vie, Logistique et prêts, Finance (selon les droits), Documents et photos, Historique.

### Parcours clés du prototype [PROPOSITION]

Les parcours 1 à 6 sont prioritaires ; les parcours 7 et 8 peuvent être plus simples.

1. Ouvrir le tableau de bord, cliquer l'alerte « contrôle échu » et arriver sur la liste filtrée.
2. Rechercher un baudrier par critères combinés et lire sa fiche complète.
3. Scanner un QR sur mobile, puis prêter l'équipement à un adhérent avec une date de retour.
4. Enregistrer en lot le retour de 12 dégaines après une sortie.
5. Contrôler un équipement avec une checklist, constater un défaut et l'immobiliser.
6. Décider la remise en service ou le rebut, avec motif, et tout retrouver dans l'historique.
7. Créer 20 baudriers identiques depuis un modèle et imprimer leurs étiquettes.
8. Consulter la valeur du parc et la prévision de renouvellement sur 3 ans.

### Matrice des droits, première version

| Action                                                        | Lecteur      | Éditeur         | Administrateur    |
| ------------------------------------------------------------- | ------------ | --------------- | ----------------- |
| Consulter tableau de bord, inventaire, fiches, disponibilités | Oui          | Oui             | Oui               |
| Voir les prix et la valeur du parc                            | À décider    | À décider       | Oui               |
| Signaler un défaut                                            | Oui, proposé | Oui             | Oui               |
| Créer ou modifier un équipement                               | Non          | Oui             | Oui               |
| Emprunt, retour, mouvement                                    | Non          | Oui             | Oui               |
| Immobiliser                                                   | Non          | Oui             | Oui               |
| Enregistrer un contrôle, remettre en service                  | Non          | Si habilité EPI | Si habilité EPI   |
| Mettre au rebut                                               | Non          | Proposer        | Valider           |
| Achats, amortissements, budget                                | Non          | Non             | Oui, et trésorier |
| Paramétrage, utilisateurs, règles                             | Non          | Non             | Oui               |

- [PROPOSITION] Un lecteur peut signaler un défaut : toute personne qui voit un défaut doit pouvoir le remonter. Cela s'écarte du brief, qui limite le lecteur à la consultation.
- [PROPOSITION] Les droits sont des codes de permission (par exemple `controle.valider`) regroupés en rôles. La compétence EPI est une habilitation datée attachée à la personne, pas un rôle (voir D-11).

### Règles métier préliminaires

| ID    | Règle                                                                                                                                                                                                                                            | Statut                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| RM-01 | État physique, statut de sécurité et disponibilité logistique sont trois champs indépendants.                                                                                                                                                    | VALIDÉ                       |
| RM-02 | « Utilisable » = statut Autorisé, date limite non dépassée, contrôle non échu et tous les composants utilisables. Ce verdict est calculé, jamais saisi.                                                                                          | VALIDÉ                       |
| RM-03 | « Prêtable » = utilisable, disponible et marqué disponible à l'emprunt. Le prêt d'un équipement non prêtable est bloqué. Pour un lot, la règle s'applique en quantités (RM-16).                                                                  | VALIDÉ                       |
| RM-04 | L'automatisme ne peut que restreindre : une échéance fait passer un équipement à « À contrôler », jamais à « Autorisé ». Toute levée de restriction est un acte humain, nominatif et motivé.                                                     | VALIDÉ                       |
| RM-05 | La remise en service après immobilisation exige un contrôle enregistré par une personne habilitée.                                                                                                                                               | VALIDÉ                       |
| RM-06 | Le rebut est un état terminal. Seul un administrateur peut l'annuler, avec motif, et l'annulation est tracée.                                                                                                                                    | VALIDÉ                       |
| RM-07 | Le journal est en ajout seul. Une erreur se corrige par un événement d'annulation qui référence l'original.                                                                                                                                      | VALIDÉ                       |
| RM-08 | Date limite = la plus proche des dates issues des règles applicables. Une donnée manquante rend la date « indéterminée » et déclenche une alerte, jamais une valeur par défaut silencieuse.                                                      | VALIDÉ                       |
| RM-09 | La règle applicable est la plus spécifique : modèle, puis fabricant et type, puis type, puis catégorie. Entre norme et fabricant, la plus contraignante prévaut ([FFME](https://www.ffme.fr/wp-content/uploads/2019/09/recommandation-epi.pdf)). | VALIDÉ                       |
| RM-10 | Le statut d'un ensemble est le plus restrictif de ses composants ; sa date limite est la plus proche des leurs. Pour un lot, les composants viennent de la nomenclature du modèle (D-15).                                                        | VALIDÉ                       |
| RM-11 | Le n° de série est unique par fabricant lorsqu'il est renseigné. Absent, il vaut NULL avec un motif. Le n° de lot est un champ séparé, non unique.                                                                                               | VALIDÉ                       |
| RM-12 | L'identifiant interne est obligatoire, généré et immuable. Le QR du club encode un code court opaque, ni l'identifiant technique ni celui du fabricant.                                                                                          | VALIDÉ                       |
| RM-13 | Durée de vie technique et amortissement comptable sont deux calculs distincts, sans dépendance.                                                                                                                                                  | VALIDÉ                       |
| RM-14 | Aucune suppression physique : une fiche reste consultable au moins 3 ans après le rebut.                                                                                                                                                         | VALIDÉ (hypothèse confirmée) |

Les règles RM-15 à RM-23, issues des réponses du club, sont proposées dans la mise à jour v1.

## 4. Entités métier identifiées

J'identifie une trentaine d'entités en 5 domaines. La décision la plus structurante consiste à séparer le **modèle** (ce que le fabricant vend) de l'**équipement** (l'objet physique que le club possède). [PROPOSITION]

> Schéma « entités métier · 5 domaines autour de l'équipement » : à voir dans le document en ligne.

Les référentiels décrivent et règlent l'équipement, les opérations l'historisent, la finance l'acquiert, et les personnes agissent ou empruntent.

**Mise à jour v1** : le suivi reste à l'unité (D-13 sans objet). S'ajoutent la sortie, la participation annuelle, la modalité d'emprunt et l'unité de compte du modèle, l'email facultatif de l'emprunteur et les préférences de notification. Le modèle complet sera produit en phase C.

### Référentiels (paramétrage)

| Entité                                | Rôle                                                                                  | Remarque                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Fabricant                             | Marque, pays                                                                          | Une ligne par fabricant, pas un texte libre par équipement   |
| Modèle                                | Référence fabricant, type, matériaux, caractéristiques, notice, lien                  | Évite de ressaisir 50 fois les mêmes données (D-06)          |
| Catégorie, type, sous-type            | Taxonomie à 3 niveaux                                                                 | Porte les règles, les checklists et les champs personnalisés |
| Définition de champ personnalisé      | Nom, type, unité, obligatoire, portée                                                 | Les valeurs vivent sur le modèle ou l'équipement (D-10)      |
| Règle de durée de vie                 | Portée, durée max depuis fabrication, de stockage, après première utilisation, source | Versionnée : on sait quelle règle s'appliquait à quelle date |
| Modèle de contrôle, point de contrôle | Checklist et périodicité par type                                                     | Fourni par le gestionnaire EPI du club                       |
| Lieu, emplacement                     | Site, local, armoire, bac                                                             | Hiérarchie simple                                            |
| Code couleur                          | Repère visuel du club                                                                 | Signification inconnue (Q10)                                 |
| Fournisseur                           | Coordonnées, conditions                                                               | Utilisé par la finance                                       |

### Cœur : l'objet physique

| Entité               | Rôle                                                                                    | Remarque                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Équipement           | Unité physique : ID interne, modèle, n° série, n° lot, dates, état courant, emplacement | Porte l'état courant ; l'historique est ailleurs                                            |
| Identifiant physique | QR, NFC ou RFID ; valeur ; actif depuis ; remplacé le                                   | Remplacer une étiquette abîmée sans changer l'ID ; prépare NFC et RFID sans rien construire |
| Composition          | Lien daté entre un ensemble et ses composants                                           | Trace les composants remplacés, comme l'attend la fiche de gestion (D-08)                   |
| Document             | Photo, notice, facture, certificat                                                      | Fichier stocké hors de la base, référencé                                                   |

### Opérations : l'historique

| Entité                       | Rôle                                                                         | Remarque                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| Événement                    | Type, équipement, auteur, date, motif, données                               | Ajout seul : socle de l'historique opposable             |
| Contrôle, résultat par point | Type (routine, approfondi, complet), contrôleur, verdict, prochaine échéance | Le contrôleur doit être habilité                         |
| Anomalie                     | Défaut, gravité, statut (ouverte, traitée), décision                         | A son propre cycle de vie                                |
| Mouvement                    | Emplacement de départ et d'arrivée                                           |                                                          |
| Emprunt, ligne d'emprunt     | Emprunteur, dates, retour effectif, état au retour                           | Un prêt peut couvrir plusieurs équipements (kit, sortie) |
| Réservation                  | Si le besoin est confirmé                                                    | Q14                                                      |
| Mise au rebut                | Date, motif, décideur                                                        | Terminal (RM-06)                                         |

### Personnes et accès

| Entité           | Rôle                                              | Remarque                                    |
| ---------------- | ------------------------------------------------- | ------------------------------------------- |
| Utilisateur      | Compte de connexion                               | Les bénévoles qui utilisent l'appli         |
| Rôle, permission | RBAC                                              | Rôles = paquets de permissions modifiables  |
| Habilitation     | Compétence EPI d'une personne, date, justificatif | Exigée pour valider un contrôle (D-11)      |
| Emprunteur       | Adhérent ou groupe, sans compte                   | Données minimales, mineurs probables (RGPD) |

### Finance

| Entité               | Rôle                                | Remarque                                                |
| -------------------- | ----------------------------------- | ------------------------------------------------------- |
| Achat, ligne d'achat | Fournisseur, date, montant, facture | L'équipement peut être créé depuis une ligne d'achat    |
| Plan d'amortissement | Calculé à la volée en V1            | Pas de table tant que la méthode n'est pas validée (Q8) |
| Budget               | Par catégorie et par exercice       | Q8                                                      |

### Le modèle des statuts

| Dimension                | Valeurs proposées                                                | Nature          | Qui la fait évoluer                                             |
| ------------------------ | ---------------------------------------------------------------- | --------------- | --------------------------------------------------------------- |
| État physique            | Neuf, Bon, Usé, Endommagé, Hors d'usage, et une liste de défauts | Constat         | Éditeur, lors d'un contrôle ou d'un signalement                 |
| Statut de sécurité       | Autorisé, À contrôler, Immobilisé, Rebuté                        | Décision        | Le système peut restreindre ; seule une personne habilitée lève |
| Disponibilité logistique | Disponible, Emprunté, Réservé, En maintenance, Introuvable       | Situation       | Éditeur                                                         |
| Verdict « Utilisable »   | Oui ou Non, avec la raison                                       | Calculé (RM-02) | Personne                                                        |

- [PROPOSITION] Ajouter « Introuvable » : sans cette valeur, l'objectif de réduction des pertes n'est pas mesurable.
- [PROPOSITION] Pas de 4e dimension « cycle de vie » : « non mis en service » se déduit d'une date de première utilisation vide.
- [PROPOSITION] L'état courant est stocké sur l'équipement et l'événement est écrit dans le journal, dans la même transaction. Ce n'est pas de l'event sourcing (D-09).

## 5. Principaux risques de conception

Le risque majeur n'est pas technique : c'est que l'application soit perçue comme garantissant la sécurité d'un EPI, alors qu'elle ne fait qu'enregistrer des décisions humaines.

| #   | Risque                                                                                                                                                  | Impact                                               | Probabilité                      | Mitigation                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | Responsabilité : un « Autorisé » affiché est pris pour une garantie, puis un accident survient                                                          | Très élevé (juridique, réputation de ton entreprise) | Moyenne                          | RM-04 ; chaque statut affiche qui l'a décidé et quand ; règles validées par le gestionnaire EPI ; rôle d'outil précisé dans le contrat, relu par un juriste [QUESTION]                                                                                                         |
| R2  | Statuts ambigus : « disponible » et « utilisable » confondus, des indicateurs différents selon le lecteur                                               | Élevé                                                | Élevée                           | Glossaire unique ; verdicts calculés par des fonctions testées ; définition affichée sur chaque indicateur                                                                                                                                                                     |
| R3  | Composition mal définie : que devient une dégaine dont on change la sangle ?                                                                            | Élevé (refonte du modèle)                            | Élevée                           | Trancher D-08 avant la phase C ; tester le modèle sur 3 cas réels                                                                                                                                                                                                              |
| R4  | Série et lot confondus : la contrainte d'unicité bloque la saisie des mousquetons                                                                       | Moyen                                                | Élevée                           | Champs séparés, unicité par fabricant (D-07)                                                                                                                                                                                                                                   |
| R5  | Reprise du parc existant : application vide, dates inconnues, étiquetage physique long                                                                  | Élevé (adoption)                                     | Élevée                           | Import CSV, création en série, statut « à compléter », chantier d'étiquetage planifié avec le club                                                                                                                                                                             |
| R6  | Charge de saisie : une soixantaine de champs par équipement que personne ne remplit                                                                     | Élevé                                                | Élevée                           | Héritage depuis le modèle ; 6 à 8 champs obligatoires ; taux de complétude affiché                                                                                                                                                                                             |
| R7  | Adoption par des bénévoles : un scan trop lent renvoie au papier                                                                                        | Élevé                                                | Moyenne                          | Parcours mobile centré sur le scan, actions en lot, test sur le terrain avec 2 ou 3 bénévoles                                                                                                                                                                                  |
| R8  | Prototype pris pour un produit fini : le client croit l'application presque prête                                                                       | Moyen (relation, devis)                              | Élevée                           | Bandeau « Démonstration », liste des fonctions simulées, restitution cadrée                                                                                                                                                                                                    |
| R9  | Sur-généralisation pour d'autres secteurs : abstractions inutiles, délais                                                                               | Moyen                                                | Moyenne                          | Généraliser au 2e client, pas avant ; vocabulaire générique limité au noyau                                                                                                                                                                                                    |
| R10 | Marquage physique : étiquettes QR qui s'abîment ou altèrent l'EPI (textile, cordes)                                                                     | Moyen                                                | Moyenne                          | Suivre les notices ; la FFME décrit des modes de marquage par type de matériel ([source](https://www.ffme.fr/wp-content/uploads/2019/09/recommandation-epi.pdf)) ; supports à tester ; identifiant physique remplaçable                                                        |
| R11 | Données personnelles des emprunteurs, adultes d'après Q6                                                                                                | Moyen (RGPD)                                         | Moyenne                          | Minimisation, durée de conservation, hébergement dans l'UE, registre des traitements côté club                                                                                                                                                                                 |
| R12 | Écart avec la comptabilité du club : valeur nette calculée différente des comptes                                                                       | Faible à moyen                                       | Moyenne                          | Libellé « indicatif » ; paramètres validés par le trésorier                                                                                                                                                                                                                    |
| R13 | Pas de réseau dans le local de stockage                                                                                                                 | Moyen                                                | Levée                            | Levé : réseau présent sur tous les sites (Q9)                                                                                                                                                                                                                                  |
| R14 | Pérennité : hébergement, sauvegardes et maintenance pour un club à petit budget                                                                         | Élevé pour ton entreprise                            | Moyenne                          | Modèle économique et contrat de maintenance définis avant le développement réel (Q19, Q26)                                                                                                                                                                                     |
| R15 | Développeur seul : une indisponibilité ou une surcharge bloque tout le projet                                                                           | Élevé                                                | Moyenne                          | Périmètre serré ; tests sur les règles métier ; ADR et documentation à jour ; stack courante, reprenable par un autre développeur TypeScript                                                                                                                                   |
| R16 | Propriété du code : livrer contre un témoignage puis revendre des licences sans cadre écrit                                                             | Élevé pour ton entreprise                            | Moyenne                          | Contrat écrit : tu restes propriétaire du code, le club reçoit un droit d'usage ; témoignage et conditions précisés ; relecture par un juriste [QUESTION]                                                                                                                      |
| R17 | Démonstration du 30 novembre au 6 décembre, incompatible avec le plan complet                                                                           | Élevé (relation client)                              | Levée                            | Levé : démonstration reportée au prototype réel (D-18)                                                                                                                                                                                                                         |
| R18 | Continuité : le registre du club repose sur un seul utilisateur et sur un prestataire unique, ton entreprise                                            | Élevé (registre légal)                               | Moyenne                          | Clause de réversibilité : export complet du registre à tout moment (CSV et PDF) et sortie organisée ; compte administrateur pour le président ; QR contenant le code seul (D-24) ; clause relue par un juriste [QUESTION]                                                      |
| R19 | Surdéveloppement : l'outil dépasse le besoin réel du club et des clubs du comité                                                                        | Élevé (temps, prix de revient)                       | Moyenne                          | Construction limitée au noyau ; règle des deux clubs ; vérification du besoin auprès d'autres clubs (Q33) ; test terrain avec le gestionnaire du matériel                                                                                                                      |
| R20 | Concurrence établie et peu chère : un club déjà équipé n'a pas de raison de changer                                                                     | Élevé (modèle économique)                            | Moyenne                          | Positionnement sur l'adéquation aux pratiques, vérifié auprès d'autres clubs (Q33) ; import simple du registre existant ; pas de guerre des prix                                                                                                                               |
| R21 | Sous-traitance des données : en hébergeant les données des emprunteurs pour les clubs, ton entreprise devient en principe sous-traitant au sens du RGPD | Moyen (conformité, contrat)                          | Élevée dès la mise en production | Contrat conforme à l'article 28 du RGPD avec chaque club, à partir des clauses types de la CNIL ([source](https://www.cnil.fr/fr/clauses-contractuelles-types-entre-responsable-de-traitement-et-sous-traitant)) ; hébergement en France ; relecture par un juriste [QUESTION] |

## 6. Choix techniques envisageables

Je recommande un monolithe modulaire avec PostgreSQL, et un prototype qui est déjà le vrai frontend, branché sur une API simulée. Le langage doit suivre tes compétences plutôt que la mode. [PROPOSITION]

### Nature du prototype

| Option                                                   | Pour                                                                                                | Contre                                                                   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A. Maquette cliquable (Figma)                            | Rapide, sans code                                                                                   | Jetable, contraire au brief ; pas de scan réel ni de vraies interactions |
| B. Vrai frontend et API simulée selon un contrat OpenAPI | Réutilisé tel quel ; passer au vrai backend = couper la simulation ; scan QR réellement fonctionnel | Contrat d'API à esquisser tôt, donc à faire évoluer                      |
| C. Application complète minimale                         | Rien de simulé                                                                                      | Trop tôt : on fige la base avant que le client ait réagi                 |

**Recommandation : B.** Un outil comme MSW (Mock Service Worker) intercepte les appels HTTP dans le navigateur : le code du frontend est identique en démonstration et en production. Les données fictives vivent dans des fichiers séparés. Un bandeau « Démonstration » et une liste des fonctions simulées évitent toute confusion (R8).

### Trois stacks cohérentes

| Critère        | Option 1 : TypeScript de bout en bout                           | Option 2 : Django et React                                                                                              | Option 3 : Next.js full-stack                                 |
| -------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Frontend       | React et Vite, en PWA                                           | React et Vite, en PWA                                                                                                   | Next.js (React)                                               |
| Backend        | NestJS ou Fastify, un module par domaine                        | Django et Django REST Framework                                                                                         | Route handlers et server actions                              |
| Migrations     | Drizzle ou Prisma, versionnées                                  | Migrations Django natives                                                                                               | Drizzle ou Prisma                                             |
| Points forts   | Un seul langage ; types et contrat partagés entre front et back | Back-office Django gratuit pour les paramètres ; permissions intégrées ; Python utile pour de futurs modèles prédictifs | Démarrage le plus rapide ; un seul déploiement                |
| Points faibles | Plus de code d'infrastructure à écrire                          | Deux langages ; typage moins partagé                                                                                    | Frontière front et back floue ; logique métier vite dispersée |
| Adaptée si     | Tu es à l'aise en TypeScript                                    | Tu es plus à l'aise en Python                                                                                           | Le délai prime sur la séparation des responsabilités          |

**Recommandation** (D-03, retenue) : option 1, TypeScript de bout en bout. L'option 3 est viable mais va contre l'exigence de séparation des responsabilités.

### Socle commun, quelle que soit l'option

| Sujet            | Proposition                                                                                        | Justification                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Base de données  | PostgreSQL                                                                                         | Unicité partielle (si non nul), JSONB, transactions, vues                             |
| Architecture     | Monolithe modulaire : inventaire, opérations, finance, référentiels, accès                         | Pas de microservices pour une dizaine d'utilisateurs ; modules extractibles plus tard |
| Règles métier    | Fonctions pures dans un module « domaine » sans dépendance au framework                            | Testables seules ; partagées avec le prototype en option 1                            |
| API              | REST décrite en OpenAPI                                                                            | Contrat lisible, simulable, clients typés générés                                     |
| Authentification | Email et mot de passe haché (argon2) ou lien magique ; sessions côté serveur                       | Simple pour des bénévoles ; pas de fournisseur tiers imposé                           |
| Autorisations    | RBAC par codes de permission, vérifiés côté serveur                                                | Ajouter une permission ne touche pas l'interface                                      |
| Fichiers         | Stockage objet compatible S3, hébergé dans l'UE ; photos compressées                               | Base et fichiers séparés, sauvegardés séparément                                      |
| QR               | Génération côté serveur (planches d'étiquettes PDF) ; lecture par la caméra du navigateur          | Aucun matériel spécifique                                                             |
| Mobile           | PWA responsive, installable                                                                        | Pas d'application native à publier                                                    |
| Hébergement      | Fournisseur français ou européen (par exemple Scaleway, OVHcloud, Clever Cloud)                    | RGPD, coût faible ; offre à arbitrer (D-19)                                           |
| Environnements   | Local, recette (démonstration client), production                                                  | La démo ne touche jamais la production                                                |
| Tests            | Unitaires sur les règles métier en priorité ; intégration de l'API ; Playwright sur les 6 parcours | Le risque est dans les règles, pas dans l'affichage                                   |
| Conventions      | Code en anglais, interface en français, glossaire de correspondance                                | Conventions du langage ; noyau réutilisable                                           |
| Documentation    | Docs dans le dépôt ; décisions au format ADR, index dans DECISIONS.md                              | Versionnées avec le code                                                              |

## 7. Informations manquantes

Les questions Q1 à Q20 ont reçu une réponse le 24 novembre 2026, reportée dans la dernière colonne. Les questions restantes, Q21 à Q27, sont dans la mise à jour v1.

### Bloquantes pour les phases B et C

| #   | Question au client                                                                                                 | Pourquoi                                    | Bloque | Réponse                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Fédération d'affiliation (FFME, FFCAM, autre) ? Le club a-t-il un gestionnaire EPI formé ?                         | Cadre de contrôle et interlocuteur sécurité | B, C   | FFCAM                                                                                                                                    |
| Q2  | Volume du parc par catégorie (ordre de grandeur) et outil actuel (registre papier, tableur, logiciel) ?            | Reprise des données, import                 | C      | Excel tenu à la main ; une cinquantaine de désignations, environ 1 500 unités                                                            |
| Q3  | Suivi à l'unité ou par lot (mousquetons, dégaines) ? Les fiches de vie actuelles sont-elles par lot ?              | Modèle d'identification                     | C      | Par lot                                                                                                                                  |
| Q4  | Une dégaine est-elle gérée comme un tout ou comme 3 pièces ? Remplace-t-on une sangle en gardant la dégaine ?      | Composition et identité                     | C      | En 3 pièces ; on remplace la sangle ou la dégaine abîmée                                                                                 |
| Q5  | Procédure de contrôle actuelle : qui, quand, avec quelle checklist ? Un contrôle au retour de prêt ?               | Contrôles, droits                           | B, C   | Personnes habilitées par le club ; chaque année ; critères d'une liste officielle                                                        |
| Q6  | Qui emprunte (adhérents, encadrants, groupes, scolaires) et comment (prêt individuel, kit, sortie) ? Une caution ? | Emprunts, données personnelles              | B, C   | Adhérents et encadrants majeurs ; pas de scolaires ; sorties officielles ou perso (page d'emprunt)                                       |
| Q7  | Les emprunteurs ont-ils un compte, ou seuls les bénévoles se connectent-ils ?                                      | Utilisateurs et emprunteurs, RGPD           | B, C   | Bénévoles seulement ; emprunt saisi par un habilité ou autonome ; retour toujours scanné par le responsable ; date de retour facultative |
| Q8  | Le club amortit-il son matériel ? Avec quel logiciel ou quel expert-comptable ?                                    | Utilité réelle de l'espace finance          | B, C   | Non ; trésorier bénévole sur le logiciel fédéral, sans expert-comptable                                                                  |

### Importantes pour les phases B à E

| #   | Question au client                                                                        | Pourquoi                   | Réponse                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Q9  | Nombre de sites et de locaux ; réseau mobile ou wifi sur place ?                          | Lieux, mode hors ligne     | Deux sites (Louis Blanc, Aplemont) ; réseau partout                                                                      |
| Q10 | Que signifie le code couleur du club (année de mise en service, taille, autre) ?          | Modèle de données          | Inconnu pour l'instant                                                                                                   |
| Q11 | Faut-il gérer les tailles (baudriers, casques, chaussons) ?                               | Attributs, alerte de stock | Surtout la longueur des cordes ; statistiques d'emprunt souhaitées                                                       |
| Q12 | Seuils de « stock insuffisant » : par type, par taille, par lieu ?                        | Alertes                    | Pas de seuil ; alertes d'obsolescence à N-2 et N-1                                                                       |
| Q13 | Matériel hors EPI et consommables dans le périmètre ? Structure et prises ?               | Périmètre                  | Tout le matériel de la liste d'emprunt du club                                                                           |
| Q14 | Besoin de réservation (valeur « Réservé ») ?                                              | Fonction non décrite       | Oui ; droit de réserver paramétrable par l'administrateur                                                                |
| Q15 | Notifications attendues (rappel de retour, échéance de contrôle) ? Par email ?            | Fonctions, infrastructure  | Email et téléphone, selon la préférence de chaque utilisateur                                                            |
| Q16 | Appareils utilisés (smartphones personnels, tablette du club) ? Imprimante d'étiquettes ? | Design, étiquetage         | Smartphones personnels, ordinateur, tablette, imprimante ; pas d'imprimante d'étiquettes                                 |
| Q17 | Budget, date de la démonstration, et qui maintiendra l'application ?                      | Planning, hébergement      | Budget du club ; achat possible d'une imprimante d'étiquettes, de NFC ou de RFID ; démo quand la maquette sera finalisée |

### Questions pour toi

| #   | Question                                                                                            | Pourquoi            | Réponse                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Q18 | Quelle stack maîtrises-tu le mieux ?                                                                | D-03                | Option 1, TypeScript                                                                                             |
| Q19 | Quel modèle économique vises-tu (forfait, abonnement, licence et maintenance) ?                     | D-04, R14           | Livraison contre un témoignage ; licences revendues à d'autres clubs ; socle réutilisé pour d'autres entreprises |
| Q20 | Travailles-tu seul sur ce projet, ou une autre personne peut-elle relire le code et les décisions ? | Organisation, revue | Seul                                                                                                             |

## 8. Décisions nécessitant ton arbitrage

Les douze décisions sont tranchées : toutes mes recommandations sont retenues, et D-03 est fixée sur l'option 1. D-08 est amendée par D-15, à arbitrer dans la mise à jour v1.

| ID   | Décision                                | Ma recommandation                                              | À trancher avant | Ton arbitrage              |
| ---- | --------------------------------------- | -------------------------------------------------------------- | ---------------- | -------------------------- |
| D-01 | Nature du prototype                     | Vrai frontend et API simulée                                   | Phase B          | **Recommandation retenue** |
| D-02 | Périmètre du prototype                  | Parcours 1 à 6 complets, 7 et 8 simplifiés                     | Phase B          | **Recommandation retenue** |
| D-03 | Stack technique                         | Option 1 ou 2 selon tes compétences                            | Phase D          | **Option 1**               |
| D-04 | Mono-client ou multi-client             | Une instance et une base par client                            | Phase D          | **Recommandation retenue** |
| D-05 | Zone Paramètres hors des 4 espaces      | Oui, réservée aux administrateurs                              | Phase B          | **Recommandation retenue** |
| D-06 | Modèle catalogue séparé de l'équipement | Oui, avec héritage et surcharge                                | Phase C          | **Recommandation retenue** |
| D-07 | N° de série et n° de lot                | Unicité par fabricant et champ lot séparé                      | Phase C          | **Recommandation retenue** |
| D-08 | Composition des équipements             | Auto-référence datée, 1 niveau, identité portée par l'ensemble | Phase C          | **Recommandation retenue** |
| D-09 | Persistance des statuts                 | État courant et journal dans la même transaction               | Phase C          | **Recommandation retenue** |
| D-10 | Champs personnalisés                    | JSONB et table de définitions                                  | Phase C          | **Recommandation retenue** |
| D-11 | Droits finance et habilitation EPI      | Permissions fines et habilitation individuelle                 | Phase B          | **Recommandation retenue** |
| D-12 | Mode hors ligne                         | En ligne en V1, à réévaluer après le test terrain              | Phase D          | **Recommandation retenue** |

### D-01 : nature du prototype

- **Problème** : le prototype doit être montré vite, mais réutilisé ensuite.
- **Options** : maquette, vrai frontend avec API simulée, application minimale complète (comparaison en section 6).
- **Recommandation** : vrai frontend avec API simulée.
- **Conséquences** : un contrat d'API v0 dès la phase D ; un effort initial supérieur à une maquette, récupéré au développement réel.

### D-02 : périmètre du prototype

- **Problème** : tout montrer allonge le prototype ; trop peu empêche le client de se projeter.
- **Options** : tous les écrans ; parcours 1 à 6 ; parcours 1 à 8.
- **Recommandation** : parcours 1 à 6 complets, 7 et 8 simplifiés, finance en lecture seule.
- **Conséquences** : les écrans hors parcours apparaissent comme « à venir », ce qui cadre aussi les attentes du client (R8).

### D-03 : stack technique

- **Problème** : le choix est quasi irréversible après la phase F.
- **Options** : TypeScript de bout en bout, Django et React, Next.js full-stack (section 6).
- **Recommandation** : celle des options 1 et 2 que tu maîtrises le mieux ; à défaut, l'option 1.
- **Conséquences** : détermine l'organisation du dépôt, les outils de test et la reprise par un autre développeur.

### D-04 : mono-client ou multi-client

- **Problème** : l'application doit pouvoir servir d'autres clients.
- **Options** : une instance et une base par client (isolation forte, simple, coût d'hébergement par client) ; une instance partagée avec un identifiant d'organisation partout (mutualisation, mais complexité et risque de fuite entre clients dès le premier jour).
- **Recommandation** : une instance par client.
- **Conséquences** : déploiement automatisé à prévoir dès le 2e client. Passer plus tard au multi-client demandera une migration, coûteuse mais différée et éventuellement inutile.

### D-05 : zone Paramètres

- **Problème** : le brief limite à 4 espaces, mais le paramétrage n'a pas de place.
- **Options** : intégrer les paramètres dans chaque espace ; zone dédiée accessible par le menu utilisateur.
- **Recommandation** : zone dédiée, réservée aux administrateurs.
- **Conséquences** : les 4 espaces métier restent épurés pour les utilisateurs quotidiens.

### D-06 : modèle catalogue

- **Problème** : marque, référence, matériaux, notice et durée de vie sont identiques pour 50 baudriers du même modèle.
- **Options** : tout porter par l'équipement ; une entité Modèle dont l'équipement hérite, avec surcharge possible.
- **Recommandation** : entité Modèle.
- **Conséquences** : création en série, règles par modèle, saisie fortement réduite (R6) ; un écran de catalogue en plus.

### D-07 : n° de série et n° de lot

- **Problème** : deux fabricants peuvent utiliser le même numéro, et un lot couvre plusieurs unités.
- **Options** : unicité globale du n° de série ; unicité par fabricant avec un champ lot séparé.
- **Recommandation** : unicité par fabricant, champ lot séparé, motif d'absence explicite (non fourni, illisible, à saisir).
- **Conséquences** : un index unique partiel sur fabricant et n° de série non nul.

### D-08 : composition

- **Problème** : une dégaine compte 2 mousquetons et 1 sangle ; que devient-elle si l'on change la sangle ?
- **Options** : composant = équipement rattaché à un parent, avec événements d'assemblage ; table de composants distincte, non prêtables seuls ; pas de composition, la dégaine est une unité.
- **Recommandation** : la première, limitée à 1 niveau en V1. L'ensemble garde son identité quand un composant change, et le remplacement est tracé.
- **Conséquences** : statut et date limite de l'ensemble calculés depuis les composants (RM-10) ; le prêt porte sur l'ensemble. Dépend de la réponse à Q4.

### D-09 : persistance des statuts

- **Problème** : l'état courant doit être rapide à lire, et l'historique ne doit jamais être écrasé.
- **Options** : champs modifiés sans historique (exclu par le brief) ; état courant et journal écrits dans la même transaction ; event sourcing complet.
- **Recommandation** : état courant et journal, plus un statut effectif calculé (vue SQL) qui tient compte des échéances.
- **Conséquences** : toute modification passe par un service métier, jamais par une mise à jour directe. L'event sourcing est écarté comme sur-ingénierie.

### D-10 : champs personnalisés

- **Problème** : les caractéristiques varient fortement selon le type (longueur d'une corde, taille d'un baudrier, résistance d'un mousqueton).
- **Options** : colonnes fixes ; table attribut-valeur (EAV) ; colonne JSONB validée par une table de définitions.
- **Recommandation** : JSONB et définitions (type, unité, obligatoire, portée).
- **Conséquences** : validation côté serveur selon les définitions ; filtres possibles via un index GIN ; colonnes fixes réservées aux champs structurants (dates, statuts, série).

### D-11 : droits finance et habilitation EPI

- **Problème** : le trésorier n'entre dans aucun rôle, et la compétence EPI est individuelle.
- **Options** : ajouter des rôles (Trésorier, Contrôleur) ; permissions fines plus habilitation attachée à la personne.
- **Recommandation** : permissions fines regroupées en rôles, et une habilitation EPI datée exigée pour valider un contrôle.
- **Conséquences** : la vérification côté serveur combine permission et habilitation ; la matrice des droits devient paramétrable.

### D-12 : mode hors ligne

- **Problème** : le local de stockage n'a peut-être pas de réseau.
- **Options** : application en ligne ; hors ligne complet (synchronisation, gestion des conflits).
- **Recommandation** : en ligne en V1, après avoir mesuré le réseau sur place (Q9).
- **Conséquences** : un hors ligne ajouté plus tard coûte cher, mais peut se limiter aux scans et aux retours mis en file d'attente.

## Plan de travail

Neuf étapes et six jalons de validation. L'entretien client placé avant la modélisation est le temps le plus rentable du projet, car les questions bloquantes portent toutes sur le modèle de données.

> Schéma « plan de travail · 9 étapes, 6 jalons » : à voir dans le document en ligne.

C et D avancent en parallèle et convergent vers J3. F1 se termine par une revue interne, avant la démonstration au client en fin de F2.

### Étapes, livrables et jalons

Effort indicatif pour un développeur seul, à calibrer : S = 1 jour ou moins, M = 2 à 4 jours, L = 5 à 10 jours.

| Étape                         | Contenu                                                                                                                                              | Livrables (dossier /docs)                             | Effort | Jalon                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------ | --------------------------------------------------------------- |
| 0. Arbitrage du cadrage       | Tu tranches D-01, D-02, D-05, D-11 et tu réponds à Q18-Q20                                                                                           | Cadrage v0 validé ; 01-cadrage, DECISIONS.md          | S      | J0 : cadrage validé par toi                                     |
| A2. Entretien client          | Guide d'entretien ; 1 h avec le gestionnaire EPI et le trésorier ; collecte du registre actuel, des notices, d'un export tableur, de photos du local | Compte rendu ; cadrage v1                             | S      | J1 : réponses aux questions Q1 à Q8                             |
| B. Architecture fonctionnelle | Glossaire ; définition de chaque indicateur ; inventaire des écrans ; parcours détaillés ; règles métier v1 ; matrice des droits                     | 02-fonctionnel, 06-regles-metier                      | M      | J2 : fonctionnel validé par toi, glossaire validé par le client |
| C. Données                    | MCD, MLD, dictionnaire, contraintes, index, historisation, plan de migrations ; jeu de données fictives construit par scénarios                      | 04-database, DATA_DICTIONARY.md                       | M à L  | J3 : modèle validé (D-06 à D-10)                                |
| D. Architecture technique     | Stack ; organisation du dépôt et des modules ; contrat OpenAPI v0 des parcours ; sécurité ; environnements ; stratégie de tests ; ADR                | 03-architecture, 07-tests, ARCHITECTURE.md, README.md | M      | J3, en parallèle de C                                           |
| E. Design system et UX        | Couleurs, typographie, espacements ; composants et leurs états ; maquettes basse fidélité des écrans clés, avant tout code                           | 05-design-system                                      | M      | J4 : maquettes validées par toi                                 |
| F1. Prototype, itération 1    | Socle frontend et API simulée ; parcours 3, 4 et 5 sur mobile                                                                                        | Prototype F1 ; CHANGELOG.md                           | L      | Revue interne : montrable ou non                                |
| F2. Prototype, itération 2    | Parcours 1, 2 et 6, puis 7 et 8 ; bandeau « Démonstration » ; liste des fonctions simulées                                                           | Prototype démontrable                                 | L      | J5 : démo client et retours classés                             |
| G. Préparation de la suite    | Backlog issu des retours ; points de connexion au backend ; feuille de route V1 ; éléments de devis                                                  | ROADMAP.md, 08-decisions                              | S à M  | Décision de lancer la V1 avec le client                         |

### Pourquoi cet ordre

- **Entretien avant la phase C** : les 8 questions bloquantes portent sur le modèle de données, l'élément le plus coûteux à corriger après coup.
- **B avant C** : on modélise ce que les écrans et les règles exigent, pas l'inverse.
- **C et D en parallèle** : PostgreSQL est retenu dans toutes les options, donc la stack ne change pas le modèle ; le contrat d'API en découle.
- **E avant F** : corriger une maquette sur papier coûte des heures, corriger du code coûte des jours.
- **F en deux itérations** : le cœur opérationnel mobile porte le principal risque d'adoption (R7) ; on le valide avant de construire le reste.
- **G avant tout backend réel** : les retours du client décident de ce qui sera réellement développé.

### Prochaine étape si tu valides

J0 et J1 sont atteints : D-01 à D-17 sont tranchées et le club a répondu à toutes les questions. D-18 reporte la démonstration au prototype réel : le plan ci-dessus reste valable tel quel. La phase B, validée au jalon J2 le 24 novembre 2026, est rédigée dans un document dédié : [Phase B — Architecture fonctionnelle](02-fonctionnel.md).

Phases C et D, à valider ensemble au jalon J3 : [Phase C — Modèle de données](03-modele-donnees.md) et [Phase D — Architecture technique](04-architecture-technique.md). Les règles métier à jour sont tenues dans le document de phase B.

**Mise à jour v2** : les entretiens avec 3 à 5 clubs du comité auront lieu après l'adoption par le club pilote, avec le [guide d'entretien](https://claude.ai/artifact/3g9ZYZp1Umrbu4FtJiPRVm). Le 26/11, D-25 à D-29 et D-31 ont été retenues et Q28, Q31 et Q32 ont reçu une réponse. RM-32 a été retenue le même jour : le jalon J3 est atteint. La phase E se fera ensuite dans Claude Design, sur le seul périmètre du noyau.

## Sources

- [Code du sport, art. A322-177 (traduction)](https://french-business-law.com/rench-legislation-art/article-a322-177-of-the-french-sports-code), consulté le 24 novembre 2026
- [Code du sport, annexe III-27 (traduction)](https://french-business-law.com/french-legislation-art/article-annexe-iii-27-of-the-french-sports-code), consulté le 24 novembre 2026
- [FFME, recommandations fédérales EPI (janvier 2009)](https://www.ffme.fr/wp-content/uploads/2019/09/recommandation-epi.pdf)
- [FFME, questions-réponses sécurité et responsabilité](https://www.ffme.fr/wp-content/uploads/2022/12/RDV-FFME-Q.R-Securite-Responsabilite.pdf)
- À vérifier sur Légifrance : textes officiels en français des deux articles du Code du sport.

- [FFCAM, recommandations sur l'organisation des activités dans les associations affiliées (2018)](https://forum.camptocamp.org/uploads/default/original/2X/c/c134c5e17cfe587589d6f67fd1be35501cc3ef68.pdf), copie hébergée par un forum tiers
- [Can I use : Web NFC](https://caniuse.com/webnfc), consulté le 24 novembre 2026
- Page « Emprunt de matériel au club » du site du club (16 novembre 2026), transmise par toi

- [WebKit, Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [Petzl, suivi des EPI et fiches de contrôle](https://www.petzl.com/FR/fr/Professionnel/Actu/2021-5-14/Comment-Petzl-accompagne-ses-utilisateurs-dans-le-suivi-de-leurs-EPI)

- [EPI Tranquille, formules et fonctions](https://epitranquille.com/), consulté le 25/11/2026
- [Intraclub, logiciel de gestion de club d'escalade](https://intraclub.fr/sports/escalade), consulté le 25/11/2026
- [CNIL, clauses contractuelles types entre responsable de traitement et sous-traitant](https://www.cnil.fr/fr/clauses-contractuelles-types-entre-responsable-de-traitement-et-sous-traitant)
