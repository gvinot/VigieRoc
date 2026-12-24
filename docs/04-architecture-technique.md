# Phase D — Architecture technique

> Copie du document de référence « Phase D, architecture technique », révision 49, exportée le 25 décembre 2026. Source : [document en ligne](https://claude.ai/artifact/Cn7GbDxvzDTy1892zrjBE2). Les schémas restent dans le document en ligne.

25 novembre 2026 · @Guillaume

Ce document décrit comment l'application est construite : un monolithe modulaire en TypeScript, une base PostgreSQL, et un prototype qui partage dès le départ les règles métier du futur serveur. Il se valide au jalon J3, avec la [phase C](03-modele-donnees.md).

## Statut et décisions déjà prises

Ces décisions ont été validées au cadrage et ne sont pas rediscutées ici :

| Décision | Contenu                                                        |
| -------- | -------------------------------------------------------------- |
| D-01     | Le prototype est le vrai frontend, branché sur une API simulée |
| D-03     | TypeScript de bout en bout (option 1)                          |
| D-04     | Une instance et une base par club                              |
| D-09     | État courant et journal écrits dans la même transaction        |
| D-11     | Permissions fines, rôles cumulables, habilitation EPI          |
| D-12     | Application en ligne, sans mode hors ligne en V1               |
| D-17     | QR en V1, NFC et RFID prévus seulement dans le modèle          |

Toutes les décisions de cette phase sont retenues (D-19 et D-30 le 25 novembre, D-25 à D-29 et D-31 le 26 novembre). Ce document sert de référence pour la phase F.

## Architecture applicative

Le code vit dans un seul dépôt : deux applications et quatre paquets partagés. Les règles métier forment un paquet sans aucune dépendance, utilisé à l'identique par le prototype et par l'API.

> Schéma « paquets et dépendances · 2 applications, 4 paquets » : à voir dans le document en ligne.

Le prototype et l'API appellent le même paquet de règles : un verdict affiché en démonstration est calculé par le code qui tournera en production.

### Organisation du dépôt

```text
apps/
  web/          frontend React (PWA), API simulée MSW en mode démo
  api/          serveur, un module par domaine métier
packages/
  domain/       règles pures : statuts, dates limites, verdicts (RM-xx)
  contracts/    schémas Zod, types partagés, contrat OpenAPI généré
  db/           schéma de base, migrations, données initiales
  fixtures/     scénarios fictifs (API simulée et base de recette)
docs/           01-cadrage à 08-decisions, README, ARCHITECTURE, ROADMAP…
```

### Règles de dépendance

- `domain` ne dépend de rien : ni framework, ni base, ni date système (la date du jour lui est passée). Il est donc testable seul et exécutable partout.
- `contracts` dépend seulement de `domain` ; `web` et `api` dépendent de `contracts` et de `domain`, jamais l'un de l'autre.
- Seul `api` accède à `db`, au stockage de fichiers et à l'envoi d'emails.
- `fixtures` ne sert qu'en développement, en démonstration et en recette.

### Modules métier de l'API

| Module          | Responsabilité                                                          |
| --------------- | ----------------------------------------------------------------------- |
| `catalog`       | Types, modèles, fabricants, règles de durée de vie, modèles de contrôle |
| `inventory`     | Équipements, identifiants physiques, composition, documents, import     |
| `safety`        | Contrôles, anomalies, immobilisations, rebuts                           |
| `loans`         | Emprunteurs, participations, sorties, réservations, emprunts, retours   |
| `finance`       | Achats, valeur du parc, renouvellements, budgets                        |
| `access`        | Utilisateurs, rôles, permissions, habilitations                         |
| `journal`       | Écriture et lecture des événements                                      |
| `notifications` | Préférences, notifications, file d'emails, récapitulatifs planifiés     |

Chaque requête suit le même chemin : contrôleur (validation de l'entrée), service applicatif (permission, transaction, appel au domaine, écriture de l'état et du journal), puis accès aux données. Un module n'accède jamais directement aux tables d'un autre module : il passe par son service.

## Stack détaillée

Chaque brique est choisie pour sa maturité et pour limiter le nombre d'outils qu'un développeur seul doit maîtriser. Les versions exactes seront fixées à l'initialisation du dépôt.

| Couche                 | Proposition                                                                                                                                     | Alternative écartée               | Raison                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Langage                | TypeScript strict partout                                                                                                                       | —                                 | D-03                                                                                                          |
| Frontend               | React et Vite, en PWA installable                                                                                                               | Next.js                           | Séparation nette avec l'API ; le prototype se publie comme un simple site statique                            |
| Données côté client    | TanStack Query                                                                                                                                  | État global fait main             | Cache, chargements et invalidations sans code répétitif                                                       |
| Formulaires            | React Hook Form et schémas Zod partagés                                                                                                         | Validation dupliquée              | Les mêmes règles de saisie côté écran et côté serveur                                                         |
| Composants d'interface | Tranché en phase E (design system)                                                                                                              | —                                 | Hors périmètre de la phase D                                                                                  |
| Scan QR                | Bibliothèque de décodage JavaScript dans le navigateur, testée sur iPhone et Android en F1                                                      | Application native                | Aucun magasin d'applications                                                                                  |
| API simulée            | MSW, réponses validées contre le contrat                                                                                                        | Données codées dans les écrans    | Le code du frontend reste identique en démo et en production (D-01)                                           |
| Serveur                | Node.js en version LTS et NestJS (D-25)                                                                                                         | Fastify seul, Hono                | Modules, injection de dépendances et gardes de permissions fournis par le cadre                               |
| Accès aux données      | Drizzle ORM et Drizzle Kit (D-26)                                                                                                               | Prisma                            | SQL explicite ; index partiels et contraintes avancées exprimables ; schéma TypeScript source du dictionnaire |
| Base                   | PostgreSQL 18, pour `uuidv7()` ([PostgreSQL](https://www.postgresql.org/about/press/presskit18))                                                | MySQL                             | Contraintes partielles, exclusion, `jsonb`                                                                    |
| Contrat d'API          | Zod vers OpenAPI 3.1, client typé généré pour le frontend                                                                                       | Contrat écrit à la main           | Une seule source de vérité                                                                                    |
| Authentification       | Better Auth (D-27) : email et mot de passe, sessions, limiteur de débit intégré ([Better Auth](https://better-auth.com/docs/beta/introduction)) | Code maison ; service externe     | Ne pas réécrire la sécurité ; données gardées dans notre base                                                 |
| Tâches planifiées      | File de tâches stockée dans PostgreSQL, dans le monolithe (D-29)                                                                                | Redis et une file dédiée          | Aucune infrastructure de plus pour des récapitulatifs quotidiens                                              |
| Emails                 | File `email_outbox` et fournisseur SMTP transactionnel européen                                                                                 | Envoi direct dans la requête      | Aucun email perdu si le fournisseur est indisponible                                                          |
| Notifications push     | Web Push standard par le service worker                                                                                                         | SDK propriétaire                  | Fonctionne sur Android et sur iPhone si l'application est installée                                           |
| Fichiers               | Stockage objet compatible S3, hébergé dans l'UE, envoi par URL signée                                                                           | Fichiers sur le disque du serveur | Sauvegardes et montée en charge séparées de la base                                                           |
| Tests                  | Vitest, Testcontainers (PostgreSQL), Playwright                                                                                                 | —                                 | Voir la stratégie de tests                                                                                    |
| Qualité et CI          | ESLint, Prettier, contrôle de types, GitHub Actions                                                                                             | —                                 | Exécutés à chaque modification                                                                                |
| Dépôt                  | Monorepo avec les espaces de travail pnpm (D-28)                                                                                                | Un dépôt par application          | Paquets partagés sans publication                                                                             |

## API : conventions et ressources v0

L'API est REST, décrite en OpenAPI, et ne permet jamais de modifier un statut directement : on enregistre une opération (contrôle, décision, retour), et le serveur en déduit le statut (RM-04).

### Conventions

- **Format** : JSON ; dates ISO 8601 ; montants en centimes.
- **Erreurs** : format « problem+json » (RFC 9457), avec un code métier lisible et sa raison, par exemple `loan.not_loanable` et « contrôle échu depuis 12 jours ».
- **Concurrence** : chaque modification envoie la version lue ; si un autre bénévole a modifié la fiche entre-temps, l'API refuse et l'écran propose de recharger.
- **Opérations en rafale** (scans) : une clé d'idempotence évite qu'un envoi répété sur un réseau instable n'enregistre deux fois le même retour.
- **Pagination** par curseur ; filtres et tris en paramètres de requête.
- **Versionnement** : préfixe `/v1` dès le départ.

### Ressources du contrat v0

Le contrat v0 couvre exactement les parcours du prototype ; le reste viendra après la démonstration.

| Ressource                               | Opérations                                                                              | Parcours |
| --------------------------------------- | --------------------------------------------------------------------------------------- | -------- |
| `/dashboard/summary`, `/alerts`         | Lire les indicateurs et les alertes                                                     | P1       |
| `/equipment`                            | Rechercher, filtrer, créer ; `/equipment/batch` pour la création en série               | P2, P9   |
| `/equipment/{id}`                       | Lire, modifier les données descriptives                                                 | P2       |
| `/equipment/{id}/events`                | Lire la fiche de vie                                                                    | P2       |
| `/scan/{code}`                          | Résoudre un QR : équipement, verdict et actions permises                                | P4 à P7  |
| `/models`, `/equipment-types`, `/sites` | Lire ; créer un modèle                                                                  | P9       |
| `/borrowers`                            | Rechercher, créer ; `/borrowers/{id}/participations` pour enregistrer une participation | P5       |
| `/outings`                              | Créer, lire ; `/outings/{id}/approval` pour noter la validation                         | P3       |
| `/reservations`, `/availability`        | Réserver ; calculer la disponibilité par type, site et période                          | P3       |
| `/loans`                                | Créer un emprunt de sortie ou perso, avec ses lignes                                    | P4, P5   |
| `/returns`                              | Enregistrer le retour d'une liste de codes scannés                                      | P6       |
| `/inspections`, `/inspection-templates` | Enregistrer un contrôle ; lire les checklists                                           | P7       |
| `/anomalies`                            | Signaler ; `/anomalies/{id}/decision` pour décider                                      | P8       |
| `/disposals/{id}/approval`              | Valider un rebut                                                                        | P8       |
| `/renewals`                             | Prévision par exercice, en JSON ou en CSV                                               | P10      |
| `/me`, `/me/notification-preferences`   | Profil, préférences                                                                     | PAR-10   |

## Sécurité et RGPD

La sécurité repose sur le serveur : l'interface masque ce qui n'est pas permis, mais seule l'API décide. Les bénévoles utilisent leurs téléphones personnels, donc une session doit pouvoir être coupée à distance.

| Sujet           | Mesure                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connexion       | Email et mot de passe ; sessions côté serveur dans un cookie `httpOnly`, `Secure`, `SameSite=Lax` ; limiteur de débit sur la connexion                                              |
| Téléphone perdu | Un administrateur ou l'utilisateur ferme toutes les sessions d'un compte                                                                                                            |
| Autorisations   | Une garde vérifie la permission de chaque route ; l'habilitation EPI est vérifiée en plus pour les contrôles ; les champs personnels sont retirés des réponses sans `borrower.read` |
| Entrées         | Toute entrée est validée côté serveur par les schémas Zod, même si l'écran l'a déjà validée                                                                                         |
| Traçabilité     | Journal métier (`events`) pour les équipements ; journaux techniques sans données personnelles                                                                                      |
| Secrets         | Variables d'environnement, jamais dans le dépôt                                                                                                                                     |
| Dépendances     | Alertes automatiques de vulnérabilité et mises à jour mensuelles                                                                                                                    |
| Transport       | HTTPS partout, en-têtes de sécurité standard                                                                                                                                        |

### RGPD

- **Minimisation** : pour un emprunteur, seulement le nom, la nature (adhérent ou encadrant), l'email facultatif et le n° de licence facultatif. Ni téléphone, ni date de naissance.
- **Information** : au moment où un email est saisi, l'écran rappelle à quoi il sert ; la date d'information est enregistrée.
- **Conservation** : anonymisation des emprunteurs inactifs après une durée paramétrable par le club (Q28, PAR-09), par défaut 3 ans après le dernier emprunt [VALIDÉ le 03/12], sans toucher aux fiches de vie.
- **Hébergement** : données et sauvegardes dans l'Union européenne, sur un serveur en France (D-19).
- **Club** : le club reste responsable du traitement ; je lui fournirai une description du traitement pour son registre. Ton entreprise, qui héberge les données pour le club, est en principe sous-traitant au sens du RGPD : il faut un contrat conforme à l'article 28, que la CNIL propose de bâtir sur ses clauses types (risque R21 du cadrage, à faire relire).

## Fichiers, environnements, déploiement et sauvegardes

Le prototype n'a besoin d'aucun serveur : c'est un site statique avec son API simulée, qu'un hébergement statique gratuit suffit à servir. Le souhait du club d'un hébergement gratuit est donc satisfait sans risque jusqu'à la démonstration (D-19).

### Environnements

| Environnement | Contenu                                                                                                     | Hébergement                  |
| ------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Local         | Frontend, API, PostgreSQL 18, émulateur de stockage S3 et boîte d'emails de test, lancés par Docker Compose | Poste du développeur         |
| Démonstration | Frontend statique et API simulée, données fictives uniquement                                               | Hébergement statique gratuit |
| Recette       | API, base et stockage de test, données fictives                                                             | Petit serveur (D-19)         |
| Production    | API, PostgreSQL, stockage objet, sauvegardes                                                                | Hébergeur dans l'UE (D-19)   |

### Fichiers

- **Envoi** : le téléphone envoie les photos directement au stockage par une adresse signée et à durée limitée ; l'API ne fait que l'autoriser et l'enregistrer.
- **Poids** : photos réduites sur le téléphone avant envoi ; taille et type de fichier vérifiés.
- **Notices** : rattachées au modèle, donc stockées une fois pour tous ses équipements.

### Déploiement

- Chaque modification déclenche l'intégration continue : analyse, types, tests, construction.
- Le déploiement en recette puis en production est déclenché à la main ; les migrations s'appliquent avant le démarrage de la nouvelle version.
- Le déploiement est scripté dès le premier club, pour que le deuxième ne coûte qu'une configuration (D-04).

### Sauvegardes [PROPOSITION]

- Sauvegarde quotidienne chiffrée de la base, conservée 30 jours, stockée chez un autre fournisseur ou dans une autre région.
- Versionnement du stockage objet.
- Test de restauration complet chaque trimestre, noté dans le journal d'exploitation.

Ces durées sont des propositions ; elles déterminent le coût de production et entrent dans le chiffrage de la maintenance.

## Stratégie de tests

L'effort de test va d'abord aux règles métier, car c'est là que se joue la sécurité des grimpeurs ; l'affichage est testé par les parcours. Cette stratégie deviendra `docs/07-tests`.

| Niveau                      | Outil                                         | Ce qui est testé                                                                                                    | Quand                                          |
| --------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Règles métier               | Vitest                                        | Chaque règle RM-01 à RM-32, par tables de cas : dates limites, verdicts, transitions, composition                   | À chaque modification                          |
| Contrat                     | Vitest et validation OpenAPI                  | Les réponses de l'API simulée et de la vraie API respectent le même contrat                                         | À chaque modification                          |
| Cohérence SQL et TypeScript | Vitest et PostgreSQL                          | Sur tout le jeu fictif, la vue `equipment_effective_status` donne les mêmes verdicts que le module de règles (D-22) | À chaque fusion                                |
| Intégration de l'API        | Vitest et Testcontainers                      | Services, transactions, contraintes de la base, permissions, journal                                                | À chaque fusion                                |
| Parcours                    | Playwright                                    | P1 à P10, d'abord sur le prototype, puis sur la recette                                                             | Avant chaque démonstration et chaque livraison |
| Accessibilité               | axe, via Playwright                           | Écrans principaux                                                                                                   | Avant chaque livraison                         |
| Terrain                     | Deux ou trois bénévoles, sur leurs téléphones | Scan, emprunt, retour dans un local réel (R7)                                                                       | Fin de F1                                      |

**Tâche pour F2 (notée le 03/12)** : Playwright n'est pas encore dans la CI. Le défilement des écrans à 390 × 844 se vérifie pour l'instant à la main, dans un navigateur sans interface : la hauteur de défilement de la liste de l'inventaire doit dépasser la zone visible. En CI, `apps/web/src/styles/defilement.test.ts` ne vérifie que la règle CSS dans jsdom, qui ne calcule aucune mise en page. Avec Playwright, ce test mesurera la vraie hauteur, sur l'inventaire avec une liste longue, l'accueil et les écrans de saisie.

**Fait le 06/12 (PR #36)** : Playwright est dans la CI, dans un job à part (`pnpm run parcours`), sur le build de démonstration en Chromium au format téléphone : un test par parcours P1 à P8, et axe sur cinq écrans (violations graves bloquantes). Le scan passe par « Saisir le code ». WebKit n'est pas ajouté : il ne remplace pas un essai sur un vrai iPhone. La mesure réelle du défilement reste à faire.

Le test de cohérence entre SQL et TypeScript est le filet de sécurité du choix D-22 : sans lui, une divergence pourrait afficher « utilisable » dans une liste et « non utilisable » sur la fiche.

## Hébergement et nom de domaine : options comparées

Avec un seul utilisateur, la puissance ne compte pas : le choix se joue sur la durée de vie des données et des étiquettes. Ma recommandation coûte environ 55 à 95 € HT par an pour la production, plus 0 à 10 € pour l'adresse, et 0 € jusqu'à la démonstration. Prix relevés en novembre 2026, à revérifier avant tout achat.

**Retenu le 25 novembre 2026** : scénario B sur un serveur au nom de ton entreprise, partagé par tous les clubs (D-19), et domaine .fr au nom de ton entreprise avec une adresse par club (D-30). Le coût par club baisse à chaque nouveau club. La façon de faire cohabiter les clubs sur ce serveur reste à trancher (D-31). Révisé le 18/12 : le serveur et le domaine du club sont à son nom et payés par lui (D-19 et D-30).

### Ce que change un utilisateur unique

- **Dimensionnement** : la plus petite offre de n'importe quel hébergeur suffit largement.
- **Code** : rien ne change ; le trésorier, le président, les futurs adhérents et d'autres clubs restent prévus.
- **Conservation** : elle ne baisse pas. Le registre doit rester consultable au moins 3 ans après un rebut (RM-14), même si personne ne l'ouvre pendant l'été.
- **QR** : un utilisateur qui scanne toujours depuis l'application ne profite guère d'un QR qui ouvre la fiche avec l'appareil photo. D'où la révision de D-24.
- [RISQUE] **R18, continuité** : le registre du club repose sur une seule personne. Les comptes d'hébergement et de domaine doivent appartenir au club, et le président doit avoir un second compte administrateur.

### Hébergement de la production

| Option                                         | Coût indicatif                                                                                                                                                                                                                                                                                                                               | Pour                                                                                                             | Contre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Verdict                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| H0. Aucun serveur : données dans le téléphone  | 0 €                                                                                                                                                                                                                                                                                                                                          | Rien à payer ni à administrer ; marche sans réseau                                                               | Registre perdu avec le téléphone ; Safari peut effacer les données d'un site après 7 jours sans interaction, les applications de l'écran d'accueil ayant leur propre compteur ([web.dev](https://web.dev/i18n/es/storage-for-the-web/)) ; ni emails, ni accès pour le trésorier ou le président                                                                                                                                                                                                                                                                                   | Démo seulement                             |
| H1. Offres gratuites (base et serveur séparés) | 0 €                                                                                                                                                                                                                                                                                                                                          | Gratuit, vraie base PostgreSQL                                                                                   | Render : serveur endormi après 15 minutes, base gratuite inaccessible après 30 jours puis supprimée 14 jours plus tard ([Render](https://render.com/docs/free)) ; Supabase : pause après une semaine d'inactivité ([Supabase](https://supabase.com/docs/guides/platform/project-pausing)), sans sauvegarde sur l'offre gratuite ([Neon](https://neon.com/guides/neon-vs-supabase-free-plan)) ; Neon : base sans limite de durée, 1 Go, mise en veille après 5 minutes ([Neon](https://neon.com/faqs/managed-postgres-databases-free-tier)) ; conditions modifiables à tout moment | Recette possible ; production déconseillée |
| H2. Petit serveur privé (VPS) européen         | OVHcloud VPS-1 à 4,49 € HT par mois ([relevé du 19 novembre](https://www.eucloudcost.com/providers/ovh/)) ; Hetzner CX23 à 5,49 €, plus 0,50 € d'IPv4 et 20 % pour les sauvegardes ([détail](https://dev.to/rozoomnews/hetzner-cloud-review-2026-four-years-three-servers-and-every-bill-explained-26kn)) ; soit environ 55 à 85 € HT par an | Prix fixe, contrôle total, données en France ou en Allemagne ; un même serveur pourra accueillir plusieurs clubs | Tu administres : mises à jour, sécurité, sauvegardes, surveillance, à compter dans la maintenance ; les offres d'entrée de Hetzner sont par moments indisponibles en 2026                                                                                                                                                                                                                                                                                                                                                                                                         | Recommandé                                 |
| H3. Plateforme gérée française (Clever Cloud)  | Instance pico à 4,50 € et PostgreSQL dédié à 5,25 € par période de 30 jours ([détail](https://while.sh/en/comparisons/clever-cloud-pricing/)), soit environ 120 € par an                                                                                                                                                                     | Aucun serveur à administrer ; société et données en France                                                       | Environ deux fois le prix d'un VPS, et par club ; la base gratuite de développement n'a ni sauvegarde ni engagement de service                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Alternative si tu ne veux pas administrer  |

Pour la démonstration, un hébergement statique gratuit suffit : Cloudflare Pages ne limite pas les requêtes statiques sur son offre gratuite ([Cloudflare](https://developers.cloudflare.com/pages/functions/pricing)). GitHub Pages exclut l'usage pour une activité commerciale ou un logiciel en service ([GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)), et l'offre gratuite de Vercel est réservée à un usage personnel non commercial ([Vercel](https://vercel.com/docs/platform/fair-use-policy)).

### Nom de domaine

| Option                                                                             | Coût                                                                                                                                                                                                                                      | Pour                                                       | Contre                                                                                         |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| N0. Sans nom de domaine : adresse fournie par l'hébergeur                          | 0 €                                                                                                                                                                                                                                       | Rien à acheter                                             | L'adresse change avec l'hébergeur ; peu lisible ; tout QR qui la contient devient inutilisable |
| N1. Sous-domaine du site du club, par exemple `materiel.` suivi du domaine du club | 0 € si le club gère son domaine                                                                                                                                                                                                           | Gratuit, stable, propriété du club, crédible               | Demande l'accès à la configuration DNS du club (Q29)                                           |
| N2. Domaine dédié en .fr                                                           | Chez OVHcloud, 4,99 € HT la première année puis 7,79 € HT ; chez Gandi, jusqu'à 28,78 € TTC au renouvellement ([comparatif](https://www.lafabriquedunet.fr/logiciels/tendances/acheter-un-nom-de-domaine-pour-les-nuls-le-guide-complet)) | Indépendant de tout prestataire ; peut être au nom du club | Coût annuel ; un renouvellement oublié coupe l'accès à l'application                           |
| N3. Domaine de ton entreprise, un sous-domaine par club                            | Un seul domaine pour tous les clubs                                                                                                                                                                                                       | Image de ton produit, mutualisé pour les licences          | L'accès du club dépend de ton entreprise ; à réserver aux clubs qui l'acceptent par contrat    |

### Conséquence pour les QR (révision de D-24)

Un QR qui contient une adresse web lie chaque étiquette, pour des années, à cette adresse. Avec un seul utilisateur qui scanne depuis l'application, ce lien ne rapporte presque rien. Je recommande donc un QR qui contient seulement le code (BAU-00042) : les étiquettes restent valables quels que soient l'hébergeur et le nom de domaine, et le nom du club imprimé à côté suffit à identifier le propriétaire d'un objet perdu.

### Trois scénarios chiffrés

| Scénario                    | Démo             | Production                                                         | Adresse                                         | Coût annuel indicatif               | Risque principal                                                               |
| --------------------------- | ---------------- | ------------------------------------------------------------------ | ----------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| A. Zéro euro                | Cloudflare Pages | Offres gratuites (H1)                                              | Adresse de l'hébergeur (N0)                     | 0 €                                 | Registre exposé aux mises en veille, suppressions et changements de conditions |
| B. Minimal sûr (recommandé) | Cloudflare Pages | VPS en France (H2), sauvegardes quotidiennes et copie hors serveur | Sous-domaine du club (N1), sinon .fr dédié (N2) | Environ 55 à 85 € HT, plus 0 à 10 € | Administration du serveur, comptée dans la maintenance                         |
| C. Sans administration      | Cloudflare Pages | Clever Cloud (H3)                                                  | N1 ou N2                                        | Environ 120 €, plus 0 à 10 €        | Coût double de B, par club                                                     |

Le scénario A convient pour la recette, pas pour le registre légal du club. Le scénario B revient à 5 à 8 € HT par mois, et son coût par club baisse dès qu'un deuxième club partage le serveur.

### Questions pour le club

| #   | Question                                                                                                      | Pourquoi                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q29 | Le club possède-t-il le nom de domaine de son site, et qui gère sa configuration DNS ?                        | Option N1, gratuite. Réponse : le club n'a pas de nom de domaine                                                                                                                                                                               |
| Q30 | Le club accepte-t-il d'ouvrir les comptes d'hébergement et de domaine à son nom, avec son moyen de paiement ? | Continuité (R18) et propriété des données. Réponse : sans objet depuis le 25/11, comptes au nom de ton entreprise et continuité garantie par contrat (O-07 du cadrage). Réponse du 18/12 : oui, le club ouvre et paie le serveur et le domaine |

## Décisions à arbitrer au jalon J3

Toutes ces décisions sont retenues : D-19 et D-30 le 25 novembre, D-25 à D-29 et D-31 le 26 novembre.

| ID   | Décision                               | Ma recommandation                                                                                                                                                                                                  | Ton arbitrage          |
| ---- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| D-25 | Cadre du serveur                       | NestJS                                                                                                                                                                                                             | Recommandation retenue |
| D-26 | Accès aux données et migrations        | Drizzle ORM et Drizzle Kit                                                                                                                                                                                         | Recommandation retenue |
| D-27 | Authentification                       | Better Auth, intégration vérifiée par un essai d'une demi-journée en début de F1                                                                                                                                   | Recommandation retenue |
| D-28 | Organisation du dépôt                  | Monorepo pnpm                                                                                                                                                                                                      | Recommandation retenue |
| D-29 | Tâches planifiées                      | File de tâches dans PostgreSQL, dans le monolithe                                                                                                                                                                  | Recommandation retenue |
| D-19 | Hébergement                            | Scénario B : Cloudflare Pages pour la démo, VPS en France avec sauvegardes pour la production, au nom du club et payé par lui (révisée le 18/12 ; le 25/11 : au nom de ton entreprise, partagé par tous les clubs) | Recommandation retenue |
| D-30 | Adresse de l'application               | Domaine .fr au nom du club et payé par lui ; QR contenant le code seul (révisée le 18/12 ; le 25/11 : domaine de ton entreprise, une adresse par club)                                                             | Recommandation retenue |
| D-31 | Plusieurs clubs sur le serveur partagé | Une instance et une base par club sur le même serveur (D-04 inchangée)                                                                                                                                             | Recommandation retenue |

#### D-25 : cadre du serveur

- **Options** : NestJS (structure modulaire imposée, gardes et injection de dépendances, plus verbeux) ; Fastify seul (léger, structure à inventer) ; Hono (très léger, écosystème plus jeune).
- **Recommandation** : NestJS. Pour un développeur seul, un cadre qui impose les modules et les gardes de permissions vaut mieux qu'une liberté qu'il faudrait discipliner soi-même ; c'est aussi un cadre connu d'un futur repreneur.

#### D-26 : accès aux données

- **Options** : Drizzle (proche du SQL, schéma TypeScript) ; Prisma (très outillé, langage de schéma propre) ; Kysely (constructeur de requêtes, migrations à la main).
- **Recommandation** : Drizzle. Le modèle de la phase C s'appuie sur des index partiels, une contrainte d'exclusion et des clés composites : il faut un outil qui laisse écrire ce SQL sans le contourner.

#### D-27 : authentification

- **Options** : bibliothèque Better Auth ; code maison (sessions et hachage) ; service externe géré.
- **Recommandation** : Better Auth, qui garde les comptes dans notre base, en Europe. Le code maison est le plus risqué ; un service externe ajoute un coût et un transfert de données. Les rôles et permissions restent gérés par nos propres tables (phase C), pas par la bibliothèque.

#### D-28 : organisation du dépôt

- **Options** : monorepo ; un dépôt par application avec des paquets publiés.
- **Recommandation** : monorepo. Les règles métier et le contrat sont partagés sans publication ni décalage de versions.

#### D-29 : tâches planifiées

- **Options** : file de tâches stockée dans PostgreSQL ; Redis et une file dédiée ; tâches système (cron) hors application.
- **Recommandation** : PostgreSQL. Les tâches sont peu nombreuses (récapitulatifs, rappels, recalculs) et un serveur de plus doublerait l'exploitation.

#### D-19 : hébergement

Options et coûts comparés dans la section « Hébergement et nom de domaine ». Recommandation : scénario B, avec Cloudflare Pages pour la démonstration et un VPS en France, sauvegardé chaque jour, pour la production. Révisée le 25/11 (O-08) : le serveur est au nom de ton entreprise et partagé par tous les clubs ; la continuité du club repose sur le contrat (export, compte du président, sortie organisée) plutôt que sur la propriété des comptes. Recommandation retenue. Révisée le 18/12 : le club ouvre et paie lui-même son serveur ; une instance et une base par club restent la règle (D-31). Le club garde un accès administrateur, avec un second membre du bureau qui détient aussi les identifiants.

#### D-30 : adresse de l'application

- **Options** : adresse fournie par l'hébergeur ; sous-domaine du site du club ; domaine .fr dédié ; domaine de ton entreprise.
- **Recommandation** : révisée le 25/11 (O-05) : domaine .fr au nom de ton entreprise, avec une adresse par club, par exemple un sous-domaine au nom du club (nom du produit à choisir, Q32 du cadrage). Le club n'a pas de nom de domaine (Q29). Recommandation retenue. Les QR ne contiennent que le code (D-24 révisée), donc l'adresse peut changer sans réimprimer une seule étiquette. Révisée le 18/12 : le domaine .fr est au nom du club, qui le paie.
- **Conséquence** : l'adresse n'a plus besoin d'être fixée avant l'impression des étiquettes, seulement avant la mise en production.

#### D-31 : plusieurs clubs sur le serveur partagé

- **Problème** : l'orientation O-08 prévoit un seul serveur pour tous les clubs et une base par club. Reste à choisir si chaque club a sa propre instance de l'application, ou si une seule application sert toutes les bases.
- **Options** : une instance et une base par club sur le même serveur, c'est-à-dire D-04 telle quelle ; une seule application qui choisit la base selon l'adresse du club ; une base commune avec un identifiant de club dans chaque table, déjà écartée par D-04.
- **Recommandation, retenue le 26/11** : une instance et une base par club. Cette option ne demande aucun code multi-club. Une application unique obligerait l'authentification (D-27) et la file de tâches dans PostgreSQL (D-29) à gérer plusieurs bases, pour un gain de mémoire négligeable tant que les clubs restent peu nombreux. Elle précise ma formulation du 25/11, « une application avec une base par club ».
- **D'ici le deuxième club** : aucun nom de club ni aucune adresse dans le code ; paramètres du club en base ; configuration par variables d'environnement ; déploiement scripté pour lancer une instance de plus.
- **Conséquences** : mises à jour et migrations appliquées instance par instance par un script ; une sauvegarde par base ; mémoire du serveur à vérifier à chaque nouveau club.
