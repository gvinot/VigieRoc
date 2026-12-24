import { applyMigrations } from '../migrations';
import { runCommand } from './run';

await runCommand(async (handle) => {
  await applyMigrations(handle);
  return 'Migrations à jour.';
});
