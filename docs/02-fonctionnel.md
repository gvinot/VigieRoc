# Phase B — Architecture fonctionnelle

> Copie du document de référence « Phase B, architecture fonctionnelle », révision 159, exportée le 25 décembre 2026. Source : [document en ligne](https://claude.ai/artifact/JszQZQmrCkyfycnFLnQ9ih). Les schémas restent dans le document en ligne.

25 novembre 2026 · @Guillaume

Ce document décrit ce que l'application fait, écran par écran et règle par règle, sans préjuger de la technique. Il prend appui sur le [cadrage v1](01-cadrage.md) et se valide au jalon J2.

## Statut et lecture

Jalon J2 atteint le 24 novembre 2026 : tous les points de la section 10 sont validés, avec une précision sur le cumul des rôles (section 7).

**Mise à jour du 25/11** : seul le noyau défini dans le [cadrage v2](01-cadrage.md) est construit. Ce document reste la référence fonctionnelle complète, y compris pour les fonctions reportées.

Ce document deviendra `docs/02-fonctionnel` et `docs/06-regles-metier` dans le dépôt. Les propositions qui comptent le plus :

1. **Dix parcours** (P1 à P10) au lieu de huit : la sortie officielle se décline en réservation (P3) et en remise du matériel (P4).
2. **Réservation par quantité** de type, par site et par période. Les unités ne sont affectées qu'au moment de la remise.
3. **Modalité d'emprunt portée par le type**, c'est-à-dire la « désignation » du club, et ajustable par modèle.
4. **Un équipement neuf démarre « À contrôler »** et n'est autorisé qu'après un contrôle de mise en service.
5. **Un rôle prédéfini « Trésorier »** pour l'accès à la finance ; les lecteurs ne voient ni prix ni données personnelles.

## 1. Glossaire

Chaque terme a un seul sens dans l'interface, la documentation et le code. Le glossaire doit être relu par le club, car il fixe les mots affichés à l'écran.

### Objets

| Terme                  | Définition                                                                                                                                                                                                                                                                  | À ne pas confondre avec    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Équipement             | Objet physique du club, suivi à l'unité, avec un identifiant interne et une fiche de vie                                                                                                                                                                                    | Modèle                     |
| Ensemble, composant    | Un ensemble est un équipement composé d'autres équipements, ses composants. Exemple : une dégaine compte 2 mousquetons et 1 sangle. Un composant appartient à un seul ensemble à la fois                                                                                    | —                          |
| Modèle                 | Référence commerciale d'un fabricant. Porte les caractéristiques communes, la notice, la composition type et la règle de durée de vie                                                                                                                                       | Type                       |
| Type                   | Famille d'équipement telle que le club la nomme (baudrier, corde à simple, DVA) ; c'est la « désignation » du fichier Excel. Porte la modalité d'emprunt et la checklist de contrôle                                                                                        | Modèle                     |
| Catégorie, sous-type   | Niveau au-dessus du type (par exemple « neige et avalanche ») et niveau facultatif en dessous                                                                                                                                                                               | Type                       |
| Site, emplacement      | Le site est un lieu de stockage et de prêt (six sites, dont Louis Blanc et Aplemont) ; un équipement sans site sert sur l'ensemble des sites. L'emplacement, facultatif, est une position dans un site (armoire, coffre, malle). Chaque lieu peut avoir une couleur (03/12) | —                          |
| Identifiant interne    | Code unique, généré, jamais modifié ; format fixé en phase C                                                                                                                                                                                                                | N° de série                |
| QR du club             | Étiquette qui encode le code court de l'équipement ; indépendante du QR du fabricant                                                                                                                                                                                        | QR fabricant               |
| N° de série, n° de lot | Numéros du fabricant. Le n° de série est unique par fabricant ; le n° de lot peut être partagé par plusieurs unités                                                                                                                                                         | Identifiant interne        |
| Fiche de vie           | Histoire complète d'un équipement : identification, contrôles, incidents, composants remplacés, emprunts, rebut. Exportable                                                                                                                                                 | Fiche équipement (l'écran) |
| Registre EPI           | Ensemble des fiches de vie des EPI et des notices des fabricants                                                                                                                                                                                                            | Inventaire                 |

### États et verdicts

| Terme                 | Définition                                                                                              | À ne pas confondre avec |
| --------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------- |
| État physique         | Constat sur l'objet : neuf, bon, usé, endommagé, hors d'usage, plus une liste de défauts                | Statut de sécurité      |
| Statut de sécurité    | Décision sur l'usage : autorisé, à contrôler, immobilisé, rebuté                                        | État physique           |
| Disponibilité         | Situation logistique : disponible, réservé, emprunté, en maintenance, introuvable                       | Prêtable                |
| Utilisable            | Verdict calculé : autorisé, date limite non dépassée, contrôle non échu, composants utilisables (RM-02) | Disponible              |
| Prêtable              | Verdict calculé : utilisable, disponible et empruntable selon sa modalité (RM-03)                       | Utilisable              |
| Date limite           | Date au-delà de laquelle l'équipement ne doit plus servir, calculée par les règles de durée de vie      | Échéance de contrôle    |
| Échéance de contrôle  | Date du prochain contrôle périodique                                                                    | Date limite             |
| Obsolescence N-2, N-1 | Date limite atteinte dans 13 à 24 mois (N-2) ou dans 12 mois ou moins (N-1) ; horizons paramétrables    | Date limite dépassée    |

### Opérations

| Terme                             | Définition                                                                                      | À ne pas confondre avec |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------- |
| Contrôle périodique               | Vérification complète, annuelle, par une personne habilitée, selon la checklist du type         | Contrôle de routine     |
| Contrôle ponctuel                 | Vérification hors calendrier : mise en service, après une anomalie, après une réparation        | Contrôle périodique     |
| Contrôle de routine               | Vérification par l'utilisateur avant et après usage. Non enregistrée dans l'application         | —                       |
| Anomalie                          | Défaut signalé sur un équipement, ouvert jusqu'à une décision                                   | Immobilisation          |
| Immobilisation, remise en service | Passage au statut « immobilisé » ; retour au statut « autorisé » après un contrôle conforme     | —                       |
| Mise en service                   | Première utilisation ; sa date déclenche les durées « après première utilisation »              | Achat                   |
| Rebut                             | Décision définitive de retrait ; la fiche reste consultable au moins 3 ans                      | Immobilisation          |
| Sortie officielle                 | Sortie à l'agenda du club, validée par le président, avec un responsable de sortie              | Sortie perso            |
| Emprunt                           | Remise d'équipements à un emprunteur, pour une sortie officielle ou une sortie perso            | Réservation             |
| Réservation                       | Engagement de quantités d'un type, sur un site, pour une période                                | Emprunt                 |
| Participation annuelle            | Contribution d'un adhérent qui l'autorise à emprunter pour ses sorties perso pendant l'exercice | Cotisation              |
| Exercice                          | Période du 1er octobre au 30 septembre                                                          | Année civile            |

### Personnes

| Terme                 | Définition                                                                                  | À ne pas confondre avec |
| --------------------- | ------------------------------------------------------------------------------------------- | ----------------------- |
| Utilisateur           | Bénévole qui a un compte dans l'application                                                 | Emprunteur              |
| Emprunteur            | Adhérent ou encadrant majeur qui emprunte ; sans compte en V1                               | Utilisateur             |
| Responsable de sortie | Emprunteur de tout le matériel d'une sortie officielle                                      | Personne qui retire     |
| Personne qui retire   | Personne qui vient chercher le matériel à la place du responsable                           | Responsable de sortie   |
| Habilitation EPI      | Compétence datée d'une personne, exigée pour enregistrer un contrôle ou remettre en service | Rôle                    |

## 2. Espaces, navigation et écrans

L'application compte 38 écrans répartis en 4 espaces métier, plus les paramètres. Depuis le 25 novembre, le prototype s'en tient au noyau du cadrage v2 : 13 écrans complets et 12 simplifiés ; les 13 autres restent conçus mais ne sont pas construits.

### Navigation

