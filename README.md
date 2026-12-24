# VigieRoc

Gestion du matériel d'un club d'escalade : savoir de façon fiable et traçable si un équipement peut être utilisé ou prêté maintenant, et qui l'a décidé.

Nom de produit provisoire. Le code n'en dépend pas : les paquets portent des noms neutres (`@app/…`).

## État

Phase F1 : prototype sur API simulée (D-01). Faits : les règles métier, le contrat de lecture, le jeu de données fictives, l'API simulée en lecture, et les premiers écrans mobiles : le scanner (OPS-01), la fiche rapide et le glissement vers l'unité voisine (OPS-02). À venir : les autres écrans et les opérations, parcours par parcours.

Phase F2 : le socle du serveur est posé (base, schéma), avec la connexion et les comptes, sans route métier. Mode d'emploi : [apps/api/README.md](apps/api/README.md).

## Organisation (phase D, D-28)

```text
apps/
  web/          frontend React (scanner, fiche rapide) et API simulée (src/mock)
  api/          serveur NestJS, un module par domaine métier (accès : connexion et comptes)
packages/
  domain/       règles pures : statuts, dates limites, verdicts (RM-xx)
  contracts/    schémas Zod du contrat v0 (lecture) ; OpenAPI à venir
  db/           schéma Drizzle, migrations, données initiales, vue des verdicts
  fixtures/     scénarios fictifs S1 à S15 (API simulée et base de recette)
docs/           documentation qui suit le code
```

## Commandes

Prérequis : Node.js 26 LTS (22.12 au minimum) et pnpm, dans la version fixée par `packageManager`. Depuis Node.js 25, Corepack n'est plus livré avec Node.js : il s'installe une fois, et fournit la commande `pnpm`.

```sh
npm install -g corepack
```

Sous Windows, `corepack enable` n'est pas nécessaire : sans droits d'administrateur, il échoue sur `C:\Program Files\nodejs` (EPERM) sans conséquence.

```sh
pnpm install
pnpm run check   # formatage, lint, types, tests
pnpm run test
pnpm --filter @app/web dev     # le prototype sur http://localhost:5173, avec l'API simulée
pnpm --filter @app/web build:demo   # le site de démonstration (API simulée), dans apps/web/dist
pnpm --filter @app/web exec playwright install chromium   # une fois : le navigateur des parcours
pnpm run test:db   # tests sur PostgreSQL, dont la concordance des verdicts (demande Docker)
pnpm run parcours   # parcours P1 à P8 et accessibilité, sur le site de démonstration (lent)
cd C:\platform-tools
.\adb devices
.\adb reverse tcp:5173 tcp:5173
```

Le prototype s'ouvre sur l'Accueil ; le scanner est le bouton central de la barre du bas. Sans caméra, « Saisir le code » ouvre une fiche, par exemple `BAU-00001` (fin de vie proche) ou `BAU-00011` (à contrôler) ; les scénarios sont dans [les données fictives](docs/donnees-fictives.md). Le navigateur ne donne la caméra qu'en HTTPS ou sur `localhost` : pour essayer sur un téléphone, servir le prototype en HTTPS.

## Documentation

Voir [docs/README.md](docs/README.md), et en particulier [les règles métier traduites](docs/06-regles-metier.md).
