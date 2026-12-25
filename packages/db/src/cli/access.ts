import { loadAccess } from '../seed/access';
import { runCommand } from './run';

/** H245 : les données initiales de tous les environnements, production comprise. Rejouable. */
await runCommand(async ({ db }) => {
  await loadAccess(db);
  return 'Permissions et rôles par défaut en place.';
});