- **Mobile** : une barre en bas avec Accueil (le tableau de bord), Inventaire, un bouton central Scanner, Opérations et Plus (Finance, Paramètres, Profil). Le scan est toujours à un pouce.
- **Saisie en cours** : la barre du bas est masquée pendant une saisie (emprunt, retour, contrôle, traitement d'anomalie) pour laisser la place au bouton principal ; on en sort par Retour. Si un scan ou une réponse devait être perdu, l'application demande confirmation (validé le 02/12).
- **Ordinateur** : un menu latéral avec les 4 espaces, une recherche globale (identifiant, n° de série, nom) dans l'en-tête, et les paramètres et le profil dans le menu utilisateur.
- **Droits** : un écran ou une action sans permission n'apparaît pas, plutôt que d'être affiché puis refusé.

### Inventaire des écrans

Colonne Prototype : C = complet, S = simplifié ou en lecture seule, — = hors prototype. Mises à jour des 25 et 26/11 : l'import passe en complet, cinq écrans sortent du prototype (TDB-03, INV-04, FIN-01, FIN-03, NOT-01) et les paramètres du club (PAR-09) entrent en version simplifiée pour la durée de conservation des emprunteurs. Modifiés le 05/12, après la démonstration au club : OPS-03 rend la date de retour obligatoire au prêt perso et ajoute un lieu de retour facultatif, au prêt comme à la remise d'une sortie officielle ; OPS-07 ajoute « Tout conforme », la date du contrôle et les photos d'un point non conforme (P5, P4, P7) ; OPS-11 présente ses files en onglets ; INV-01 ajoute un tri, un filtre Emprunteur et l'échéance « Emprunt en retard » ; INV-07 laisse choisir la taille du QR et imprime le nom du club. Modifiés le 06/12 [VALIDÉ le 06/12] : tout écran qui n'est pas une racine de la barre du bas a un bouton Retour dans l'en-tête, qui mène à l'écran parent quand l'écran est ouvert directement ; sur les racines, la place est réservée au logo. INV-01 ajoute les filtres Emplacement et Étiquette, et accepte plusieurs valeurs par filtre (elles s'additionnent au sein d'un filtre, les filtres se cumulent entre eux) ; Verdict et Catégorie gardent un seul choix. INV-07 suit l'état des étiquettes : sans étiquette, imprimée (planche produite), confirmée (premier scan du QR par la caméra) ; OPS-02 propose « Étiquette manquante », qui remet l'équipement à étiqueter sans toucher à son verdict, après confirmation. L'historique d'un équipement (INV-02, P2) s'ouvre sur téléphone depuis la fiche : filtres par familles d'événements présentes, titre et filtres figés, règle du journal derrière un bouton i. TDB-01 : la tuile « Réservés » ouvre l'inventaire avec un bloc « Quantités réservées » (par sortie, type, site et période, chaque ligne menant à sa sortie), dont le total est le nombre de la tuile, au-dessus des unités affectées. OPS-03 : un prêt perso qui ferait passer les prêtables d'un type sous une quantité réservée pendant sa période, marge avant une sortie comprise (paramètre du club, 0 jour par défaut), affiche un avertissement qui nomme la sortie, sans bloquer [PROPOSITION ; Q61 avertir ou refuser, Q62 marge par défaut, au club].

| ID     | Écran                      | Contenu et actions principales                                                                                                                                                                  | Permission                                 | Appareil                         | Prototype |
| ------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------- | --------- |
| TDB-01 | Synthèse                   | Indicateurs, alertes par gravité, filtres par site et catégorie                                                                                                                                 | `dashboard.read` (valeur : `finance.read`) | Tous                             | C         |
| TDB-02 | Échéances                  | Contrôles et dates limites à 30, 60 et 90 jours ; obsolescence N-1 et N-2                                                                                                                       | `dashboard.read`                           | Ordinateur                       | S         |
| TDB-03 | Statistiques d'emprunt     | Emprunts par type, site et exercice ; taux d'utilisation                                                                                                                                        | `dashboard.read`                           | Ordinateur                       | —         |
| INV-01 | Liste des équipements      | Recherche simple et multicritère, tri, vues enregistrées, export CSV, actions groupées                                                                                                          | `equipment.read`                           | Tous                             | C         |
| INV-02 | Fiche équipement           | Bandeau des statuts et du verdict, onglets, actions selon l'état, export de la fiche de vie                                                                                                     | `equipment.read`                           | Tous                             | C         |
| INV-03 | Création et modification   | Formulaire, héritage du modèle, champs personnalisés, contrôle des doublons de n° de série. Modifiée le 06/12 : sur téléphone, un modèle absent, et son type s'il manque, se créent à la saisie | `equipment.write`                          | Tous (téléphone ajouté le 03/12) | S         |
| INV-04 | Création en série          | Modèle, quantité, site, dates communes, n° de série à la chaîne                                                                                                                                 | `equipment.write`                          | Ordinateur                       | —         |
| INV-05 | Catalogue des modèles      | Fabricant, référence, type, composition type, règle de durée de vie, notice                                                                                                                     | `equipment.read`                           | Ordinateur                       | S         |
| INV-06 | Import                     | Fichier, correspondance des colonnes, aperçu, rapport d'erreurs                                                                                                                                 | `equipment.write`                          | Ordinateur                       | C         |
| INV-07 | Étiquettes QR              | Sélection, gabarit, planche imprimable                                                                                                                                                          | `equipment.write`                          | Ordinateur                       | S         |
| OPS-01 | Scanner                    | Caméra, saisie manuelle du code, mode unitaire ou en rafale                                                                                                                                     | Selon l'action                             | Mobile                           | C         |
| OPS-02 | Fiche rapide               | Verdict en grand, 3 statuts, localisation, emprunt en cours, actions possibles                                                                                                                  | `equipment.read`                           | Mobile                           | C         |
| OPS-03 | Emprunt                    | Sortie officielle ou perso, sortie ou adhérent, scans, blocages, personne qui retire, photo, date de retour                                                                                     | `loan.write`                               | Mobile                           | C         |
| OPS-04 | Retour                     | Scans en rafale, rattachement aux emprunts, manquants, état au retour                                                                                                                           | `loan.write`                               | Mobile                           | C         |
| OPS-05 | Sorties                    | Liste et fiche sortie : date, lieu, responsable, validation, matériel réservé et remis                                                                                                          | `outing.write`                             | Tous                             | S         |
| OPS-06 | Réservations               | Quantités par type et site, période, contrôle de disponibilité                                                                                                                                  | `reservation.write`                        | Tous                             | S         |
| OPS-07 | Contrôle                   | Checklist du type, état physique, photos, verdict, prochaine échéance                                                                                                                           | `inspection.record` et habilitation        | Mobile, tablette                 | C         |
| OPS-08 | Signalement d'anomalie     | Description, gravité, photo, immobilisation immédiate ou non                                                                                                                                    | `anomaly.report`                           | Mobile                           | C         |
| OPS-09 | Traitement d'anomalie      | Remise en service, remplacement de composant, maintenance, rebut proposé                                                                                                                        | `inspection.record`, `disposal.propose`    | Tous                             | C         |
| OPS-10 | Mouvement                  | Changement de site ou d'emplacement, unitaire ou en rafale ; déclaration « introuvable »                                                                                                        | `movement.write`                           | Mobile                           | S         |
| OPS-11 | Files de travail           | Contrôles à faire, anomalies ouvertes, emprunts en cours et en retard, rebuts à valider, fiches à compléter                                                                                     | Selon la file                              | Tous                             | C         |
| OPS-12 | Journal                    | Événements filtrés par équipement, type, auteur, période                                                                                                                                        | `equipment.read`                           | Ordinateur                       | S         |
| OPS-13 | Emprunteurs                | Annuaire, participation de l'exercice, emprunts en cours et passés                                                                                                                              | `borrower.read`                            | Tous                             | C         |
| FIN-01 | Valeur du parc             | Valeur d'achat par catégorie, type et site                                                                                                                                                      | `finance.read`                             | Ordinateur                       | —         |
| FIN-02 | Achats et fournisseurs     | Achats, factures, équipements créés                                                                                                                                                             | `finance.write`                            | Ordinateur                       | —         |
| FIN-03 | Renouvellements            | Par exercice : équipements en fin de vie et coût estimé ; export CSV                                                                                                                            | `finance.read`                             | Ordinateur                       | —         |
| FIN-04 | Budget                     | Montant prévu et engagé par catégorie et par exercice                                                                                                                                           | `finance.write`                            | Ordinateur                       | —         |
| PAR-01 | Utilisateurs               | Comptes, rôles, habilitations EPI                                                                                                                                                               | `users.manage`                             | Ordinateur                       | S         |
| PAR-02 | Rôles et permissions       | Matrice paramétrable                                                                                                                                                                            | `users.manage`                             | Ordinateur                       | —         |
| PAR-03 | Taxonomie                  | Catégories, types, sous-types ; modalité d'emprunt et checklist par type                                                                                                                        | `settings.write`                           | Ordinateur                       | —         |
| PAR-04 | Fabricants et fournisseurs | Listes de référence                                                                                                                                                                             | `settings.write`                           | Ordinateur                       | —         |
| PAR-05 | Règles de durée de vie     | Portée, durées, source, version                                                                                                                                                                 | `settings.write`                           | Ordinateur                       | S         |
| PAR-06 | Modèles de contrôle        | Checklists par type, périodicité                                                                                                                                                                | `settings.write`                           | Ordinateur                       | —         |
| PAR-07 | Sites et emplacements      | Hiérarchie, créneaux d'accès                                                                                                                                                                    | `settings.write`                           | Ordinateur                       | —         |
| PAR-08 | Champs personnalisés       | Définitions par type                                                                                                                                                                            | `settings.write`                           | Ordinateur                       | —         |
| PAR-09 | Paramètres du club         | Exercice, participation, horizons d'obsolescence, délai d'emprunt long, codes couleur, durée de conservation des emprunteurs (Q28)                                                              | `settings.write`                           | Ordinateur                       | S         |
| PAR-10 | Mon profil                 | Préférences de notification, aide à l'installation sur l'écran d'accueil                                                                                                                        | Tous                                       | Tous                             | S         |
| NOT-01 | Notifications              | Liste des notifications reçues, lien vers l'objet concerné                                                                                                                                      | Tous                                       | Tous                             | —         |

### La fiche équipement (INV-02)

- **Bandeau** : toujours visible, il montre les 3 dimensions séparément, puis le verdict « Utilisable » ou « Non utilisable » avec sa raison, et la date limite.
- **Onglets** : Synthèse, Identification, Caractéristiques, Composition, Sécurité et contrôles, Cycle de vie, Logistique et emprunts, Finance (avec `finance.read`), Documents, Historique.
- **Actions selon l'état** : un équipement emprunté propose « Enregistrer le retour » ; un équipement immobilisé propose « Traiter l'anomalie » ; seules les actions permises par le statut et les droits apparaissent.
- **Composants** : la fiche d'une dégaine liste ses 3 composants avec leurs dates. Un composant n'a pas de fiche séparée dans la navigation courante, mais reste consultable depuis l'ensemble.

## 3. Parcours utilisateurs

Les huit parcours du cadrage deviennent dix : le processus d'emprunt du club ajoute la réservation d'une sortie (P3) et la remise du matériel au responsable de sortie (P4).

| Parcours                                         | Ancien n° (D-02) | Priorité proposée |
| ------------------------------------------------ | ---------------- | ----------------- |
| P1. Piloter depuis une alerte                    | 1                | Complète          |
| P2. Retrouver un équipement et sa fiche de vie   | 2                | Complète          |
| P3. Préparer une sortie officielle               | Nouveau          | Simplifiée        |
| P4. Remettre le matériel d'une sortie officielle | Nouveau          | Complète          |
| P5. Prêter pour une sortie perso                 | 3                | Complète          |
| P6. Enregistrer un retour                        | 4                | Complète          |
| P7. Contrôler un équipement                      | 5                | Complète          |
| P8. Décider après une anomalie                   | 6                | Complète          |
| P9. Enregistrer du matériel neuf                 | 7                | Simplifiée        |
| P10. Anticiper les renouvellements               | 8                | Simplifiée        |

**Mise à jour du 25/11** : le noyau construit P1 à P8, réservations comprises (Q31, 26/11). P9 et P10 restent conçus mais sont reportés ; la création unitaire d'un équipement (INV-03) et l'obsolescence N-1 et N-2 (TDB-02) restent disponibles. Le club pilote dira après la démonstration si les réservations peuvent être retirées.

### P1. Piloter depuis une alerte

Acteur : responsable matériel. Écrans : TDB-01, INV-01, INV-02.

1. Il ouvre le tableau de bord ; les alertes sont triées par gravité, la sécurité d'abord.
2. Il clique « 12 contrôles échus » : la liste s'ouvre déjà filtrée.
3. Il ouvre une fiche ; le bandeau donne le verdict et sa raison.
4. Il lance le contrôle (P7) ou exporte la liste.

Règles : RM-02, RM-22. Aucun événement écrit.

### P2. Retrouver un équipement et sa fiche de vie

Acteur : tout utilisateur. Écrans : INV-01, INV-02.

1. Il cherche par identifiant, n° de série ou nom, ou combine des filtres (type, site, statut, disponibilité, dates).
2. Il enregistre la combinaison comme vue, par exemple « Baudriers d'Aplemont à contrôler ».
3. Il ouvre la fiche et consulte l'historique.
4. Il exporte la fiche de vie en PDF.

Règles : RM-07, RM-14. Aucun événement écrit.

### P3. Préparer une sortie officielle

Acteur : responsable matériel, à la demande du responsable de sortie. Écrans : OPS-05, OPS-06.

1. Il crée la sortie : dates, lieu, responsable, validation par le président (qui, quand). Modifiée le 06/12 : sans validation, la sortie est « En attente de validation » ; elle se réserve, sa remise attend la validation (RM-19).
2. Il réserve des quantités par type et par site, par exemple 6 cordes à simple et 24 dégaines à Aplemont. Modifiée le 06/12 : seulement sur un site qui prête du matériel (RM-03).
3. L'application vérifie la disponibilité sur la période et signale les manques.
4. Le responsable de sortie reçoit un récapitulatif par email si son email est connu.

Règles : RM-16, RM-19, RM-27. Événements : sortie créée, réservation.

### P4. Remettre le matériel d'une sortie officielle

Acteur : responsable matériel. Écrans : OPS-05, OPS-01 en rafale, OPS-03.

1. Il ouvre la sortie ; la réservation s'affiche comme une liste à compléter.
2. Il scanne chaque équipement ; chaque scan répond aussitôt : vert si l'équipement est prêtable, rouge avec la raison sinon.
3. Un équipement non prêtable est refusé ; l'application indique combien d'unités prêtables du même type restent sur le site.
4. Il indique la personne qui retire si ce n'est pas le responsable de sortie, et photographie le matériel remis.
5. Il valide : un emprunt rattaché à la sortie, avec la fin de sortie comme date de retour, modifiable. Modifiée le 05/12 [VALIDÉ le 05/12] : un lieu de retour facultatif, comme au prêt perso (P5).

Règles : RM-03, RM-17, RM-19. Événement : emprunt, pour chaque équipement.

### P5. Prêter pour une sortie perso

Acteur : responsable matériel. Écrans : OPS-01 en rafale (modifié le 07/12 [VALIDÉ le 07/12]), OPS-03, OPS-13.

1. Il scanne le matériel, en rafale : chaque scan répond aussitôt, comme à la remise (P4) et au retour (P6).
2. Il choisit l'adhérent ou le crée (nom, prénom, email facultatif).
3. Sans participation enregistrée pour l'exercice, l'emprunt reste possible avec une alerte ; il peut l'enregistrer sur place si l'adhérent vient de payer (modifié le 03/12, à la demande du club).
4. Un matériel réservé aux sorties officielles est refusé.
5. Date de retour obligatoire, lieu de retour facultatif, photo, validation. L'emprunteur reçoit par email la liste du matériel emprunté, la date de retour, le lieu d'emprunt et le lieu de retour s'il est fixé, si son adresse est connue. Modifiée le 05/12 [VALIDÉ le 05/12] : la date de retour n'est plus facultative pour un emprunt perso et ne peut pas être dans le passé ; un lieu de retour (un site, puis un emplacement de ce site si on veut) peut être indiqué, sans rien bloquer.

Règles : RM-03, RM-17, RM-18, RM-20, RM-24. Événements : participation éventuelle, emprunt.

### P6. Enregistrer un retour

Acteur : responsable matériel. Écrans : OPS-01 en rafale, OPS-04.

1. Il scanne les équipements rendus, dans n'importe quel ordre ; l'application les rattache à leurs emprunts.
2. Chaque équipement est « sans remarque » par défaut ; un geste suffit pour signaler un problème (P8).
3. L'écran affiche ce qui manque, par exemple 11 dégaines rendues sur 12.
4. Il valide : les équipements rendus redeviennent disponibles, les manquants restent empruntés. S'il en manque, l'emprunteur reçoit par email la liste des manquants, si son adresse est connue ; sans manquant, pas d'email. Une alerte rappelle une participation toujours absente pour l'exercice.

Règles : RM-21. Événements : retour, anomalie éventuelle.

### P7. Contrôler un équipement

Acteur : personne habilitée EPI. Écrans : OPS-11, OPS-07.

1. Elle ouvre la file des contrôles à faire, ou scanne l'équipement.
2. La checklist du type s'affiche (critères FFME dans le prototype, Q22). Chaque point vaut conforme, à surveiller ou non conforme. Modifiée le 05/12 [VALIDÉ le 05/12] : « Tout conforme » coche Conforme sur les points sans réponse seulement ; chaque point reste modifiable avant l'enregistrement, et le contrôle garde la trace des points cochés d'un coup (risque : validation sans examen ; un paramètre pourra le désactiver). Un point non conforme peut recevoir ses photos.
3. Elle note la date du contrôle, l'état physique et ses observations, et ajoute des photos. Modifiée le 05/12 [VALIDÉ le 05/12] : la date est celle du jour par défaut, modifiable vers le passé, jamais dans le futur ni avant la date de fabrication connue, contrôle de mise en service compris ; le moment réel de la saisie reste au journal. Un contrôle non conforme note l'état Usé, Endommagé ou Hors d'usage, jamais Bon, et Neuf seulement au contrôle de mise en service (produit défectueux à la sortie d'usine). Modifiée le 07/12 [VALIDÉ le 07/12, Q69] : la règle suit la nature de l'anomalie que le contrôle ouvre ; un dégât constaté note Usé, Endommagé ou Hors d'usage, jamais Bon ; sinon, « Bon » reste possible. Neuf reste proposé au contrôle de mise en service, quelle que soit la nature.
4. Conforme : l'équipement passe « autorisé » et la prochaine échéance est calculée depuis la date du contrôle. Non conforme : il passe « immobilisé » et une anomalie est créée, avec les photos du contrôle et de ses points.
5. Pour une dégaine, la checklist couvre ses 3 composants.

