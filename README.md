# VigieRoc

Gestion du matériel d'un club d'escalade : savoir de façon fiable et traçable si un équipement peut être utilisé ou prêté maintenant, et qui l'a décidé.

Nom de produit provisoire. Le code n'en dépend pas : les paquets portent des noms neutres (`@app/…`).

## État

Phase F1 : prototype sur API simulée (D-01). Faits : les règles métier, le contrat de lecture, le jeu de données fictives et l'API simulée en lecture. À venir : les écrans, puis les opérations parcours par parcours.

## Organisation (phase D, D-28)

```text
apps/
  web/          frontend React (PWA) — à venir ; API simulée (src/mock)
  api/          serveur NestJS, un module par domaine métier           — à venir
packages/
  domain/       règles pures : statuts, dates limites, verdicts (RM-xx)
  contracts/    schémas Zod du contrat v0 (lecture) ; OpenAPI à venir
  db/           schéma Drizzle, migrations, données initiales          — à venir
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
```

## Documentation

Voir [docs/README.md](docs/README.md), et en particulier [les règles métier traduites](docs/06-regles-metier.md).
