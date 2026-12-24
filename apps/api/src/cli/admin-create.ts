import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { UserAccountCreateSchema } from '@app/contracts';
import { runCommand } from '@app/db/command';
import { ProblemException } from '../http/problem';
import { UsersService } from '../access/users.service';

const USAGE = 'pnpm run admin:create --email prenom.nom@club.fr --name "P. Nom"';

/** Décision du 24/12 : crée le premier administrateur, et affiche son mot de passe provisoire. */
await runCommand(async ({ db }) => {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const input = UserAccountCreateSchema.pick({ email: true, displayName: true }).safeParse({
    email: values.email,
    displayName: values.name,
  });
  if (!input.success) throw new Error(`Un email valide et un nom sont nécessaires :\n  ${USAGE}`);
  const { account, provisionalPassword } = await new UsersService(db)
    .createFirstAdministrator(input.data)
    .catch((error: unknown) => {
      // Un refus s'affiche par sa raison, pas par sa réponse HTTP.
      throw error instanceof ProblemException ? new Error(error.message) : error;
    });
  return [
    `Administrateur créé : ${account.displayName} (${account.email})`,
    `Mot de passe provisoire : ${provisionalPassword}`,
    'Il ne sera plus affiché. Il est à changer à la première connexion.',
  ].join('\n');
});