Règles : RM-04, RM-05, RM-10, RM-30. Événements : contrôle, immobilisation éventuelle.

### P8. Décider après une anomalie

Acteur : personne habilitée EPI ; un administrateur valide les rebuts. Écrans : OPS-11, OPS-09.

1. Elle ouvre l'anomalie : description, photos, historique.
2. Elle choisit : remettre en service (contrôle conforme requis), remplacer un composant, envoyer en maintenance, ou proposer le rebut avec un motif.
3. Un composant retiré est rebuté ou réaffecté, et la date limite de l'ensemble est recalculée.
4. Un rebut proposé attend la validation d'un administrateur ; la fiche reste ensuite consultable.

Règles : RM-05, RM-06, RM-15. Événements : remise en service, remplacement de composant, maintenance, rebut.

### P9. Enregistrer du matériel neuf

Acteur : éditeur. Écrans : INV-05, INV-04, INV-07.

1. Il choisit un modèle du catalogue, ou le crée (fabricant, référence, type, notice).
2. Il saisit la quantité, le site, les dates d'achat et de fabrication, le prix et le fournisseur.
3. Il saisit les n° de série, en scannant le QR du fabricant si possible, ou les déclare « non fournis ».
4. Les fiches sont créées avec le statut « à contrôler », en attente du contrôle de mise en service.
5. Il imprime la planche d'étiquettes QR.

Règles : RM-08, RM-11, RM-12, RM-26. Événement : création, pour chaque équipement.

### P10. Anticiper les renouvellements

Acteur : administrateur ou trésorier. Écran : FIN-03.

1. Il ouvre la prévision par exercice : 2026-2027, 2027-2028, 2028-2029.
2. Il voit, par type, les équipements qui atteignent leur date limite et le coût de remplacement estimé à partir du prix des modèles.
3. Il exporte le tableau en CSV pour préparer le budget.

Règles : RM-13, RM-22. Aucun événement écrit.

## 4. Statuts et transitions

**Statut de sécurité affiché et RM-34 [VALIDÉ le 07/12]**

- Quatre statuts de sécurité sont enregistrés, toujours par une personne : autorisé, à contrôler, immobilisé, rebuté. Aucun n'est jamais écrit par l'automatisme.
- L'application affiche le statut de sécurité effectif, calculé à chaque lecture : rebuté ou immobilisé s'il est enregistré ; sinon « Non autorisé », avec sa raison et la mention « automatique », quand une raison automatique interdit l'usage (fin de vie, date limite inconnue, composant non utilisable, et depuis le 07/12 liste de contrôle manquante pour un type EPI créé sans liste) ; sinon à contrôler si l'échéance est vide ou dépassée ; sinon le statut enregistré. « Non autorisé » n'est jamais enregistré : il ne peut pas être en retard sur la date du jour (D-22).
- La ligne Sécurité d'une fiche montre ce seul statut effectif, jamais plus permissif que le verdict. La décision enregistrée reste visible dans l'historique, pas sur la ligne. Les pastilles de la fiche (sécurité, état physique, disponibilité) restent côte à côte sur une ligne, alignées par le haut ; la raison s'écrit sous la pastille de sécurité (07/12).
- Le mot « légalement » n'est pas employé : les durées de vie viennent des fabricants et des recommandations de la FFME.
- **RM-34** : quand une modification de date fait disparaître une fin de vie (la date limite repasse dans le futur), le statut enregistré passe à « à contrôler », avec un motif au journal ; l'équipement ne redevient jamais autorisé sans une personne (RM-04). Compléter une fiche « à compléter » n'est pas concerné.
- [VALIDÉ le 07/12] Nature d'une anomalie : dégât constaté, événement subi (chute importante, choc, produit chimique, chaleur) ou autre (manquant, marquage, notice). Seul un dégât constaté demande l'état physique, parmi usé, endommagé ou hors d'usage ; sinon l'état ne change pas. La gravité décide toujours de l'immobilisation (Q39). À la décision (P8), l'état physique est confirmé ou corrigé par la personne habilitée, les cinq états possibles. Un contrôle non conforme suit la même règle (Q69) : « bon » reste possible quand l'anomalie qu'il ouvre n'est pas un dégât constaté.
- [PROPOSITION du 07/12] Modalité d'emprunt sur trois niveaux : type (valeur par défaut, facultative), modèle (RM-28), équipement ; le plus précis l'emporte ; sans aucune valeur, non empruntable. Un type EPI peut recevoir une liste de contrôle existante sur téléphone ; écrire une liste reste sur ordinateur.

Le statut de sécurité ne revient à « autorisé » que par un contrôle conforme d'une personne habilitée. Tout le reste peut seulement restreindre (RM-04).

> Schéma « statut de sécurité · 4 états, 7 transitions » : à voir dans le document en ligne.

Les couleurs suivent le sens du statut : vert pour autorisé, orange pour à contrôler, rouge pour immobilisé. Le détail des transitions est dans le tableau ci-dessous.

### Statut de sécurité

| De                    | Vers             | Déclencheur                                                                            | Qui                                    |
| --------------------- | ---------------- | -------------------------------------------------------------------------------------- | -------------------------------------- |
| (création)            | À contrôler      | Création d'un équipement (RM-26)                                                       | Éditeur                                |
| À contrôler           | Autorisé         | Contrôle conforme                                                                      | Habilité EPI                           |
| Autorisé              | À contrôler      | Échéance atteinte (calculée), ou événement déclaré (chute importante, doute au retour) | Système ou éditeur                     |
| Autorisé, À contrôler | Immobilisé       | Anomalie avec immobilisation, ou contrôle non conforme                                 | Éditeur, habilité EPI                  |
| Immobilisé            | Autorisé         | Contrôle conforme après réparation ou remplacement de composant                        | Habilité EPI                           |
| Tout statut           | Rebuté           | Rebut proposé puis validé                                                              | Éditeur propose, administrateur valide |
| Rebuté                | Statut précédent | Annulation motivée                                                                     | Administrateur                         |

Le statut affiché est le **statut effectif** : le plus restrictif entre le statut enregistré et ce que les échéances imposent (D-09). Une échéance dépassée affiche donc « à contrôler » sans écrire de transition. Une date limite dépassée rend l'équipement non utilisable, mais seul un humain décide le rebut.

### Disponibilité

