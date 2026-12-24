# Phase C — Modèle de données

> Copie du document de référence « Phase C, modèle de données », révision 53, exportée le 25 décembre 2026. Source : [document en ligne](https://claude.ai/artifact/FqrMmpBEL3RxG9BqhMeXak). Les schémas restent dans le document en ligne.

25 novembre 2026 · @Guillaume

Ce document propose le modèle relationnel PostgreSQL de l'application : 43 tables en 7 domaines, dont aucune n'est une table fourre-tout. Il traduit la [phase B](02-fonctionnel.md) validée et se valide au jalon J3, avec la phase D.

## Statut et principes de modélisation

Tout est PROPOSITION jusqu'au jalon J3. Les cinq décisions de modélisation à trancher sont rassemblées en dernière section (D-20 à D-24).

- **Une table par concept**, nommée en anglais, en snake_case et au pluriel ; les libellés français vivent dans le dictionnaire et l'interface.
- **Clés primaires `uuid`** générées par `uuidv7()`, fonction intégrée à PostgreSQL depuis la version 18 ([PostgreSQL](https://www.postgresql.org/about/press/presskit18)) (D-20).
- **Types** : montants en centimes (`integer`), dates en `date`, instants en `timestamptz`, données variables en `jsonb` validé par des définitions.
- **Listes de valeurs** : celles que le code fixe (statuts) en `text` avec contrainte CHECK ; celles que le club paramètre (types, sites) en tables (D-21).
- **Aucune suppression physique** des données métier (RM-14) : les référentiels s'archivent (`archived_at`), les clés étrangères sont en `ON DELETE RESTRICT`.
- **Verrouillage optimiste** (`version`) sur les tables que plusieurs bénévoles modifient en même temps : equipment, loans, et depuis le 25/12 (Q111) outings, reservations et anomalies.
- **Une base par club** (D-04) : aucune colonne d'organisation.
- **Volume** : environ 1 500 équipements, plus les composants des dégaines, et quelques dizaines de milliers d'événements par an. Ce volume ne justifie ni partitionnement ni index spéculatif.

## MCD : les entités principales

Le schéma montre les 17 entités qui portent le métier. Le journal d'événements et les utilisateurs, reliés à presque tout, en sont omis pour rester lisibles.

> Schéma « MCD · 17 entités, cardinalités Merise » : à voir dans le document en ligne.

L'équipement hérite de son modèle ce qui est commun. Les contrôles, anomalies et lignes d'emprunt racontent ce qui lui arrive ; une ligne d'emprunt le relie à un emprunt, lui-même rattaché à une sortie officielle ou à un adhérent seul.

## MLD : les tables par domaine

Les 43 tables se répartissent en 7 domaines. Les tables d'authentification de la bibliothèque retenue en phase D s'y ajouteront.

### A. Paramétrage et référentiels (10 tables)

| Table                      | Colonnes principales                                                                                                                                         | Clés et contraintes                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `club_settings`            | Nom du club, mois de début d'exercice (10), montant de participation, horizons N-1 et N-2, délai d'emprunt long, délai « contrôle à venir », délai de rappel | Une seule ligne                                 |
| `categories`               | Nom, ordre, archivage                                                                                                                                        | Nom unique                                      |
| `equipment_types`          | Catégorie, code de 3 lettres, nom, EPI ou non, unité de compte (pièce, paire, jeu), modalité d'emprunt, suivi de longueur, modèle de contrôle                | Code unique ; nom unique par catégorie          |
| `equipment_subtypes`       | Type, nom                                                                                                                                                    | Nom unique par type                             |
| `manufacturers`            | Nom, pays (ISO 3166), site web                                                                                                                               | Nom unique                                      |
| `suppliers`                | Nom, email, téléphone, site web, notes                                                                                                                       | Nom unique                                      |
| `sites`                    | Nom, adresse, créneaux d'accès, couleur                                                                                                                      | Nom unique                                      |
| `locations`                | Site, emplacement parent, code, nom, couleur                                                                                                                 | Code unique par site ; parent dans le même site |
| `color_codes`              | Nom, couleur, signification                                                                                                                                  | Nom unique                                      |
| `custom_field_definitions` | Type (vide = tous), cible (modèle ou équipement), clé, libellé, type de donnée, unité, options, obligatoire                                                  | Clé unique par type et cible                    |

### B. Catalogue et règles (5 tables)

| Table                       | Colonnes principales                                                                                                                                                                                    | Clés et contraintes                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `models`                    | Fabricant, type, sous-type, référence, nom, matériaux, caractéristiques (`jsonb`), modalité d'emprunt ajustée (RM-28), prix de remplacement, lien fabricant                                             | Référence unique par fabricant ; couple (id, fabricant) unique pour la clé composite de `equipment` |
| `model_components`          | Modèle d'ensemble, type de composant, modèle de composant par défaut, quantité                                                                                                                          | Quantité positive                                                                                   |
| `lifespan_rules`            | Portée (modèle, fabricant et type, type, catégorie) et clés associées ; durées maximales en mois depuis la fabrication, de stockage, depuis la première utilisation ; source ; début et fin de validité | Portée cohérente avec ses clés ; au moins une durée ; versions sans chevauchement                   |
| `inspection_templates`      | Nom, version, périodicité en mois, source, actif, version remplacée                                                                                                                                     | Version unique par nom ; jamais modifié une fois utilisé                                            |
| `inspection_template_items` | Modèle de contrôle, ordre, libellé, aide, type de composant visé                                                                                                                                        | Ordre unique par modèle                                                                             |

### C. Équipements (3 tables)

| Table                  | Colonnes principales                                                                                        | Clés et contraintes                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `equipment`            | Voir le dictionnaire                                                                                        | Code interne unique ; n° de série unique par fabricant ; clé composite (modèle, fabricant) |
| `physical_identifiers` | Équipement, nature (QR, NFC, RFID), valeur, création, retrait et motif                                      | Valeur unique parmi les identifiants actifs ; un seul actif par équipement et par nature   |
| `documents`            | Nature (photo, notice, facture, certificat), clé de stockage, nom, type MIME, taille, objet de rattachement | Exactement un objet de rattachement (D-23)                                                 |

### D. Sécurité et journal (5 tables)

| Table                | Colonnes principales                                                                                                                                                                | Clés et contraintes                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `events`             | Voir le dictionnaire                                                                                                                                                                | Ajout seul, garanti en base                                   |
| `inspections`        | Équipement, modèle de contrôle, nature (périodique, mise en service, après anomalie, après réparation), contrôleur, date, résultat, état physique, observations, prochaine échéance | Contrôleur habilité à la date, vérifié par le service         |
| `inspection_results` | Contrôle, point de contrôle, résultat (conforme, à surveiller, non conforme), commentaire                                                                                           | Un résultat par point                                         |
| `anomalies`          | Équipement, signalée par, date, description, gravité, immobilisation, statut, décision, décidée par, date, note, ligne d'emprunt d'origine                                          | Décision renseignée si et seulement si l'anomalie est traitée |
| `disposals`          | Équipement, proposé par, date, motif, statut (proposé, approuvé, refusé, annulé), validé par, date, annulation                                                                      | Un seul rebut proposé ou approuvé par équipement              |

### E. Emprunts (7 tables)

| Table               | Colonnes principales                                                                                                                             | Clés et contraintes                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `borrowers`         | Prénom, nom, nature (adhérent, encadrant), email, n° de licence, date d'information sur l'email, compte lié, archivage, anonymisation            | N° de licence unique s'il est renseigné                                 |
| `participations`    | Emprunteur, exercice, date de paiement déclarée, montant, saisie par                                                                             | Une par emprunteur et par exercice                                      |
| `outings`           | Titre, dates, lieu, responsable de sortie, validation (par qui, quand), statut                                                                   | Fin après le début ; validation datée si la sortie est validée          |
| `reservations`      | Sortie ou emprunteur, site, période, statut, créée par                                                                                           | Au moins une sortie ou un emprunteur                                    |
| `reservation_lines` | Réservation, type, quantité                                                                                                                      | Quantité positive ; un type par réservation                             |
| `loans`             | Nature (sortie officielle, perso), sortie, emprunteur, personne qui retire, remis par, date, date de retour prévue, statut, réservation, version | Sortie renseignée si et seulement si l'emprunt est de sortie officielle |
| `loan_lines`        | Emprunt, équipement, date de retour, reçu par, état au retour                                                                                    | Une seule ligne ouverte par équipement                                  |

### F. Accès et notifications (10 tables)

| Table                      | Colonnes principales                                                                      | Clés et contraintes                                  |
| -------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `users`                    | Email, nom affiché, actif, dernière connexion                                             | Email unique, insensible à la casse                  |
| `roles`                    | Code, nom, rôle système                                                                   | Code unique                                          |
| `permissions`              | Code, description                                                                         | Code en clé primaire                                 |
| `role_permissions`         | Rôle, permission                                                                          | Clé composée                                         |
| `user_roles`               | Utilisateur, rôle                                                                         | Clé composée : un utilisateur cumule plusieurs rôles |
| `ppe_qualifications`       | Utilisateur, date d'attribution, fin de validité, attribuée par, justificatif, révocation | —                                                    |
| `notification_preferences` | Utilisateur, type de notification, par l'application, par email                           | Une ligne par utilisateur et par type                |
| `notifications`            | Utilisateur, type, contenu, création, lecture                                             | Index sur les non lues                               |
| `email_outbox`             | Destinataire, gabarit, contenu, statut, tentatives, envoi                                 | File d'envoi écrite dans la transaction métier       |
| `saved_views`              | Utilisateur, nom, filtres (`jsonb`), partagée                                             | Nom unique par utilisateur                           |

### G. Finance (3 tables)

| Table            | Colonnes principales                                  | Clés et contraintes                     |
| ---------------- | ----------------------------------------------------- | --------------------------------------- |
| `purchases`      | Fournisseur, date, référence de facture, total, notes | —                                       |
| `purchase_lines` | Achat, modèle, quantité, prix unitaire                | Quantité positive                       |
| `budgets`        | Exercice, catégorie, montant prévu                    | Un budget par exercice et par catégorie |

Les mouvements et les changements de composants n'ont pas de table propre : ce sont des événements du journal, et l'état courant reste sur `equipment`. Cela suffit au besoin et évite deux sources de vérité. [PROPOSITION]

## Dictionnaire de données

Voici le dictionnaire des deux tables centrales. Le dictionnaire complet sera généré à partir des commentaires du schéma dans `DATA_DICTIONARY.md`, pour qu'il ne diverge jamais du code.

### `equipment` : l'objet physique et son état courant

| Colonne                     | Type         | Vide | Description                                                                                                                                                                                       |
| --------------------------- | ------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | uuid         | Non  | Clé technique, `uuidv7()`                                                                                                                                                                         |
| `internal_code`             | text         | Non  | Identifiant interne affiché et imprimé, par exemple BAU-00042 ; immuable (RM-12, D-24)                                                                                                            |
| `model_id`                  | uuid         | Non  | Modèle                                                                                                                                                                                            |
| `manufacturer_id`           | uuid         | Non  | Fabricant du modèle, recopié et garanti par une clé composite ; sert à l'unicité du n° de série                                                                                                   |
| `parent_equipment_id`       | uuid         | Oui  | Ensemble auquel le composant est rattaché (D-08)                                                                                                                                                  |
| `serial_number`             | text         | Oui  | N° de série du fabricant                                                                                                                                                                          |
| `serial_missing_reason`     | text         | Oui  | Non fourni, illisible ou à saisir ; renseigné si et seulement si le n° de série est vide                                                                                                          |
| `lot_number`                | text         | Oui  | N° de lot du fabricant                                                                                                                                                                            |
| `manufactured_on`           | date         | Oui  | Date de fabrication                                                                                                                                                                               |
| `manufactured_on_precision` | text         | Oui  | Jour, mois ou année : précision réelle de la date                                                                                                                                                 |
| `purchased_on`              | date         | Oui  | Date d'achat                                                                                                                                                                                      |
| `first_use_status`          | text         | Non  | Jamais utilisé ou en service                                                                                                                                                                      |
| `first_used_on`             | date         | Oui  | Date de mise en service ; vide et « en service » signifie date inconnue                                                                                                                           |
| `first_used_on_precision`   | text         | Oui  | Jour, mois ou année, comme pour la fabrication. Ajoutée le 05/12 : la mise en service se saisit au mois, enregistrée au 1er du mois ; la date limite part de la date la plus tôt possible (RM-32) |
| `length_m`                  | numeric(5,1) | Oui  | Longueur actuelle, pour les types qui la suivent (cordes)                                                                                                                                         |
| `site_id`                   | uuid         | Oui  | Site de stockage ; vide : l'équipement sert sur l'ensemble des sites (03/12)                                                                                                                      |
| `location_id`               | uuid         | Oui  | Emplacement précis                                                                                                                                                                                |
| `color_code_id`             | uuid         | Oui  | Repère couleur du club ; il vient du lieu (site ou emplacement), validé le 03/12                                                                                                                  |
| `physical_condition`        | text         | Non  | Neuf, bon, usé, endommagé, hors d'usage                                                                                                                                                           |
| `safety_status`             | text         | Non  | Statut enregistré : autorisé, à contrôler, immobilisé, rebuté                                                                                                                                     |
| `availability`              | text         | Non  | Disponible, réservé, emprunté, en maintenance, introuvable                                                                                                                                        |
| `is_loanable`               | boolean      | Non  | Interrupteur par unité, en plus de la modalité du type                                                                                                                                            |
| `end_of_life_on`            | date         | Oui  | Date limite calculée, en cache (D-22) ; vide = indéterminée                                                                                                                                       |
| `end_of_life_rule_id`       | uuid         | Oui  | Version de règle qui a produit la date limite                                                                                                                                                     |
| `next_inspection_due_on`    | date         | Oui  | Prochaine échéance de contrôle, en cache                                                                                                                                                          |
| `custom_values`             | jsonb        | Non  | Valeurs des champs personnalisés, validées par leurs définitions                                                                                                                                  |
| `purchase_line_id`          | uuid         | Oui  | Ligne d'achat d'origine                                                                                                                                                                           |
| `purchase_price_cents`      | integer      | Oui  | Prix d'achat, y compris pour le matériel importé sans achat ; vide si inconnu, jamais 0                                                                                                           |
| `notes`                     | text         | Oui  | Observations libres                                                                                                                                                                               |
| `created_at`, `updated_at`  | timestamptz  | Non  | Horodatage technique                                                                                                                                                                              |
| `version`                   | integer      | Non  | Verrouillage optimiste                                                                                                                                                                            |

**Ajouts du 05/12, après la démonstration au club** (à créer avec les migrations de F2 ; noms de colonnes à fixer avec la première migration) :

- `physical_condition` : un contrôle non conforme note usé, endommagé ou hors d'usage, jamais bon, et neuf seulement au contrôle de mise en service (produit défectueux à la sortie d'usine). Modifié le 07/12 (Q69) : la règle suit la nature de l'anomalie ouverte ; un dégât constaté note usé, endommagé ou hors d'usage, jamais bon ; sinon, bon reste possible ; neuf reste permis au contrôle de mise en service, quelle que soit la nature (contrôle par l'API, pas par un CHECK).
- Emprunts : un lieu de retour facultatif (site, puis emplacement de ce site), au prêt perso comme à la remise d'une sortie officielle ; la date de retour devient obligatoire au prêt perso (RM-20 modifiée).
- Contrôles : la date du contrôle peut être antidatée, jamais future ni antérieure à la date de fabrication connue, le moment de la saisie restant dans l'événement (`recorded_at`) ; le contrôle garde la liste des points cochés d'un coup par « Tout conforme ».
- Documents : une photo de contrôle peut désigner le point de la liste de contrôle qu'elle illustre, le rattachement restant au contrôle seul (D-23).
- Étiquettes (06/12) : `physical_identifiers` reçoit `printed_at`, `printed_by`, `confirmed_at`, `confirmed_by` (premier scan du QR par la caméra), `removed_at` et `removal_reason` (`reprinted` ou `label_missing`) ; trois états en découlent : sans étiquette, imprimée, confirmée. Le journal reçoit le type d'événement « étiquette manquante », sans effet sur le verdict.

### `events` : le journal, en ajout seul

| Colonne                                                 | Type        | Vide | Description                                                                 |
| ------------------------------------------------------- | ----------- | ---- | --------------------------------------------------------------------------- |
| `id`                                                    | uuid        | Non  | `uuidv7()`, donc trié dans l'ordre de création                              |
| `equipment_id`                                          | uuid        | Non  | Équipement concerné : le journal est la fiche de vie                        |
| `event_type`                                            | text        | Non  | Un des 23 types ci-dessous                                                  |
| `occurred_at`                                           | timestamptz | Non  | Moment réel de l'événement, qui peut précéder la saisie                     |
| `recorded_at`                                           | timestamptz | Non  | Moment de la saisie                                                         |
| `actor_user_id`                                         | uuid        | Oui  | Auteur ; vide pour le système (recalcul)                                    |
| `reason`                                                | text        | Oui  | Motif, obligatoire pour toute levée de restriction (RM-04)                  |
| `payload`                                               | jsonb       | Non  | Détails propres au type, dont les valeurs avant et après d'une modification |
| `loan_id`, `inspection_id`, `anomaly_id`, `disposal_id` | uuid        | Oui  | Lien vers l'opération d'origine                                             |
| `corrects_event_id`                                     | uuid        | Oui  | Événement annulé ou corrigé (RM-07)                                         |

Types d'événements : création, modification, mise en service, contrôle, anomalie signalée, immobilisation, remise en service, emprunt, retour, mouvement, composant rattaché, composant détaché, composant remplacé, longueur modifiée (coupe), départ en maintenance, retour de maintenance, déclaré introuvable, retrouvé, rebut proposé, rebut approuvé, rebut annulé, date limite recalculée, correction.

## Contraintes, index et intégrité

Les règles qui ne doivent jamais être violées sont garanties par la base elle-même, pas seulement par le code. Un bug applicatif ne peut donc pas prêter deux fois la même corde.

### Garanties portées par la base

| Garantie                                           | Mécanisme PostgreSQL                                                                                     | Règle |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----- |
| Un équipement n'est emprunté qu'une fois à la fois | Index unique partiel sur `loan_lines(equipment_id)` pour les lignes non rendues                          | RM-03 |
| N° de série unique par fabricant                   | Index unique partiel sur `equipment(manufacturer_id, serial_number)` quand le n° est renseigné           | RM-11 |
| Fabricant cohérent avec le modèle                  | Clé étrangère composite `(model_id, manufacturer_id)` vers `models`                                      | RM-11 |
| N° de série absent toujours motivé                 | CHECK : n° vide si et seulement si motif renseigné                                                       | RM-11 |
| Composition sur un seul niveau                     | CHECK parent différent de soi ; déclencheur qui refuse un parent lui-même rattaché                       | D-08  |
| Journal inaltérable                                | Déclencheur qui refuse toute modification ou suppression dans `events` ; rôle applicatif sans ces droits | RM-07 |
| Un seul QR actif par équipement, jamais partagé    | Deux index uniques partiels sur `physical_identifiers` pour les identifiants actifs                      | RM-12 |
| Document rattaché à un seul objet                  | CHECK : exactement une clé de rattachement renseignée                                                    | D-23  |
| Une participation par adhérent et par exercice     | Contrainte d'unicité                                                                                     | RM-18 |
| Emprunt de sortie lié à une sortie                 | CHECK : sortie renseignée si et seulement si l'emprunt est de sortie officielle                          | RM-19 |
| Versions de règles sans chevauchement              | Contrainte d'exclusion sur la portée et la période de validité (extension `btree_gist`)                  | RM-09 |
| Un seul rebut en cours par équipement              | Index unique partiel sur `disposals` pour les statuts proposé et approuvé                                | RM-06 |
| Aucune suppression en cascade                      | Clés étrangères en `ON DELETE RESTRICT`                                                                  | RM-14 |

Ce que la base ne peut pas vérifier seule (habilitation du contrôleur à la date, modalité d'emprunt, participation de l'exercice, transitions de statut) est vérifié par les services métier, dans la même transaction que l'écriture.

### Index

| Table                 | Index                                                                                          | Usage                            |
| --------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------- |
| `equipment`           | Modèle ; site et disponibilité ; statut ; date limite ; échéance de contrôle ; ensemble parent | Listes filtrées, tableau de bord |
| `equipment`           | Trigrammes (`pg_trgm`) sur le code interne et le n° de série                                   | Recherche partielle              |
| `events`              | Équipement et date décroissante ; type et date                                                 | Fiche de vie, journal            |
| `loans`, `loan_lines` | Emprunteur et statut ; sortie ; emprunt                                                        | Emprunts en cours                |
| `inspections`         | Équipement et date décroissante                                                                | Dernier contrôle                 |
| `anomalies`           | Équipement, partiel sur les anomalies ouvertes                                                 | Files de travail                 |
| `reservations`        | Site et période, partiel sur les réservations actives                                          | Calcul de disponibilité          |

Aucun index n'est prévu sur les champs personnalisés (`jsonb`) : on en ajoutera un seulement si un filtre réel le demande.

## Historisation et valeurs inconnues

L'état courant vit dans les tables, l'histoire dans `events`. Les deux sont écrits dans la même transaction par le service métier (D-09) : aucune modification ne peut exister sans sa trace.

### Historisation

- **Modification d'une fiche** : un événement « modification » conserve les valeurs avant et après des seuls champs changés.
- **Règles de durée de vie et modèles de contrôle** : une version déjà utilisée n'est jamais modifiée, on en crée une nouvelle. Un contrôle garde la version de checklist appliquée, une date limite garde la version de règle qui l'a produite.
- **Référentiels** : archivés, jamais supprimés ; un type archivé reste lisible sur les fiches anciennes.
- **Emprunteurs et RGPD** : un emprunteur peut être anonymisé (nom et email effacés) sans casser les fiches de vie, qui ne gardent que son identifiant. [QUESTION] La durée de conservation des données d'emprunteurs reste à fixer avec le club (Q28).

### Valeurs inconnues

Aucune valeur conventionnelle de type « N/A » ou 0 ne remplace une information manquante.

| Situation                                    | Représentation                                           | Effet                                                                                        |
| -------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| N° de série absent                           | Vide, avec un motif : non fourni, illisible, à saisir    | Pas de contrôle de doublon                                                                   |
| Date de fabrication approximative            | Date et précision, par exemple 2021-01-01 à l'année près | Le calcul retient l'hypothèse la plus prudente : le 1er janvier pour une précision à l'année |
| Date de fabrication inconnue                 | Vide                                                     | Date limite indéterminée et alerte « fiche à compléter » (RM-08)                             |
| En service, date de mise en service inconnue | « En service » et date vide                              | Les durées depuis la première utilisation sont indéterminées                                 |
| Jamais utilisé                               | « Jamais utilisé » et date vide                          | Seules les durées depuis la fabrication et de stockage s'appliquent                          |
| Prix inconnu                                 | Vide                                                     | Exclu de la valeur du parc, signalé comme manquant                                           |
| Email inconnu                                | Vide                                                     | Pas de rappel par email                                                                      |
| Longueur de corde inconnue                   | Vide                                                     | Alerte « fiche à compléter »                                                                 |

[VALIDÉ le 26/11] La règle de prudence de la deuxième ligne est une règle de calcul nouvelle (RM-32). Elle avance la date limite plutôt que de la retarder quand la précision manque.

## Dates calculées et statut effectif

Les règles de calcul ne sont écrites qu'une fois, dans le module de règles métier en TypeScript. La base ne fait que comparer des dates déjà calculées à la date du jour (D-22).

### Ce qui est calculé, et quand

| Donnée en cache                           | Calculée par                                                                                                                | Recalculée quand                                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `end_of_life_on` et `end_of_life_rule_id` | Module de règles : règle la plus spécifique (RM-09), date la plus proche (RM-08), prudence sur les dates imprécises (RM-32) | Création, modification d'une date, mise en service, changement de composant, nouvelle version de règle |
| `next_inspection_due_on`                  | Date du dernier contrôle conforme + périodicité (RM-30)                                                                     | Chaque contrôle conforme                                                                               |
| Dates d'un ensemble                       | Les plus proches parmi celles de ses composants (RM-10)                                                                     | Chaque changement sur un composant                                                                     |

Une nouvelle version de règle déclenche un recalcul en tâche de fond. Chaque date limite modifiée écrit un événement « date limite recalculée », avec l'ancienne et la nouvelle date.

### Statut effectif et verdicts

Une vue SQL, `equipment_effective_status`, sert les listes et le tableau de bord :

| Valeur          | Définition                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statut effectif | Statut enregistré s'il est « immobilisé » ou « rebuté » ; sinon « à contrôler » si le type exige un contrôle et que l'échéance est vide ou dépassée ; sinon le statut enregistré |
| Utilisable      | Statut effectif « autorisé », date limite connue et non dépassée, aucun composant non utilisable                                                                                 |
| Prêtable        | Utilisable, disponibilité « disponible », interrupteur d'emprunt actif, modalité compatible, pas rattaché à un ensemble                                                          |

[RISQUE] Ces verdicts existent donc deux fois : dans la vue SQL et dans le module TypeScript, qui sert la fiche d'un équipement. Un test automatique compare les deux sur tout le jeu fictif à chaque modification, pour qu'ils ne divergent jamais (R2 du cadrage).

[VALIDÉ le 07/12] Statut de sécurité affiché et RM-34 (phase B, section 4) : la vue `equipment_effective_status` (et le module TypeScript) donne une valeur calculée de plus, « non autorisé » (`not_authorized`), avec sa raison (`end_of_life`, `end_of_life_unknown`, `component_unusable`, et depuis le 07/12 checklist_missing pour un type EPI créé sans liste de contrôle), entre « immobilisé » et « à contrôler ». Elle n'est jamais écrite dans `equipment.safety_status`, dont le CHECK garde ses quatre valeurs. RM-34 : le service qui enregistre une modification de date recalcule la date limite ; si une fin de vie disparaît, il écrit dans la même transaction `safety_status = 'to_inspect'` et un événement avec le motif « fin de vie levée par une modification de date ». Le test de concordance couvre la nouvelle valeur et ses raisons. [PROPOSITION du 07/12] Modalité d'emprunt sur trois niveaux : la colonne de \`equipment_types\` devient facultative, \`equipment\` reçoit \`loan_mode\` (vide = comme le modèle), la modalité effective est la plus précise et, sans aucune valeur, non empruntable ; la vue la calcule. Anomalies [PROPOSITION du 07/12] : \`anomalies\` reçoit \`nature\` (\`damage\`, \`event\`, \`other\`), \`declared_condition\` et \`declared_by\` (état physique déclaré au signalement, obligatoire pour un dégât constaté : usé, endommagé, hors d'usage) et \`decided_condition\` (état confirmé ou corrigé à la décision). Sorties : \`outings\` reçoit \`approval_mode\` (\`president\` validée par le président, \`noted\` validation notée par un encadrant ou le responsable du matériel) et \`approval_noted_by\`.

[VALIDÉ le 27/11] Un équipement en maintenance ou introuvable reste « Utilisable » : seule la disponibilité bloque le prêt. L'affichage de ces verdicts (huit cas, du plus favorable au plus grave) est décrit dans le composant Verdict du [design system](design-system/README.md).

[VALIDÉ le 29/11] Deux demandes du club pilote, décrites en phase B (RM-33 et OPS-02) :

- Fin de vie proche (RM-33) : prêtable, et date limite moins date du jour inférieure ou égale au délai du club. Une colonne s'ajoute à club_settings, le délai « fin de vie proche », 15 jours par défaut. Ce verdict d'information se calcule avec les autres, dans la vue et dans le module, sous le même test de concordance.
- Unité voisine (OPS-02) : aucune table nouvelle. Une requête sur l'identifiant cherche le même code de type et le numéro voisin, par défaut sur le même site et hors rebutés ; les options « Inclure les autres sites » et « Tout voir » lèvent ces deux filtres (réponse du 29/11 à Q37). Le mode d'accès à la fiche (scan, glissement, recherche) est noté dans le payload des événements écrits ensuite, sans changer le schéma.
- Scan exigé (Q38, réponse du 29/11) : une colonne booléenne s'ajoute à club_settings, fausse par défaut. Vraie, l'application demande un scan avant d'enregistrer un contrôle ou un prêt sur une fiche ouverte sans scan.

[VALIDÉ le 03/12] Gravité d'une anomalie (Q39, décrite en phase B) : la colonne gravité de la table des anomalies prend trois valeurs, mineure, majeure et critique. Une anomalie majeure ou critique écrit aussi l'événement « immobilisation » dans la même transaction.

[VALIDÉ le 02/12] Deux questions nées du codage des règles en F1 : les deux propositions sont retenues, avec les choix de lecture H1 à H5. Le détail est dans docs/06-regles-metier.md du dépôt.

- Q42. Matériel sans date limite : une date limite vide vaut aujourd'hui « indéterminée », donc À compléter, ni utilisable ni prêtable. Les raquettes, qui ne sont pas des EPI, ou un produit métallique dont la notice annonce une durée illimitée seraient alors impossibles à prêter. Proposition : une règle de durée de vie peut dire « illimitée », sur la foi de la notice ; un type qui n'est pas un EPI et n'a pas de règle n'a pas de date limite. La base distingue alors « sans date limite » de « indéterminée ».
- Q43. RM-09, « entre norme et fabricant, la plus contraignante » : deux règles de même portée ne peuvent pas être valides le même jour, donc une règle de norme et une règle de fabricant ont des portées différentes, et « la plus spécifique » retiendrait toujours celle du fabricant. Proposition : chaque règle indique sa source ; on retient la plus spécifique de chaque source, puis la date la plus proche des deux.

Conséquences pour le modèle : lifespan_rules reçoit une colonne source (norme ou fabricant) et accepte une règle « illimitée », sans durée ; equipment reçoit l'état de sa date limite (connue, indéterminée, sans date limite), pour que la vue equipment_effective_status distingue les deux derniers cas. Seul « indéterminée » empêche l'utilisation.

[QUESTION du 02/12] Trois points nés du jeu de données fictives. Le détail est dans docs/06-regles-metier.md du dépôt.

- H6 [HYPOTHÈSE] : un type sans modèle de contrôle (raquettes, DVA) n'a pas de contrôle de mise en service possible ; il démarre Autorisé, par exception à RM-26. Les composants d'une dégaine sont contrôlés avec elle.
- Q44 : le délai d'emprunt long (RM-20) n'a pas de valeur par défaut. Les données fictives prennent 30 jours ; quelle valeur pour le club ?
- Q45 : le DVA est-il suivi comme un EPI ? Dans les données fictives, non : ni date limite ni contrôle.

## Plan de migrations et données initiales

Onze migrations versionnées créent le schéma dans l'ordre des dépendances. Elles sont générées depuis le schéma de l'ORM, relues, appliquées uniquement vers l'avant, et jamais modifiées une fois fusionnées. Le schéma ayant été créé en une fois, la première migration, 0000_init, regroupe les onze ; chaque changement suivant ajoute la sienne (H234, PR #68).

1. `0001_extensions` : `citext`, `pg_trgm`, `btree_gist`.
2. `0002_reference` : paramètres du club, catégories, types, sous-types, fabricants, fournisseurs, sites, emplacements, codes couleur, définitions de champs.
3. `0003_catalog` : modèles, composition type, règles de durée de vie, modèles de contrôle et leurs points ; clé des types vers les modèles de contrôle.
4. `0004_access` : utilisateurs, rôles, permissions, liaisons, habilitations, préférences de notification, vues enregistrées.
5. `0005_finance` : achats, lignes d'achat, budgets.
6. `0006_equipment` : équipements, identifiants physiques.
7. `0007_safety` : contrôles, résultats, anomalies, rebuts.
8. `0008_loans` : emprunteurs, participations, sorties, réservations et lignes, emprunts et lignes ; clé des anomalies vers les lignes d'emprunt.
9. `0009_journal_documents` : journal et déclencheur d'ajout seul, documents ; clé des habilitations vers leur justificatif.
10. `0010_notifications` : notifications, file d'emails.
11. `0011_views` : statut effectif, disponibilité par type et par site.

### Données initiales

| Jeu                      | Contenu                                                                                                                                                                                                                                                                                                                                          | Environnements                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Permissions et rôles     | 19 permissions d'origine plus outing.approve, reservation.request, reservation.approve, membership.write et label.print (18/12, Q93 : administrateur, responsable du matériel, encadrant), soit 24 ; 6 rôles par défaut depuis le 07/12 (Administrateur, Président, Responsable du matériel, Encadrant, Trésorier, Adhérent ; phase B section 7) | Tous                                                |
| Paramètres du club       | Exercice d'octobre à septembre, horizons de 12 et 24 mois, périodicité de 12 mois                                                                                                                                                                                                                                                                | Tous                                                |
| Checklists de contrôle   | Critères issus des recommandations FFME, version marquée « à remplacer » (Q22)                                                                                                                                                                                                                                                                   | Tous                                                |
| Données de démonstration | Scénarios de la section suivante                                                                                                                                                                                                                                                                                                                 | Développement, démo, recette ; jamais en production |

Les données de démonstration ont une seule source, un paquet partagé. Il alimente à la fois l'API simulée du prototype et la base de recette : le club verra les mêmes situations dans les deux.

## Jeu de données fictives par scénarios

Le jeu fictif compte environ 120 équipements principaux sur les 2 sites, plus les 120 composants de 40 dégaines, 25 emprunteurs, 3 sorties et deux ans d'historique. Chaque scénario place au moins un équipement dans une situation qu'un parcours doit montrer.

| #   | Scénario                                                                    | Parcours et règles illustrés |
| --- | --------------------------------------------------------------------------- | ---------------------------- |
| S1  | Baudriers d'Aplemont dont le contrôle annuel est échu                       | P1, P7 ; RM-02               |
| S2  | Casque dont la date limite tombe dans 8 mois (obsolescence N-1)             | P10 ; RM-22                  |
| S3  | Corde de 70 m coupée à 66 m après une usure en bout                         | P2 ; RM-23                   |
| S4  | Dégaine dont la sangle a été remplacée l'an dernier, date limite recalculée | P8 ; RM-15                   |
| S5  | Dégaine avec un mousqueton non conforme, donc ensemble immobilisé           | P7 ; RM-10                   |
| S6  | Emprunt perso de raquettes en retard, emprunteur avec email                 | P6, notifications ; RM-25    |
| S7  | Adhérent sans participation pour l'exercice en cours                        | P5 ; RM-18                   |
| S8  | Sortie falaise validée avec une réservation de 6 cordes et 24 dégaines      | P3, P4 ; RM-19, RM-27        |
| S9  | Corde empruntée dont l'échéance de contrôle est passée pendant l'emprunt    | P1 ; RM-31                   |
| S10 | Tentative d'emprunt perso d'un baudrier, réservé aux sorties officielles    | P5 ; RM-17                   |
| S11 | Baudrier importé sans date de fabrication, date limite indéterminée         | P1 ; RM-08                   |
| S12 | Rebut proposé en attente de validation par un administrateur                | P8 ; RM-06                   |
| S13 | Dix casques neufs, « à contrôler » avant mise en service                    | P9 ; RM-26                   |
| S14 | DVA déclaré introuvable après une sortie raquettes                          | P1 ; disponibilité           |
| S15 | Utilisateur trésorier et éditeur, sans habilitation EPI                     | Droits ; cumul de rôles      |

Les noms des emprunteurs sont inventés ; aucune donnée réelle du club n'entre dans le prototype.

## Décisions à arbitrer au jalon J3

Cinq décisions de modélisation, une règle de calcul et une question RGPD sont à trancher. Les décisions techniques D-25 à D-29 sont dans le document de phase D.

| ID    | Décision                          | Ma recommandation                                                                       | Ton arbitrage          |
| ----- | --------------------------------- | --------------------------------------------------------------------------------------- | ---------------------- |
| D-20  | Clés primaires                    | `uuid` généré par `uuidv7()`                                                            | Recommandation retenue |
| D-21  | Listes de valeurs                 | `text` et CHECK pour les statuts fixés par le code ; tables pour les listes du club     | Recommandation retenue |
| D-22  | Dates calculées                   | Calcul en TypeScript, cache en base, vue SQL pour les listes                            | Recommandation retenue |
| D-23  | Rattachement des documents        | Une table, une clé par objet possible, CHECK « exactement une »                         | Recommandation retenue |
| D-24  | Identifiant interne et QR         | Révisée le 25 novembre : code BAU-00042, QR contenant le code seul (voir phase D, D-30) | Recommandation retenue |
| RM-32 | Prudence sur les dates imprécises | Retenir la date la plus tôt possible                                                    | Recommandation retenue |

#### D-20 : clés primaires

- **Options** : entier séquentiel (compact, mais devinable et créé seulement par la base) ; `uuid` v4 (aléatoire, index fragmenté) ; `uuid` v7 (ordonné dans le temps, intégré à PostgreSQL 18).
- **Recommandation** : `uuid` v7. L'API simulée du prototype peut créer des identifiants identiques à ceux du serveur, et une future fusion de données entre clubs reste possible sans collision.

#### D-21 : listes de valeurs

- **Options** : types `enum` PostgreSQL (ajouter une valeur demande une migration délicate) ; `text` avec CHECK ; tout en tables de référence.
- **Recommandation** : `text` avec CHECK pour ce que le code interprète (statuts, natures d'événement) ; tables pour ce que le club fait évoluer (types, sites, couleurs). Mettre les statuts en tables laisserait croire qu'on peut en ajouter sans changer le code.

#### D-22 : dates calculées

- **Options** : calcul en SQL à chaque lecture (les règles de durée de vie deviennent du SQL complexe) ; calcul uniquement en TypeScript (impossible de filtrer ou compter en base) ; calcul en TypeScript avec cache en base.
- **Recommandation** : cache en base, recalculé à chaque changement et tracé dans le journal. La règle n'existe qu'en un seul endroit, testé.

#### D-23 : rattachement des documents

- **Options** : table polymorphe (nature d'objet et identifiant, sans clé étrangère) ; une table de liaison par objet (6 tables de plus) ; une table avec une clé étrangère par objet et un CHECK.
- **Recommandation** : la troisième. L'intégrité référentielle est complète avec une seule table.

#### D-24 : identifiant interne et contenu du QR

- **Options** : numéro seul ; code du type et numéro (BAU-00042) ; dans le QR, le code seul ou une adresse web contenant le code.
- **Recommandation** : BAU-00042, avec le code du type à la création et un numéro unique pour tout le parc, jamais modifié même si le type change. Le QR contient l'adresse web de la fiche : scanné avec l'appareil photo du téléphone, il ouvre directement l'application ; le scanner intégré lit la même adresse.
- **Conséquence** : le nom de domaine de l'application doit être fixé avant d'imprimer les premières étiquettes réelles, car il sera gravé dans chaque QR.

**Révision du 25 novembre 2026, retenue le même jour (orientation O-06 du cadrage)** : avec un seul utilisateur qui scanne depuis l'application, ouvrir la fiche avec l'appareil photo du téléphone apporte peu. Je recommande désormais un QR qui contient seulement le code. Les étiquettes restent alors valables quel que soit l'hébergeur ou le nom de domaine, et le nom du club imprimé à côté identifie le propriétaire d'un objet perdu. Le détail est dans la [phase D](04-architecture-technique.md), section « Hébergement et nom de domaine ».

### Question RGPD

| #   | Question                                                                                                                                                                                                                                                                                                                                                                                                                        | À qui |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Q28 | Combien de temps garder les données d'un emprunteur après son dernier emprunt, avant anonymisation ? Réponse du 26/11 : durée paramétrable par le club (PAR-09), par défaut 3 ans après le dernier emprunt [VALIDÉ le 03/12, annoncé dans la mention d'information]. La fiche de gestion EPI (annexe III-27) ne mentionne pas les emprunteurs : sa conservation 3 ans après le rebut n'impose donc pas de garder leur identité. | Club  |

## Comptes adhérents et réservation perso (07/12)

[PROPOSITION] Traduction de la section 11 de la phase B. Ces changements sont à intégrer au schéma avant la première migration de F2.

| Table                                | Changement                                                                                                                                                                                                                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `borrowers`                          | `user_id` (compte lié) devient le lien d'un adhérent à son compte ; ajout de `adult_confirmed_at` (confirmation de majorité, vide si non confirmée). Pas de date de naissance.                                                                                                         |
| `users`                              | Invitation : `invited_at`, `invited_by`, `activated_at`.                                                                                                                                                                                                                               |
| `roles`, `permissions`               | Rôle « Adhérent » ; permissions `reservation.request` (adhérent), `reservation.approve` (responsable du matériel), `membership.write` (trésorier, administrateur).                                                                                                                     |
| `licences` (nouvelle)                | Emprunteur, exercice, date de paiement, saisie par ; une par emprunteur et par exercice. La cotisation emprunt reste dans `participations`.                                                                                                                                            |
| `qualification_types` (nouvelle)     | Liste des diplômes paramétrée par le club : nom, ordre, archivage.                                                                                                                                                                                                                     |
| `borrower_qualifications` (nouvelle) | Emprunteur, diplôme, déclaré le ; déclaratif, facultatif.                                                                                                                                                                                                                              |
| `reservations`                       | Une réservation perso porte sur un emprunteur sans sortie (déjà permis) ; ajout de `kind` (sortie officielle, sortie perso), `outing_place` (lieu de la sortie perso), statuts `requested`, `approved`, `refused` en plus des existants, `decided_by`, `decided_at`, `refusal_reason`. |
| `sites`                              | `lends_equipment` (booléen, 06/12) : seul un site qui prête rend ses équipements prêtables ; la vue `equipment_effective_status` en tient compte.                                                                                                                                      |
| `models`                             | `outing_margin_days` (entier, vide = paramètre du club ; 06/12).                                                                                                                                                                                                                       |
| `events`                             | Types « réservation demandée », « réservation acceptée », « réservation refusée ».                                                                                                                                                                                                     |

Questions ouvertes : Q65, Q67 et Q68 de la phase B (Q66 répondue le 07/12 : des quantités par type).

### Réservation perso sur plusieurs sites, annulation et clôture d'une anomalie (12/12 et 15/12)

[PROPOSITION] Traduction des décisions du 12/12 (phase B, fin de la section 11) et de Q83, telles que le prototype les a construites (PR #54). À intégrer au schéma avant la première migration de F2.

| Table                                | Changement                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reservation_sites` (nouvelle)       | Les sites cochés par l'adhérent dans sa demande : réservation, site ; clé primaire sur le couple. Un site qui prête seulement (`sites.lends_equipment`), vérifié par l'API.                                                                                                                                                                 |
| `reservation_allocations` (nouvelle) | La répartition décidée à l'acceptation : réservation, type, site, quantité (> 0) ; unique sur (réservation, type, site). La somme par type égale la quantité acceptée. Une réservation acceptée compte sur le stock de chaque site selon cette table ; une demande en attente compte sur ses sites cochés, dans l'ordre du registre (H179). |
| `reservations`                       | `site_id` devient le lieu de remise, choisi à l'acceptation ; statut `cancelled` en plus des existants, avec `cancelled_by`, `cancelled_at`, `cancellation_reason` (obligatoire quand le responsable annule).                                                                                                                               |
| `reservation_events`                 | Valeur « réservation annulée » (Q73).                                                                                                                                                                                                                                                                                                       |
| `events`                             | Type « anomalie close, reste en service » (Q80, proposition du 15/12), avec le motif et l'auteur ; le statut de sécurité n'est pas modifié.                                                                                                                                                                                                 |

La disponibilité se calcule ainsi : d'abord les réservations fermes (sorties officielles, réservations perso acceptées, réparties par site), puis les demandes en attente dans l'ordre de leur envoi (Q72). Ce calcul reste dans le module TypeScript et dans la vue, sans être stocké.

**Tout emprunt dans une sortie (Q88, 15/12)** [PROPOSITION] : un prêt perso sans réservation crée sa sortie perso (PR #56). Dans `reservations`, `outing_place` devient facultatif et une colonne `created_by_loan` (booléen, faux par défaut) marque une sortie créée par un prêt. Dans `loans`, un CHECK impose `reservation_id` non nul pour un emprunt perso ; un emprunt de sortie officielle porte déjà sa sortie. Le titre « Sortie perso de T. Perrin » et l'état de la sortie (à remettre, en cours, à récupérer, terminée) sont calculés, jamais stockés.

**Panier et mouvement groupé (Q91, 15/12)** [PROPOSITION] : traduction de la PR #57.

| Table                     | Changement                                                                                                                                                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basket_items` (nouvelle) | Le panier de chaque utilisateur : `user_id`, `equipment_id`, `added_at` ; clé primaire (`user_id`, `equipment_id`), lu dans l'ordre d'entrée. Supprimé en cascade avec l'utilisateur. Pas de permission propre : chaque action groupée demande la permission de son parcours. |
| `movements`               | Un mouvement groupé n'est qu'une suite de mouvements unitaires, un par équipement, avec lieu de départ et d'arrivée ; un ensemble déplacé emmène ses composants rattachés, chacun avec son mouvement (H202). Aucune table de plus.                                            |
| `events`                  | Colonne `from_basket` (booléen, faux par défaut) sur les événements des six opérations lancées depuis le panier, pour la traçabilité ; elle ne change aucune règle.                                                                                                           |

Une file de contrôle n'est pas stockée : elle se recalcule depuis le panier ou depuis les contrôles à faire.

**Nom interne et durée de vie donnée sur téléphone (16/12)** [PROPOSITION] : `equipment.internal_name` (texte, 80 caractères au plus, facultatif, non unique), indexé pour la recherche de l'Inventaire. Une durée de vie donnée sur téléphone devient une règle de `lifespan_rules` au niveau du type, avec l'une ou les deux durées déjà prévues par la table (depuis la fabrication, depuis la première utilisation) et sa source (notice du fabricant) ; avec les deux, la date limite est la plus proche, comme pour toute règle. Le doublon de n° de série reste refusé par l'unicité partielle (409 dans l'API).

## Écarts retenus avec la base réelle (PR #68, 24/12)

La PR #68 a créé ce modèle dans PostgreSQL 18 : 50 tables, et une vue `equipment_effective_status` qui donne le même verdict que `evaluateVerdict` pour les 290 équipements du jeu fictif, à sept dates. Les écarts ci-dessous sont des hypothèses du dépôt (docs/06) ; Q110 et Q111 ont été validées le 25/12.

| Objet                                  | Écart                                                                                                                                    | Référence             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Vue `equipment_effective_status`       | Lit la date du jour donnée par l’API pour la transaction (`app_today()`) ; sans elle, le jour à Paris                                    | H235                  |
| `sites`                                | `sort_order` ajouté : l’ordre du registre du club                                                                                        | H236                  |
| `locations`                            | `code` devient facultatif : le registre n’en a pas                                                                                       | H236                  |
| `documents`                            | `ppe_qualification_id` ajouté ; `ppe_qualifications` n’a plus de clé vers `documents` (un document, un seul objet, D-23)                 | H237                  |
| `reservation_lines`                    | `accepted_quantity` : la quantité acceptée quand elle est réduite (Q81) ; `quantity` reste la quantité demandée                          | H239                  |
| `loans`                                | La date de retour d’un prêt perso (RM-20) est vérifiée par l’API, pas par un CHECK                                                       | H240                  |
| `outings`, `reservations`, `anomalies` | `version` ajoutée (verrouillage optimiste)                                                                                               | Q111, validé le 25/12 |
| `club_settings`                        | Recevra le délai « à remettre » (Q87, 7 jours par défaut) et le motif facultatif d’une acceptation partielle (Q105), avec l’écran PAR-09 | Q110, validé le 25/12 |
| Journal                                | Rôle de base sans droit de modification créé au déploiement ; d’ici là, le déclencheur protège seul le journal                           | H244                  |

Les colonnes reprises du prototype (H242), les garanties ajoutées (H243) et les trois listes de valeurs encore ouvertes (Q109) sont détaillées dans docs/06.
