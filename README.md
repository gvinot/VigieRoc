# VigieRoc

Gestion du matériel d'un club d'escalade : savoir de façon fiable et traçable si un équipement peut être utilisé ou prêté maintenant, et qui l'a décidé.

Nom de produit provisoire. Le code n'en dépend pas : les paquets portent des noms neutres (`@app/…`).

## État

Phase F1 : prototype sur API simulée (D-01). Première étape : le paquet de règles métier et ses tests.

## Organisation (phase D, D-28)

```text
apps/
  web/          frontend React (PWA), API simulée en mode démo        — à venir
  api/          serveur NestJS, un module par domaine métier           — à venir
packages/
  domain/       règles pures : statuts, dates limites, verdicts (RM-xx)
  contracts/    schémas Zod, types partagés, contrat OpenAPI           — à venir
  db/           schéma Drizzle, migrations, données initiales          — à venir
  fixtures/     scénarios fictifs (API simulée et base de recette)     — à venir
docs/           documentation qui suit le code
```

## Commandes

Prérequis : Node.js 22.12 ou plus (26 en intégration continue) et pnpm, activé par `corepack enable`.

```sh
pnpm install
pnpm run check   # formatage, lint, types, tests
pnpm run test
```

## Documentation

Voir [docs/README.md](docs/README.md), et en particulier [les règles métier traduites](docs/06-regles-metier.md).