| De                  | Vers           | Déclencheur                                          | Qui     |
| ------------------- | -------------- | ---------------------------------------------------- | ------- |
| Disponible          | Réservé        | Unité affectée à une réservation (facultatif, RM-27) | Éditeur |
| Disponible, Réservé | Emprunté       | Emprunt d'un équipement prêtable (RM-03)             | Éditeur |
| Emprunté            | Disponible     | Retour scanné (RM-21)                                | Éditeur |
| Disponible          | En maintenance | Envoi en réparation ou chez le fabricant             | Éditeur |
| En maintenance      | Disponible     | Retour de maintenance ; contrôle requis si EPI       | Éditeur |
| Tout statut         | Introuvable    | Déclaration après recherche ou non-retour            | Éditeur |
| Introuvable         | Disponible     | Équipement retrouvé et scanné                        | Éditeur |

Un composant suit la disponibilité de son ensemble (RM-29). Un équipement emprunté ne change pas de site tant qu'il n'est pas rendu.

### État physique

L'état physique n'a pas de transitions imposées : c'est un constat, mis à jour lors d'un contrôle, d'un retour ou d'un signalement. Chaque changement est historisé, avec les défauts constatés.

## 5. Tableau de bord : indicateurs et alertes

Chaque indicateur a une définition unique, affichée au survol, et ouvre au clic la liste filtrée des équipements concernés. Les rebutés sont exclus partout, sauf mention contraire.

### Indicateurs

| Indicateur             | Définition                                                                                                                                                      | Filtres                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| En service             | Équipements non rebutés                                                                                                                                         | Site, catégorie, type       |
| Utilisables            | Verdict « Utilisable » (RM-02)                                                                                                                                  | Site, catégorie, type       |
| Non utilisables        | Non rebutés et non utilisables, ventilés par raison : immobilisé, à contrôler, contrôle échu, date limite dépassée, date indéterminée, composant non utilisable | Site, catégorie, type       |
| Prêtables              | Verdict « Prêtable » (RM-03), moins les quantités réservées aujourd'hui                                                                                         | Site, type, modalité        |
| Empruntés              | Disponibilité « emprunté », dont en retard (date dépassée) et longs (sans date, délai dépassé)                                                                  | Site, type, sortie ou perso |
| Réservés               | Quantités réservées sur les 30 prochains jours                                                                                                                  | Site, type                  |
| Contrôles à venir      | Échéance dans les 30 jours (paramétrable) ; les échus sont comptés dans « non utilisables »                                                                     | Site, type                  |
| Obsolescence           | Date limite dans 12 mois ou moins (N-1), dans 13 à 24 mois (N-2), ou dépassée                                                                                   | Site, type                  |
| Introuvables           | Disponibilité « introuvable »                                                                                                                                   | Site, type                  |
| Anomalies ouvertes     | Anomalies sans décision                                                                                                                                         | Gravité                     |
| Fiches à compléter     | Donnée obligatoire manquante, dont la date limite indéterminée                                                                                                  | Type                        |
| Valeur d'achat du parc | Somme des prix d'achat ; visible avec `finance.read` uniquement                                                                                                 | Site, catégorie             |
| Emprunts de l'exercice | Nombre d'emprunts par type, comparé à l'exercice précédent                                                                                                      | Site, type, sortie ou perso |
| Taux d'utilisation     | Pour un type : jours empruntés divisés par jours prêtables sur la période                                                                                       | Site, type, période         |

### Alertes, par gravité

| Gravité  | Alerte                                    | Condition                                                        |
| -------- | ----------------------------------------- | ---------------------------------------------------------------- |
| Critique | Équipement emprunté devenu non utilisable | Une échéance ou la date limite tombe pendant l'emprunt (RM-31)   |
| Critique | Date limite dépassée                      | Équipement non rebuté au-delà de sa date limite                  |
| Haute    | Contrôle échu                             | Échéance de contrôle dépassée                                    |
| Haute    | Anomalie ouverte                          | Anomalie sans décision                                           |
| Haute    | Emprunt en retard                         | Date de retour dépassée                                          |
| Moyenne  | Contrôle à venir                          | Échéance dans les 30 jours                                       |
| Moyenne  | Obsolescence N-1                          | Date limite dans 12 mois ou moins                                |
| Moyenne  | Emprunt long                              | Sans date de retour, délai paramétrable dépassé (RM-20)          |
| Moyenne  | Introuvable                               | Disponibilité « introuvable »                                    |
| Basse    | Obsolescence N-2                          | Date limite dans 13 à 24 mois                                    |
| Basse    | Fiche à compléter                         | Donnée obligatoire manquante ou date limite indéterminée (RM-08) |

Les alertes sont calculées à la volée en V1, sans état « vue » ou « traitée » : une alerte disparaît quand sa condition n'est plus vraie. L'alerte « stock insuffisant » du brief est retirée (RM-22).

## 6. Règles métier v1

Ce tableau est désormais la référence des règles : les 31 règles sont validées (J2). Chacune sera testée unitairement dès la phase F.

| ID    | Règle                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Statut |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| RM-01 | État physique, statut de sécurité et disponibilité sont trois champs indépendants.                                                                                                                                                                                                                                                                                                                                                                                 | VALIDÉ |
| RM-02 | Utilisable = autorisé, date limite non dépassée, contrôle non échu, composants utilisables. Calculé, jamais saisi.                                                                                                                                                                                                                                                                                                                                                 | VALIDÉ |
| RM-03 | Prêtable = utilisable, disponible, empruntable selon sa modalité. Tout emprunt d'un équipement non prêtable est bloqué. Modifiée le 06/12 : et rangé sur un site qui prête du matériel ; sinon « Ce site ne prête pas », pour un prêt perso comme pour une sortie officielle. L'équipement reste utilisable.                                                                                                                                                       | VALIDÉ |
| RM-04 | L'automatisme ne peut que restreindre. Toute levée de restriction est un acte humain, nominatif et motivé.                                                                                                                                                                                                                                                                                                                                                         | VALIDÉ |
| RM-05 | La remise en service exige un contrôle conforme enregistré par une personne habilitée.                                                                                                                                                                                                                                                                                                                                                                             | VALIDÉ |
| RM-06 | Le rebut est terminal ; seul un administrateur peut l'annuler, avec motif.                                                                                                                                                                                                                                                                                                                                                                                         | VALIDÉ |
| RM-07 | Le journal est en ajout seul ; une erreur se corrige par un événement d'annulation.                                                                                                                                                                                                                                                                                                                                                                                | VALIDÉ |
| RM-08 | Date limite = la plus proche des dates issues des règles. Une donnée manquante la rend « indéterminée » et déclenche une alerte.                                                                                                                                                                                                                                                                                                                                   | VALIDÉ |
| RM-09 | La règle de durée de vie la plus spécifique s'applique ; entre norme et fabricant, la plus contraignante.                                                                                                                                                                                                                                                                                                                                                          | VALIDÉ |
| RM-10 | Le statut d'un ensemble est le plus restrictif de ses composants ; sa date limite, la plus proche.                                                                                                                                                                                                                                                                                                                                                                 | VALIDÉ |
| RM-11 | N° de série unique par fabricant s'il est renseigné ; absent, il vaut NULL avec un motif. N° de lot séparé, non unique.                                                                                                                                                                                                                                                                                                                                            | VALIDÉ |
| RM-12 | Identifiant interne obligatoire, généré, immuable ; le QR du club encode un code court opaque.                                                                                                                                                                                                                                                                                                                                                                     | VALIDÉ |
| RM-13 | Durée de vie technique et amortissement sont deux calculs sans lien.                                                                                                                                                                                                                                                                                                                                                                                               | VALIDÉ |
| RM-14 | Aucune suppression physique ; une fiche reste consultable au moins 3 ans après le rebut.                                                                                                                                                                                                                                                                                                                                                                           | VALIDÉ |
| RM-15 | Un ensemble garde son identité quand un composant est remplacé ; le remplacement est daté, le composant retiré est rebuté ou réaffecté.                                                                                                                                                                                                                                                                                                                            | VALIDÉ |
| RM-16 | La disponibilité d'un type se compte en unités prêtables par site ; le statut de sécurité reste porté par chaque unité.                                                                                                                                                                                                                                                                                                                                            | VALIDÉ |
| RM-17 | Modalité d'emprunt : sortie officielle, sortie perso autorisée ou non empruntable. Un emprunt contraire est bloqué.                                                                                                                                                                                                                                                                                                                                                | VALIDÉ |
| RM-18 | Un emprunt perso sans participation enregistrée pour l'exercice reste possible, avec une alerte au prêt et au retour ; montant et exercice paramétrables. Modifiée le 03/12 : l'emprunt n'est plus bloqué.                                                                                                                                                                                                                                                         | VALIDÉ |
| RM-19 | Un emprunt de sortie officielle est rattaché à une sortie validée ; la personne qui retire est tracée.                                                                                                                                                                                                                                                                                                                                                             | VALIDÉ |
| RM-20 | Date de retour obligatoire au prêt perso, jamais passée ; en sortie officielle, la fin de sortie par défaut. Sans date (emprunt antérieur au 05/12), alerte « emprunt long » après un délai paramétrable. Modifiée le 05/12 à la demande du club ; l'obligation deviendra un paramètre du club.                                                                                                                                                                    | VALIDÉ |
| RM-21 | Tout retour est enregistré par un bénévole habilité, par scan.                                                                                                                                                                                                                                                                                                                                                                                                     | VALIDÉ |
| RM-22 | Alertes d'obsolescence à N-2 et N-1, horizons paramétrables ; pas d'alerte de stock.                                                                                                                                                                                                                                                                                                                                                                               | VALIDÉ |
| RM-23 | La longueur d'une corde est suivie ; une coupe la réduit sans changer l'identité de la corde.                                                                                                                                                                                                                                                                                                                                                                      | VALIDÉ |
| RM-24 | En V1, tout emprunt est validé par un bénévole habilité ; l'emprunt autonome viendra avec les comptes adhérents.                                                                                                                                                                                                                                                                                                                                                   | VALIDÉ |
| RM-25 | Notifications de l'application et emails pour les comptes ; rappels par email à tout emprunteur dont l'email est connu.                                                                                                                                                                                                                                                                                                                                            | VALIDÉ |
| RM-26 | Un équipement créé démarre « à contrôler ». À l'import, le statut se déduit de la date du dernier contrôle connu : non échu, autorisé ; sinon, à contrôler.                                                                                                                                                                                                                                                                                                        | VALIDÉ |
| RM-27 | Une réservation porte sur des quantités par type, site et période ; les unités sont affectées à la remise. La disponibilité déduit les réservations qui chevauchent la période. Précisé le 06/12 : une unité n'est pas marquée « Réservé » d'office ; un prêt perso qui entamerait une réservation avertit (OPS-03). Modifiée le 06/12 : la marge avant une sortie se règle aussi par modèle, celle du club par défaut ; seuls les sites qui prêtent se réservent. | VALIDÉ |
| RM-28 | La modalité d'emprunt est définie sur le type et peut être ajustée par modèle.                                                                                                                                                                                                                                                                                                                                                                                     | VALIDÉ |
| RM-29 | Un composant suit la disponibilité de son ensemble et ne peut pas être emprunté seul tant qu'il y est rattaché.                                                                                                                                                                                                                                                                                                                                                    | VALIDÉ |
| RM-30 | Prochaine échéance = date du contrôle conforme + périodicité du modèle de contrôle (12 mois par défaut).                                                                                                                                                                                                                                                                                                                                                           | VALIDÉ |
| RM-31 | Un équipement qui devient non utilisable pendant un emprunt déclenche une alerte critique, sans action automatique sur l'emprunt.                                                                                                                                                                                                                                                                                                                                  | VALIDÉ |

