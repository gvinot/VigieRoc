import { DrizzleQueryError } from 'drizzle-orm';
import { createDatabase, type DatabaseHandle } from '../client';

/** Lance une commande sur la base de DATABASE_URL ; un échec donne un message et le code 1. */
export async function runCommand(
  command: (handle: DatabaseHandle, url: URL) => Promise<string>,
): Promise<void> {
  const value = process.env['DATABASE_URL'];
  if (value === undefined || !URL.canParse(value)) {
    console.error(
      'DATABASE_URL manque ou est invalide. Copiez .env.example vers .env à la racine du dépôt.',
    );
    process.exitCode = 1;
    return;
  }
  const handle = createDatabase(value);
  try {
    console.log(await command(handle, new URL(value)));
  } catch (error) {
    // L'erreur de Drizzle cite les paramètres de la requête, dont le hachage d'un mot de passe.
    console.error(error instanceof DrizzleQueryError ? error.cause : error);
    process.exitCode = 1;
  } finally {
    await handle.close();
  }
}
