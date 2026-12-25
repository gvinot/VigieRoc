# Serveur et base de données

Le serveur NestJS (D-25) et sa base PostgreSQL 18. Pour l'instant : le schéma complet de la [phase C](../../docs/03-modele-donnees.md), les données fictives, la connexion et les comptes. L'application web n'en dépend pas encore : elle garde son API simulée.

Le schéma, les migrations et les données initiales sont dans [packages/db](../../packages/db) ; les règles métier, dans [packages/domain](../../packages/domain), que le serveur importe et qui ne dépend de rien.

## Première fois

Prérequis : Node.js et pnpm (voir le [README du dépôt](../../README.md)), et Docker Desktop démarré. Toutes les commandes se lancent à la racine du dépôt.

```sh
pnpm install
cp .env.example .env             # la configuration, commentée ; Git ignore .env. Y remplir AUTH_SECRET
docker compose up -d --wait      # 1. démarrer la base
pnpm run db:migrate              # 2. créer les tables
pnpm run db:seed                 # 3. charger les données fictives
pnpm --filter @app/api run dev   # 4. lancer le serveur, qui redémarre à chaque modification
```

<http://127.0.0.1:3000/v1/health> répond alors `{"server":"ok","database":"ok"}`, ou une erreur 503 et `"database":"unavailable"` si la base ne répond pas. S'il manque une variable, le serveur ne démarre pas et dit laquelle.

## Au quotidien

| Commande                                             | Effet                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| `docker compose up -d --wait`                        | Démarre la base                                                          |
| `docker compose down`                                | L'arrête et libère sa mémoire ; les données restent                      |
| `pnpm run db:reset`                                  | **Efface la base**, la recrée et charge le jeu fictif du jour            |
| `pnpm run test:db`                                   | Tests sur une vraie base, jetable, sans toucher à celle de développement |
| `pnpm --filter @app/api run build`, puis `run start` | Le serveur compilé, sans surveillance des fichiers                       |
| `pnpm run db:access`                                 | Ajoute les permissions et rôles par défaut qui manquent                  |
| `docker compose exec db psql -U app`                 | Une console SQL                                                          |

- Le jeu fictif part du jour où il est chargé : au bout de quelques jours, les échéances ont bougé. `db:reset` le remet au jour.
- `db:seed` refuse une base qui a déjà des données. `db:reset` refuse une base qui n'est pas sur ce poste, ou qui n'a pas été créée par ces migrations.
- La base écoute sur le port 5433 : un PostgreSQL installé sur Windows occupe déjà 5432, le port habituel. Il se change dans `.env`, à deux endroits.

## Les comptes et la connexion

Better Auth (D-27) vérifie les mots de passe, tient les sessions et limite les essais. Ses routes ne sont pas ouvertes : celles de l'API sont décrites dans [packages/contracts](../../packages/contracts/src/accounts.ts). Les choix sont H246 à H254, dans [les règles métier](../../docs/06-regles-metier.md).

Sur une base neuve, sans données fictives :

```sh
pnpm run db:migrate
pnpm run db:access       # les permissions et les rôles par défaut ; se relance sans risque
pnpm run admin:create --email prenom.nom@club.fr --name "P. Nom"
```

La dernière commande affiche une seule fois le mot de passe provisoire du premier administrateur. Il le change à sa première connexion, puis crée les autres comptes, en commençant par un second administrateur (R18). Elle refuse dès qu'un administrateur existe.

Un mot de passe oublié se remet dans l'application, par un administrateur. S'il n'en reste aucun qui puisse se connecter, cette commande remet un mot de passe provisoire à l'un d'eux, et l'affiche une seule fois :

```sh
pnpm run admin:reset-password --email prenom.nom@club.fr
```

**Les comptes du jeu fictif n'ont pas de mot de passe**, et `admin:create` refuse sur cette base, qui a déjà un administrateur. Pour essayer la connexion, créer une base à côté, et la donner à `DATABASE_URL` dans `.env` :

```sh
docker compose exec db createdb -U app comptes   # puis postgresql://app:dev@localhost:5433/comptes
```

Toute écriture (`POST`, `PUT`) demande l'en-tête `Origin` égal à `APP_ORIGIN`, que le navigateur envoie seul ; avec `curl`, l'ajouter.

**Ajouter une route**, c'est dire qui peut l'appeler : `@RequirePermission('loan.write')`, `@SignedIn()` ou `@Public()`. Sans cela, la garde la refuse à tous. L'entrée se valide avec `@Body(new Validated(Schema))`.

## Modifier le schéma

1. Modifier les fichiers de `packages/db/src/schema`.
2. `pnpm --filter @app/db run generate --name ce_qui_change` écrit une nouvelle migration. La relire.
3. `pnpm run db:migrate`, puis `pnpm run test:db`.

Une migration fusionnée ne se modifie plus. Drizzle ne connaît ni les déclencheurs, ni la contrainte d'exclusion, ni la vue `equipment_effective_status` : pour les changer, `pnpm --filter @app/db run generate --custom --name ce_qui_change` crée une migration vide, à écrire en SQL.

**La vue et `evaluateVerdict` disent la même chose, ou le test de concordance échoue** (D-22). Changer un verdict, c'est changer les deux dans la même branche.

## Un PC qui a peu de mémoire

La base utilise environ 40 Mo, et 256 Mo au plus. C'est Docker Desktop qui pèse : sa machine virtuelle WSL peut prendre la moitié de la mémoire du PC. Avec 8 Go, mieux vaut la limiter, dans un fichier `.wslconfig` du dossier personnel de Windows (`%UserProfile%\.wslconfig`) :

```ini
[wsl2]
memory=2GB
processors=2
swap=512MB
```

Quitter Docker Desktop, lancer `wsl --shutdown`, puis le rouvrir. Ce réglage vaut pour tout ce qui utilise WSL sur le PC.