### Mise à jour du 28/11 : deux demandes du club pilote

Le club pilote a demandé deux évolutions le 28/11/2026 ; le besoin est confirmé. Les réponses de Guillaume du 29/11 aux questions Q34 à Q38 sont intégrées ci-dessous, et RM-33 et OPS-02 sont validées telles qu'écrites le 29/11.

**RM-33. Fin de vie proche** [VALIDÉ le 29/11]

- Un équipement prêtable dont la date limite tombe dans 15 jours ou moins, aujourd'hui compris, affiche le verdict « Fin de vie proche ».
- C'est une information, pas une restriction : l'équipement reste utilisable et prêtable (RM-04 inchangée).
- Le délai de 15 jours est un paramètre du club (PAR-09), 15 par défaut, à côté du délai « contrôle à venir ».
- La date limite est celle de RM-08, calculée au plus prudent si une date est imprécise (RM-32).
- Sur un équipement Utilisable mais pas prêtable (déjà emprunté, par exemple), le titre reste Utilisable et la date limite proche s'ajoute à la trace du verdict.
- Au prêt, si la date de retour prévue tombe après la date limite, un avertissement simple s'affiche, sans blocage [VALIDÉ le 29/11, Q34].
- Pas de verdict « Contrôle proche » pour l'instant : les alertes « contrôle à venir » suffisent [VALIDÉ le 29/11, Q35].

**OPS-02. Passer à l'unité voisine en glissant** [VALIDÉ le 29/11]

- Sur la fiche rapide, glisser vers la gauche ouvre l'unité suivante (BAU-00143), glisser vers la droite la précédente (BAU-00141) [VALIDÉ le 29/11, Q36].
- Unité voisine : même code de type, numéro immédiatement inférieur ou supérieur parmi les équipements existants. La numérotation étant unique pour tout le parc (D-24), BAU-00143 peut ne pas exister : le glissement va alors au baudrier suivant, par exemple BAU-00150.
- Par défaut, le glissement reste sur le site de l'équipement et n'affiche pas les rebutés [VALIDÉ le 29/11, Q37]. Modifiée le 04/12 [VALIDÉ le 04/12] : après un scan, la série reste par défaut au même emplacement si l'équipement en a un, sinon sur le même site ; l'option « Inclure les autres emplacements » vient avant « Inclure les autres sites ».
- Deux options élargissent la série : « Inclure les autres sites » et « Tout voir », qui montre aussi les rebutés [VALIDÉ le 29/11, Q37]. À la fin de la série du site, s'il reste des unités sur d'autres sites, la fiche propose de continuer sur ces sites. Les options valent jusqu'à la sortie de la série, sans être mémorisées [VALIDÉ le 29/11].
- Au premier et au dernier de la série, le glissement s'arrête.
- Deux boutons sous l'en-tête, « BAU-00141 » et « BAU-00143 », font la même chose sans geste, pour l'accessibilité.
- Une fiche ouverte par glissement porte la mention « Non scannée ». Le journal note si une action suit un scan ou un glissement.
- Aucun scan n'est exigé avant d'agir depuis une fiche non scannée [VALIDÉ le 29/11, Q38]. Un paramètre du club (PAR-09), désactivé par défaut, pourra l'exiger par précaution avant un contrôle ou un prêt.
- Fiche ouverte depuis l'inventaire filtré [VALIDÉ le 04/12] : le glissement suit la liste filtrée, dans l'ordre du tri choisi, tous types confondus. La fiche montre la position et le filtre actif, par exemple « 3 sur 12 · Filtre : Louis Blanc », et garde la mention « Non scannée ».

[RISQUE] R22 : agir sur une fiche voisine en tenant un autre équipement, par exemple enregistrer un contrôle conforme sur BAU-00143 en tenant BAU-00142. La mention « Non scannée » et la trace du mode d'accès réduisent ce risque ; le paramètre « scan exigé » permet de l'éliminer si le club le souhaite.

[VALIDÉ le 29/11] Réponses de Guillaume :

- Q34 : au prêt, une date de retour prévue après la date limite donne un avertissement simple, sans blocage.
- Q35 : pas de verdict « Contrôle proche » pour l'instant.
- Q36 : oui, glisser vers la gauche ouvre l'unité suivante.
- Q37 : les rebutés n'apparaissent pas, sauf avec l'option « Tout voir ». Le glissement reste sur le même site, avec une option pour continuer sur les autres sites s'il y a des unités à la suite.
- Q38 : pas de scan exigé pour le moment ; un paramètre pourra l'exiger par précaution.

Questions soulevées par les maquettes du 29/11, et réponses de Guillaume du 29/11 :

- Q39 : le club n'utilise pas aujourd'hui de niveaux de gravité, mais les juge utiles. Ils sont à définir de façon pertinente ou à reprendre d'une grille officielle : voir la proposition ci-dessous.
- Q40 : un point « à surveiller » laisse le contrôle conforme ; seul un point non conforme le rend non conforme [VALIDÉ le 29/11].

**Gravité d'une anomalie (Q39)** [VALIDÉ le 03/12]

Les recommandations EPI de la FFME (janvier 2009) classent les défauts en deux catégories : « mise en retrait » (examen complémentaire, remise en service possible si l'équipement est réparable) et « mise au rebut ». La proposition reprend ces deux catégories et ajoute un niveau mineur, aligné sur l'état « à surveiller » des grilles de contrôle.

- Mineure : défaut sans effet sur la sécurité. L'équipement reste utilisable ; la personne peut quand même l'immobiliser.
- Majeure : doute sur la sécurité, l'équipement est mis en retrait. Immobilisation immédiate ; une personne habilitée décide de la suite (P8).
- Critique : défaut qui met la sécurité en jeu, sans réparation envisageable. Immobilisation immédiate ; le traitement (P8) propose le rebut en premier choix, sans le décider (RM-06).
- Une anomalie majeure ou critique immobilise toujours : c'est une restriction, permise par RM-04.
- La file des anomalies (OPS-11) se trie par gravité, puis par date de signalement.

Le 03/12, le club confirme qu'il n'utilise pas de grille officielle de gravité et valide cette proposition.

[VALIDÉ le 29/11] Q41 : une remise de sortie officielle incomplète peut être validée, par exemple 44 équipements sur 46 réservés. Les manques restent notés sur la sortie, comme ils l'ont été à la réservation (P3).

## 7. Droits et permissions

**Rôles par défaut [VALIDÉ le 07/12]**

Un seul axe, comme le prévoit D-11 : un rôle est un paquet de permissions, une personne peut en cumuler plusieurs, et ses droits sont la somme de ses rôles. Les quatre rôles d'origine sont remplacés par six rôles par défaut, nommés comme le club ; l'administrateur pourra en créer d'autres et choisir leurs permissions (paramétrage, plus tard).

| Rôle par défaut         | Ce qu'il fait                                                                                                                                                              | Rôle d'origine |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Administrateur          | Comptes, rôles, habilitations, paramètres du club, validation des rebuts (RM-06)                                                                                           | Administrateur |
| Président               | Valide lui-même une sortie officielle en attente (nouvelle permission `outing.approve`) ; consulte tout                                                                    | nouveau        |
| Responsable du matériel | Prêts, retours, sorties, anomalies, équipements et étiquettes, acceptation des réservations perso (`reservation.approve`), onglet Rebuts ; note la validation du président | Éditeur        |
| Encadrant               | Prêts, retours, sorties qu'il organise et leurs réservations, signalements ; note la validation du président                                                               | Éditeur        |
| Trésorier               | Licences et cotisations (`membership.write`), finance                                                                                                                      | Trésorier      |
| Adhérent                | Inventaire, scan, réservation perso (`reservation.request`), son compte (section 11)                                                                                       | Lecteur        |

- **Validation d'une sortie officielle** : le président peut la valider lui-même dans l'application ; un encadrant ou le responsable du matériel peut aussi noter sa validation à sa place (« Noter la validation », par et le), pour que le président n'ait pas à ouvrir l'application. Le journal distingue les deux.
- **Hors rôles** : l'habilitation EPI, attachée à une personne, datée, s'ajoute à n'importe quel rôle pour contrôler et remettre en service ; la licence et la cotisation emprunt payées sont la situation d'un adhérent pour l'exercice, saisie par le trésorier, et ne donnent aucun droit (elles décident seulement si une réservation perso passe, P11).
- [VALIDÉ le 07/12] Ce qui distingue l'encadrant du responsable du matériel : l'encadrant ne crée ni ne modifie d'équipement, n'importe pas, imprime des étiquettes (modifié le 18/12, Q93), n'accepte pas les réservations perso et ne voit pas l'onglet Rebuts. Le tableau des permissions ci-dessous est réécrit avec ces six rôles.

Les droits reposent sur 24 permissions, regroupées en 6 rôles par défaut, cumulables et modifiables par l'administrateur (D-11). Contrôler et remettre en service exigent en plus une habilitation EPI, quel que soit le rôle.

### Permissions par rôle (modifié le 07/12 et le 18/12)

Décision du 07/12 (« Rôles par défaut ») : six rôles par défaut remplacent les quatre d'origine (Lecteur, Éditeur, Trésorier, Administrateur). Éditeur devient Responsable du matériel ou Encadrant ; Lecteur devient Adhérent. Les codes sont en anglais, comme le reste du code.

| Permission            | Description                                                   | Administrateur | Président | Responsable du matériel | Encadrant   | Trésorier | Adhérent |
| --------------------- | ------------------------------------------------------------- | -------------- | --------- | ----------------------- | ----------- | --------- | -------- |
| `dashboard.read`      | Voir le tableau de bord, hors valeur du parc                  | Oui            | Oui       | Oui                     | Oui         | Oui       | Oui      |
| `equipment.read`      | Consulter l'inventaire, les fiches et le journal              | Oui            | Oui       | Oui                     | Oui         | Oui       | Oui      |
| `anomaly.report`      | Signaler une anomalie                                         | Oui            | Oui       | Oui                     | Oui         | Oui       | Oui      |
| `equipment.write`     | Créer, modifier, importer                                     | Oui            | Non       | Oui                     | Non         | Non       | Non      |
| `loan.write`          | Enregistrer emprunts et retours                               | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `reservation.write`   | Créer et modifier des réservations (Q14)                      | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `reservation.request` | Demander une réservation pour une sortie perso (section 11)   | Oui            | Non       | Oui                     | Oui         | Non       | Oui      |
| `label.print`         | Imprimer et réimprimer les étiquettes (Q93, 18/12)            | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `reservation.approve` | Accepter ou refuser une réservation perso (section 11)        | Oui            | Non       | Oui                     | Non         | Non       | Non      |
| `outing.write`        | Créer des sorties et noter la validation du président         | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `outing.approve`      | Valider soi-même une sortie officielle en attente             | Non            | Oui       | Non                     | Non         | Non       | Non      |
| `movement.write`      | Déplacer, déclarer introuvable                                | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `safety.restrict`     | Immobiliser                                                   | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `inspection.record`   | Enregistrer un contrôle, remettre en service                  | Si habilité    | Non       | Si habilité             | Si habilité | Non       | Non      |
| `disposal.propose`    | Proposer un rebut                                             | Oui            | Non       | Oui                     | Oui         | Non       | Non      |
| `disposal.approve`    | Valider ou annuler un rebut                                   | Oui            | Non       | Non                     | Non         | Non       | Non      |
| `borrower.read`       | Voir l'annuaire des emprunteurs (données personnelles)        | Oui            | Oui       | Oui                     | Oui         | Oui       | Non      |
| `borrower.write`      | Créer un emprunteur, enregistrer une participation            | Oui            | Non       | Oui                     | Oui         | Oui       | Non      |
| `membership.write`    | Enregistrer licences et cotisations (section 11)              | Oui            | Non       | Non                     | Non         | Oui       | Non      |
| `finance.read`        | Voir prix, valeur du parc, prévisions                         | Oui            | Oui       | Non                     | Non         | Oui       | Non      |
| `finance.write`       | Gérer achats, fournisseurs, budget                            | Oui            | Non       | Non                     | Non         | Oui       | Non      |
| `settings.write`      | Paramétrer taxonomie, règles, lieux, checklists, champs, club | Oui            | Non       | Non                     | Non         | Non       | Non      |
| `users.manage`        | Gérer comptes, rôles et habilitations                         | Oui            | Non       | Non                     | Non         | Non       | Non      |
| `loan.self`           | Emprunt autonome par un adhérent autorisé (après la V1)       | Non            | Non       | Non                     | Non         | Non       | Non      |

- **Président** : il consulte tout et valide lui-même une sortie officielle en attente (`outing.approve`). L'encadrant et le responsable du matériel notent toujours la validation à sa place (« Noter la validation », par et le) ; la sortie distingue « validée par le président » et « validation notée par X ».
- **Encadrant** : il ne crée ni ne modifie d'équipement, n'importe pas, n'accepte pas les réservations perso et ne voit pas l'onglet Rebuts. Réponse du club du 18/12 (Q93) : il imprime et réimprime les étiquettes (label.print), valeur par défaut d’un réglage du club à venir sur ordinateur.
- **Responsable du matériel** : tout ce qu'avait l'éditeur, plus `reservation.approve`. Il voit l'onglet Rebuts ; valider et refuser un rebut restent à `disposal.approve` (administrateur, RM-06).
- **Onglet Rebuts** : visible seulement par l'administrateur et le responsable du matériel ; les autres voient « Rebut en attente » sur la fiche.
- **Demander une réservation perso** (section 11, 08/12) : `reservation.request` est accordée à l'adhérent, et à tout rôle qui a `reservation.write`, qui la contient de fait ; leur réservation ne passe pas par l'acceptation. Le président et le trésorier ne l'ont pas : s'ils sont aussi adhérents, ils cumulent le rôle Adhérent ([HYPOTHÈSE H156]).
- **Adhérent et signalement** (le lecteur avant le 07/12) : un adhérent peut signaler une anomalie, écart assumé avec le brief, parce que toute personne qui voit un défaut doit pouvoir le remonter.
- **Signalement d'un lecteur** [VALIDÉ par le club le 04/12, Q55] : il immobilise une anomalie majeure ou critique, parce que la grille de gravité (Q39) l'impose ; pour une anomalie mineure, immobiliser est un choix qui demande la permission « Immobiliser », que le lecteur n'a pas. Le signalement est refusé sur un équipement rebuté ou en maintenance, accepté sur un équipement emprunté, un composant rattaché ou un équipement dont le rebut est proposé.
- **Données personnelles** : un adhérent ne voit ni l'annuaire ni le nom des emprunteurs ; une fiche lui montre seulement « emprunté jusqu'au 12 décembre ».
- **Habilitation EPI** : attribuée par un administrateur, datée, avec un justificatif facultatif. Son absence masque les actions de contrôle.
- **Vérification** : toutes les permissions sont vérifiées côté serveur ; l'interface ne fait que masquer.

**Cumul de rôles (VALIDÉ au J2)** : un utilisateur peut avoir plusieurs rôles, par exemple trésorier et encadrant. Ses permissions sont l'union de celles de ses rôles ; aucun rôle ne retire une permission accordée par un autre.

## 8. Notifications

Les utilisateurs reçoivent des notifications dans l'application et par email, selon leurs préférences ; les emprunteurs sans compte reçoivent seulement des emails, si leur adresse est connue (RM-25).

| Événement                                 | Destinataires                       | Canal                                                                                     |
| ----------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| Rappel 2 jours avant la date de retour    | Emprunteur                          | Email si renseigné                                                                        |
| Emprunt en retard                         | Responsable matériel ; emprunteur   | Application et email ; email si renseigné                                                 |
| Emprunt long sans date de retour          | Responsable matériel                | Application                                                                               |
| Anomalie signalée                         | Responsable matériel, habilités EPI | Application et email                                                                      |
| Équipement emprunté devenu non utilisable | Responsable matériel                | Application et email, immédiat                                                            |
| Contrôles à faire dans les 30 jours       | Habilités EPI                       | Récapitulatif hebdomadaire                                                                |
| Rebut proposé                             | Administrateurs                     | Application                                                                               |
| Obsolescence N-1 et N-2                   | Administrateurs, trésorier          | Récapitulatif en début d'exercice (octobre)                                               |
| Réservation d'une sortie                  | Responsable de sortie               | Email si renseigné                                                                        |
| Emprunt validé (03/12)                    | Emprunteur                          | Email si renseigné : la liste du matériel emprunté et la date de retour si elle est fixée |
| Retour validé avec des manquants (03/12)  | Emprunteur                          | Email si renseigné : la liste des manquants ; aucun email sans manquant                   |

- Chaque utilisateur choisit ses canaux par type de notification dans son profil (PAR-10). Les récapitulatifs évitent un flot de messages.
- Contrainte technique : sur iPhone, une application web doit être ajoutée à l'écran d'accueil pour recevoir des notifications (iOS 16.4 ou plus). Le profil expliquera comment faire.
- [RISQUE] Un email à un emprunteur sans compte suppose de l'informer de l'usage de son adresse (RGPD). Une mention sera prévue au moment de la saisie.

## 9. Prototype : ce qui est réel, ce qui est simulé

Le prototype est le vrai frontend, branché sur une API simulée (D-01). Un bandeau « Démonstration » reste visible en permanence, et cette liste est remise au club avec la démo.

| Fonction                                             | Dans le prototype                                                                                              | Ensuite                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Navigation, écrans, recherche, filtres               | Réel                                                                                                           | Inchangé                        |
| Calcul des statuts, verdicts, dates limites, alertes | Réel : module de règles métier testé                                                                           | Réutilisé tel quel côté serveur |
| Scan QR par la caméra                                | Réel                                                                                                           | Inchangé                        |
| Étiquettes QR                                        | Réel : planche imprimable                                                                                      | Inchangé                        |
| Export de la fiche de vie                            | Réel : impression du navigateur en PDF                                                                         | Génération côté serveur         |
| Enregistrement des données                           | Simulé : API simulée, données dans le navigateur, bouton de réinitialisation                                   | Base PostgreSQL                 |
| Connexion                                            | Simulée : choix d'un profil (lecteur, éditeur, trésorier, administrateur, habilité ou non)                     | Authentification réelle         |
| Notifications                                        | Reportées : le centre de notifications sort du noyau (cadrage v2) ; les alertes restent sur le tableau de bord | Notifications push et emails    |
| Emails                                               | Non envoyés : aperçu du message                                                                                | Envoi réel                      |
| Photos                                               | Prises et affichées, perdues à la réinitialisation                                                             | Stockage objet                  |
| Import Excel                                         | Simulé avec un fichier exemple                                                                                 | Réel, sur le fichier du club    |

### Données fictives

Un jeu d'environ 150 équipements sur les 2 sites, construit pour que chaque parcours rencontre une situation réelle : contrôle échu, baudrier en obsolescence N-1, corde coupée, dégaine à sangle remplacée, emprunt en retard, adhérent sans participation, matériel réservé aux sorties officielles. Le détail des scénarios sera produit en phase C, avec le modèle de données.

## 10. Points à valider pour le jalon J2

J2 atteint le 24 novembre 2026 : tous les points sont validés. Suite au jalon J3 : [Phase C — Modèle de données](03-modele-donnees.md) et [Phase D — Architecture technique](04-architecture-technique.md).

- [x] Glossaire, à faire relire aussi par le club, car il fixe les mots affichés (section 1)
- [x] Navigation sur mobile et sur ordinateur (section 2)
- [x] Inventaire des écrans et périmètre du prototype : 12 complets, 17 simplifiés (section 2)
- [x] Dix parcours et leurs priorités, dont P3 et P4, nouveaux (section 3)
- [x] Transitions de statut, dont le départ à « à contrôler » (section 4, RM-26)
- [x] Définition des indicateurs, gravité des alertes, horizons N-1 et N-2 (section 5)
- [x] RM-15, RM-16 et RM-17 reformulées ; RM-24 et RM-25 tirées de tes réponses (section 6)
- [x] Nouvelles règles RM-26 à RM-31, dont la réservation par quantité (RM-27) et la modalité portée par le type (RM-28)
- [x] Rôle « Trésorier », matrice des permissions, signalement ouvert aux lecteurs (section 7)
- [x] Notifications, récapitulatifs et rappel 2 jours avant le retour (section 8)
- [x] Liste de ce qui est réel et simulé dans le prototype (section 9)

## 11. Comptes adhérents et réservation perso (07/12)

Demandes de la réunion du 06/12 (président, vice-président, responsable matériel) et réponses de Guillaume du 07/12. Jusqu'ici, un adhérent n'était qu'un emprunteur, sans compte ; il devient un utilisateur. Section validée par Guillaume le 07/12 [VALIDÉ le 07/12], sauf ce qui est marqué [PROPOSITION].

### Le rôle Adhérent et son interface

- **Nouveau rôle « Adhérent »**, le plus restreint : voir l'inventaire, scanner, réserver pour une sortie perso, gérer son compte. Il ne voit ni prix, ni nom des emprunteurs, ni données d'un autre adhérent (minimisation, phase D).
- **Interface simplifiée** : la barre du bas d'un adhérent sans autre rôle compte quatre entrées, Inventaire, Réserver, Scanner et Mon compte. Un adhérent qui a aussi un rôle de bénévole garde l'interface complète.
- **Fiche vue par un adhérent** : le verdict, le lieu et la disponibilité ; un équipement emprunté dit « emprunté, retour le JJ/MM/AA », sans le nom de l'emprunteur.

### L'inscription

- **Phase de test, puis adoption progressive** [VALIDÉ le 07/12] : au début, un compte se crée sur invitation du club (un administrateur saisit l'email ; l'adhérent choisit son mot de passe). Plus tard, un adhérent pourra créer son compte avec son email, son numéro de licence et son mot de passe ; le numéro de licence le relie à sa fiche d'emprunteur.
- **Données demandées** : nom, prénom, confirmation de majorité (une case « Je suis majeur », au lieu de la date de naissance, qui ne servait qu'à repérer les mineurs) [VALIDÉ le 07/12], diplômes facultatifs choisis dans une liste paramétrée par le club sur ordinateur [VALIDÉ le 07/12].
- **Compte et emprunteur** : un compte d'adhérent est relié à une fiche d'emprunteur (phase C, « compte lié »). Les emprunts déjà faits sous son nom restent les siens.

### Licence et cotisation emprunt, saisies par le trésorier

- **Le trésorier enregistre, pour chaque adhérent et chaque exercice**, le paiement de la licence et celui de la cotisation emprunt (la participation de RM-18), à la main [VALIDÉ le 07/12] ; une importation automatique viendra plus tard.
- **Nouvelle permission `membership.write`** : enregistrer licences et cotisations. Trésorier et administrateur.

### P11. Réserver pour une sortie perso

Acteur : adhérent connecté et majeur. Écrans : Réserver (OPS, téléphone), file « Réservations à accepter ». Toute personne habilitée à organiser une sortie officielle (permission de réserver) peut aussi organiser une sortie perso ; sa réservation ne passe pas par l'acceptation [VALIDÉ le 07/12 ; cohérent avec la demande du 05/12 : sans droit de réservation, le responsable du matériel valide].

1. Il ouvre Réserver. Son nom vient de son compte ; il ne le saisit pas.
2. Il donne les dates de sa sortie et les lieux : le site de retrait, parmi ceux qui prêtent (06/12), et le lieu de la sortie.
3. Il indique des quantités par type, parmi ce qui est réservable pour une sortie perso : modalité « sortie perso autorisée » (RM-17), site qui prête, prêtable sur toute la période. Ce filtre diffère de celui des sorties officielles [VALIDÉ le 06/12]. Comme pour une sortie officielle, la réservation porte sur des quantités (RM-27) ; c'est le club qui choisit quels équipements prêter, au retrait (P5) [VALIDÉ le 07/12, Q66].
4. Il envoie la demande. Selon sa situation pour l'exercice [VALIDÉ le 07/12] :
   - licence non payée : la réservation est refusée, avec la raison ;
   - licence payée, cotisation emprunt non payée : la demande part, et l'écran affiche « Si votre réservation est acceptée, pensez à payer votre cotisation. » ;
   - licence et cotisation payées : la demande part, avec « En attente d'acceptation ».
5. Le responsable du matériel accepte ou refuse chaque demande, au vu du stock disponible, des dates et de la personne [VALIDÉ le 07/12]. En acceptant, il choisit le lieu d'emprunt, parmi les sites qui prêtent ; en refusant, il donne un motif. L'adhérent reçoit un email dans les deux cas, avec le lieu d'emprunt ou le motif [VALIDÉ le 07/12, Q68], et voit le résultat dans Mon compte. Une demande sans réponse expire [VALIDÉ le 07/12, Q67] au bout de 7 jours, et au plus tard la veille du début de la sortie [PROPOSITION : délai par défaut, paramètre du club] ; l'adhérent en est prévenu par email.
6. Une réservation acceptée compte dans la disponibilité comme les autres (RM-27). Le retrait suit P5 : l'emprunt est rattaché à la réservation.

Règles : RM-17, RM-18, RM-27, marge avant une sortie (par modèle, 06/12). Événements : réservation demandée, acceptée, refusée.

### Questions ouvertes

- **Q65** : un adhérent qui ne confirme pas sa majorité peut-il réserver ? Répondue le 07/12 : non. Personne ne réserve au nom d'un mineur : soit il part en sortie officielle, soit un adulte (un parent par exemple) réserve le matériel des enfants dans sa propre sortie perso.
- **Q66** : la réservation perso porte-t-elle sur des quantités par type, comme celle d'une sortie officielle (RM-27), ou sur des modèles, voire des équipements précis ? Répondue le 07/12 : des quantités par type ; le club choisit les équipements au retrait.
- **Q67** : faut-il un délai d'acceptation au-delà duquel une demande expire ? Répondue le 07/12 : oui, avec un délai par défaut (voir l'étape 5).
- **Q68** : l'adhérent reçoit-il un email à l'acceptation ou au refus ? Répondue le 07/12 : oui ; à l'acceptation, l'email donne le lieu d'emprunt choisi par le responsable du matériel.

Questions ouvertes par le prototype (PR #49, 08/12), répondues par le club le 12/12 (voir « Audit du club et décisions du 12/12 ») :

- **Q71** : une demande au-delà du disponible est-elle refusée tout de suite (prototype), ou laissée au jugement du responsable du matériel ?
- **Q72** : une demande en attente retient-elle le stock ? Dans le prototype, seule une réservation acceptée compte.
- **Q73** : l'adhérent peut-il annuler sa demande ou sa réservation acceptée, et le responsable revenir sur sa décision ?
- **Q74** : le trésorier, qui tient les licences, peut-il inviter un adhérent ?
- **Q75** : au retrait, faut-il comparer les unités prêtées aux quantités réservées (« 3 cordes prêtées sur 4 réservées »), sans bloquer ?

Construit par la PR #49 : permission `reservation.request` (rôle Adhérent et tout rôle qui a `reservation.write`), soit 23 permissions ; le Retour du scanner mène un adhérent à l'Inventaire ; le sélecteur « Unitaire / En rafale » ne s'affiche qu'avec `loan.write`.

**Décisions du 08/12 [VALIDÉ le 08/12]**

- **Adhérent non majeur** : sans majorité confirmée, l'adhérent n'a pas l'entrée Réserver ; sa barre a trois entrées (Inventaire, Scanner, Mon compte). Sa cotisation emprunt ne peut pas être notée ; sa licence peut l'être.
- **Réserver sans fiche d'emprunteur** (souhait du club) : tout adhérent majeur dont la licence est payée peut réserver. Son compte suffit : l'application lui crée elle-même sa fiche d'emprunteur, personne n'a à le faire.
- **Historique d'emprunt par adhérent** (souhait du club) : ses emprunts en cours et passés, dans Mon compte pour lui, et sur sa fiche pour qui a `borrower.read`.
- **Onglet Contrôle d'Opérations** : masqué sans habilitation EPI valide.
- **Sorties officielles et perso dans un seul onglet « Sorties »** : une pastille de type sur chaque sortie ; une réservation perso acceptée y apparaît avec son matériel, comme une sortie officielle. Un seul bouton « Nouvelle sortie », avec une case « Sortie officielle » visible seulement avec `outing.write` ; décochée, c'est une sortie perso, qui passe par l'acceptation sauf avec `reservation.write`. Les demandes à accepter deviennent un filtre « À accepter » de cet onglet ; l'onglet Réservations disparaît. L'adhérent garde son entrée Réserver.
- **Scan en rafale vers la sélection** (branche suivante) : le scanner garde son mode en rafale ; une rafale remplit la sélection de l'Inventaire (« Scannés »), d'où partent les actions groupées. Chaque équipement garde son verdict et ses refus. Le contrôle ne se groupe jamais : depuis une sélection ou l'onglet Contrôle, il ouvre une file, une fiche et sa liste de contrôle après l'autre.
- **Quantité à la création** : sur téléphone, avec « Modifier l'équipement » ; chaque unité reçoit son code et son étiquette, les numéros de série se saisissent ensuite.

Construit par la PR #51 (08/12) : un mineur n'emprunte pas en sortie perso (glossaire, Q65) ; une sortie perso s'ouvre sur sa fiche, avec « Prêter » qui ouvre le prêt perso rattaché à la réservation ; la liste des contrôles à faire est refusée sans habilitation EPI valide.

- **Q77** [QUESTION] : faut-il garder dans l'onglet Sorties les sorties perso refusées ou expirées ? Le prototype les garde jusqu'à la fin de leur période.

**Audit du club et décisions du 12/12 [VALIDÉ le 12/12]**

Réponses du club. Chacune deviendra un réglage du club sur ordinateur ; d'ici là, la valeur décrite est celle par défaut.

- **Q71** : une demande au-delà du disponible n'est pas refusée ; elle part avec un avertissement et le responsable du matériel en juge (du matériel du mur peut servir).
- **Q72** : une demande en attente occupe le stock, premier arrivé, premier servi. Une réservation de sortie officielle reste prioritaire et peut prendre du stock sur une demande perso pas encore acceptée ; la demande affiche alors « stock insuffisant » au responsable. Une réservation perso acceptée n'est jamais reprise.
- **Q73** : l'adhérent peut annuler sa demande ou sa réservation acceptée ; le responsable aussi, avec un motif, et l'adhérent reçoit un email.
- **Q74** : le trésorier, le président et le responsable du matériel peuvent inviter, en plus de l'administrateur, avec une permission « inviter » à part (pas la gestion des rôles). Non prioritaire.
- **Q75** : au retrait, l'application compare le prêté au réservé, sans bloquer, et permet de prêter plus que la réservation.

Décisions sur l'audit :

- **Contrôle conforme** (demande du club) : l'état physique ne peut être que Neuf, Bon ou Usé ; Endommagé et Hors d'usage imposent un contrôle non conforme.
- **Remettre en service** n'est proposé que pour un équipement immobilisé (RM-05). Sur une anomalie, une flèche flottante mène à la décision quand elle est loin en bas.
- **Filtre « À accepter »** : chacun y voit ce qu'il peut décider ; les sorties officielles en attente de validation pour qui a `outing.approve`, les demandes perso pour qui a `reservation.approve`.
- **Nouvelle sortie** : « Nom de la sortie ». **Tri de l'Inventaire** : « Nom du matériel » avant « Obsolescence la plus proche ».
- **Remise en rafale** : le bouton reste fixé en bas de l'écran ; le récapitulatif propose « Continuer la remise » (retour au scan) en plus de « Valider la remise ».
- **Remise partielle** : une fois la remise validée, la réservation ne compte plus dans la disponibilité, les emprunts comptent ; les unités manquantes reviennent au stock, le manque reste noté sur la sortie (Q41) et peut être remis plus tard.
- **Réserver sur plusieurs sites** : l'adhérent peut cocher plusieurs sites qui prêtent ; à l'acceptation, le responsable choisit le lieu de remise et voit la répartition par site, préremplie (le lieu de remise d'abord, le reste sur l'autre site) ; le matériel de l'autre site est à déplacer avant la remise.
- **Types proposés à la réservation** : les types prêtables en sortie perso, même avec 0 disponible, pour que l'adhérent puisse tenter sa demande (avertissement de Q71). Le réglage « prêtable en perso » par modèle se fera sur ordinateur.
- **Emprunts sans sortie** : tout prêt perso est une sortie perso (P5) ; un prêt sans réservation crée de lui-même une « Sortie perso de P. Nom », sans champ de plus (lieu facultatif, dates du prêt). Tous les emprunts apparaissent dans l'onglet Sorties, avec les pastilles « À remettre », « En cours » (matériel remis) et « À récupérer » (date de retour atteinte, pas rendu). Tris « Sortie » et « Emprunteur » dans l'Inventaire, en sections (le second avec `borrower.read`) ; deux vues sur l'Accueil : emprunts par sortie, emprunts par emprunteur.
- **Pastilles de nombre** sur les entrées de la barre et les onglets : ce qui attend une action de l'utilisateur, calculé par l'API (demandes à accepter, anomalies ouvertes, contrôles à faire, sorties à remettre). Les changements de situation viendront avec les notifications.
- **Panier** : la sélection enregistrée, gardée par utilisateur côté serveur ; une rafale y ajoute, la sélection multiple propose « Ajouter au panier », les actions groupées en partent, « Contrôler » ouvre la file.
- **Plus tard (ordinateur ou V2)** : granularité des dates paramétrable ; fabricants proposés d'après la liste du club sans doublon de casse ; lieux de sortie par une API de lieux ; visibilité restreinte par rôle ; graphique du stock dans le temps ; réglage « prêtable en perso » par modèle ; réglages de Q71 à Q75.

Construit par les PR #53 et #54 (15/12) : les retouches de l'audit et la réservation perso sur plusieurs sites, avec les réponses Q71 à Q75 en valeur par défaut. Une demande prend son stock sur ses sites cochés dans l'ordre du registre du club ; quand l'adhérent annule lui-même, aucun email ne part ([HYPOTHÈSES H179 et H182]).

- **Q80** [PROPOSITION de Guillaume, 15/12, à valider par le club] : P8 gagne la décision « Clore, reste en service », seulement pour un équipement non immobilisé, par une personne habilitée EPI, motif obligatoire. Le statut de sécurité ne change pas, rien n'est levé (RM-04) ; l'anomalie est close et le journal note qui et pourquoi. Sans elle, une anomalie mineure ne pouvait être close que par la maintenance ou le rebut.
- **Q81** [QUESTION] : le responsable peut-il accepter une partie d'une demande, quand le stock ne suffit pas ? Proposition : oui, il réduit les quantités et l'email dit ce qui est accepté.
- **Q82** [QUESTION] : faut-il prévenir le responsable quand l'adhérent annule ? Proposition : oui, par email, seulement pour une réservation déjà acceptée.
- **Q84** [QUESTION] : dans quel ordre une demande prend-elle son stock sur ses sites ? Proposition : l'ordre du registre, que le responsable peut corriger à l'acceptation.
- **Q85** [QUESTION] : faut-il prévenir l'adhérent quand une sortie officielle prend le stock de sa demande ? Proposition : non ; le responsable voit « Stock insuffisant » et sa décision prévient l'adhérent.

Construit par la PR #56 (15/12) : tout emprunt est dans une sortie (« Sortie perso de T. Perrin » pour un prêt sans réservation), pastilles d'état des sorties (À remettre, En cours, À récupérer, Terminée), tris « Sortie » et « Emprunteur » de l'Inventaire, pastilles de nombre. Une sortie « À remettre » ne compte qu'à partir de son premier jour ([HYPOTHÈSE H196]).

**Décisions de Guillaume du 15/12 [VALIDÉ le 15/12]**

- **Q86** : l'onglet Rebuts a sa pastille de nombre, pour qui a `disposal.approve` (les rebuts à valider), comptée aussi dans l'entrée Opérations.
- **Q89** : dans Mon compte, « Mes réservations » devient « Mes sorties » et montre aussi les sorties perso créées par un prêt, avec leur état.
- **Accueil** : pas d'onglets « Emprunts par sortie » et « Emprunts par emprunteur ». La carte « Empruntés » a deux parties qu'on touche : l'une ouvre l'Inventaire filtré sur les empruntés, trié par sortie ; l'autre, trié par emprunteur (avec `borrower.read`). Ce sont des vues filtrées favorites vers l'Inventaire, comme l'obsolescence.
- **Q87** [QUESTION au club] : une sortie devient « à remettre » dans le nombre à partir de son premier jour ; le club préfère-t-il la veille, pour préparer le matériel ?

Construit par la PR #57 (15/12) : le panier, gardé par utilisateur côté serveur ; le scanner en rafale qui le remplit, avec un son et une vibration ; les actions groupées (prêter, rendre, remettre, déplacer, imprimer, contrôler), un équipement à la fois ; le contrôle en file (« Contrôle 3 sur 12 », « Passer »). Le scanner ne mène plus au retour : « Enregistrer un retour » est dans l'onglet Sorties ([HYPOTHÈSE H210]). Un ensemble déplacé emmène ses composants.

- **Q90** : sans objet. Les « voisins » cités le 15/12 étaient une erreur de la demande : la barre des voisins n'existe que sur la fiche rapide (OPS-02).
- **Q92** [PROPOSITION] : non. Lancée depuis l'onglet Contrôles, la file n'entre pas au panier ; la file des contrôles à faire garde déjà ce qui reste.
- **Q93** [QUESTION au club] : un encadrant doit-il pouvoir réimprimer une étiquette abîmée ? Le prototype demande `equipment.write`.
- **Q94** [PROPOSITION] : la fiche d'une sortie « À récupérer » ou « En cours » propose aussi « Enregistrer le retour », avec `loan.write`.

**Décisions de Guillaume du 16/12 [VALIDÉ le 16/12]** (PR #59)

- **Le panier devient le sac** : icône sac à dos ; « Sac » remplace « Panier » dans tous les libellés (« Ajouter au sac », « Voir le sac », « 4 équipements dans le sac »). Dans ce document, « panier » désigne désormais le sac. L'adresse de l'écran devient `/sac` (Q95).
- **Accueil, section Prêts** : « Empruntés » sur toute la largeur, « Par sortie » et « Par emprunteur » à droite, l'un sous l'autre, chevrons alignés ; « Prêtables » et « Réservés » côte à côte en dessous, chacune de la hauteur de son contenu.
- **Écran du sac** : le retrait d'une ligne est un cercle barré discret ; « Tout vider » est un bouton texte à droite du nombre d'équipements.
- **Appui long** : dans l'Inventaire et le sac, un appui d'environ une demi-seconde ouvre la sélection multiple avec la ligne cochée ; il est annulé si le doigt bouge. Le bouton de sélection reste, pour qui ne peut pas faire d'appui long. Dans le sac, les actions groupées s'appliquent alors aux seuls équipements sélectionnés, et « Retirer la sélection » apparaît.
- **Q96** [PROPOSITION] : l'appui long seulement là où la sélection multiple existe (Inventaire, sac), pas ailleurs pour l'instant.

Construit par la PR #60 (16/12) : « Modifier l'équipement » sur téléphone (journal avant et après, RM-34), la durée de vie d'un type créé sur téléphone, « Déplacer » depuis la fiche, la création en quantité (1 à 50), le retour depuis la fiche d'une sortie, par scan (RM-21), et l'adresse `/sac`. Les trois écrans sans maquette sont validés par Guillaume le 16/12.

**Décisions de Guillaume du 16/12 [VALIDÉ le 16/12]**

- **Nom interne (Q97)** : facultatif, pas forcément unique ; on le trouve par la recherche de l'Inventaire, et il s'affiche dans les lignes de l'Inventaire sous le modèle quand il existe. Pas sur l'étiquette, qui n'a la place que pour le code.
- **Doublon de n° de série (Q98)** : refusé en conflit (409), à la création comme à la modification.
- **Durée de vie donnée sur téléphone (Q99, précisée par Guillaume)** : à la création d'un type EPI, ou quand sa durée manque, on choisit une durée depuis la fabrication, une durée depuis la première utilisation, ou les deux, comme sur les notices (par exemple 15 ans après la fabrication et 10 ans d'utilisation). Avec les deux, la date limite est la plus proche des deux. « Comme un type existant » reste possible. Modifier une durée déjà donnée, ou écrire une règle complète (stockage, fabricant, modèle), reste sur ordinateur.
- **Retour d'une sortie (Q100)** : RM-21 ne change pas, chaque équipement est scanné au retour.
- **Contrôler après une création en quantité (Q101)** : le récapitulatif propose « Contrôler les N », en file, avec une habilitation EPI valide.

**Réponses du 16/12 [VALIDÉ le 16/12]**

- **Q80** : la décision « Clore, reste en service » est retenue, telle que proposée.
- **Q81** : le responsable peut accepter une partie d’une demande ; il réduit les quantités, et l’email dit ce qui est accepté.
- **Q82** : le responsable est prévenu par email quand l’adhérent annule, seulement pour une réservation déjà acceptée.
- **Q84** : une demande prend son stock dans l’ordre du registre des sites, que le responsable peut corriger à l’acceptation.
- **Q85** : l’adhérent n’est pas prévenu quand une sortie officielle prend le stock de sa demande ; le responsable voit « Stock insuffisant » et sa décision prévient l’adhérent.
- **Q87** et **Q93** : en attente du club.

Construit par la PR #62 (16/12) : la durée de vie depuis la fabrication, depuis la première utilisation ou les deux ; le nom interne dans la recherche et la ligne de l’Inventaire ; « Contrôler les N » après une création en quantité.

- **Q102** [PROPOSITION] : un équipement en service sans date de première utilisation, alors qu’une durée en dépend, garde une date limite indéterminée (RM-08) et reste « À compléter » ; la fiche demande cette date.
- **Q103** [PROPOSITION] : une durée comptée seulement depuis la première utilisation donne une date limite dès que cette date est connue, sans date de fabrication ; un équipement jamais utilisé n’a pas encore de date limite.
- **Q104** [PROPOSITION] : le nom interne s’affiche aussi dans le sac, la file des contrôles et les écrans d’opération ; la recherche de l’Inventaire ignore les accents et la casse.

Construit par la PR #63 (16/12) : l’acceptation partielle (Q81), l’email au responsable quand l’adhérent annule une réservation acceptée (Q82), Q103, le nom interne dans le sac, la file des contrôles, le prêt et le retour, et la recherche qui ignore les accents et la casse (Q104).

- **Q105** [PROPOSITION] : quand le responsable réduit une quantité, un motif facultatif, repris dans l’email à l’adhérent ; sans motif, l’email dit seulement ce qui n’est pas accepté.
- **Q106** [VALIDÉ le 23/12] : un bouton « Imprimer l’étiquette » sur la fiche, réservé à la permission `label.print` ; « Étiquette manquante » reste à côté.
- **Q107** [VALIDÉ le 23/12] : `easypi.css` du design system donne 36 px au symbole de l’en-tête, comme Logo.md ; en thème sombre, la version brun, `--marque-fond` prenant la couleur de la surface sombre.
- **Q108** [VALIDÉ le 23/12, à mettre en place si la fiche s’avère chargée pendant le pilote] : si la fiche porte trop de boutons, deux ou trois actions visibles, choisies selon l’état de l’équipement et les droits de la personne (« Enregistrer le retour » sur un équipement prêté, « Contrôler » sur un équipement à contrôler) ; les autres dans un menu « Plus d’actions » (icône `ellipsis`). Le club en juge pendant le pilote.

**Réponses du club du 18/12 [VALIDÉ le 18/12]** (réglages du club à venir sur ordinateur ; ici, la valeur par défaut)

- **Q87** : une sortie devient « à remettre » dans les pastilles de nombre une semaine avant son premier jour.
- **Q93** : un encadrant peut réimprimer une étiquette ; c’est un droit de rôle, modifiable sur ordinateur.
- **Q105** : quand le responsable réduit une quantité, un motif facultatif, repris dans l’email à l’adhérent.
- L’appui long est validé sur de vrais téléphones.
