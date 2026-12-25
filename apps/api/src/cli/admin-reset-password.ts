import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { SignInSchema } from '@app/contracts';
import { runCommand } from '@app/db/command';
import { UsersService } from '../access/users.service';
import { showPassword } from './show-password';

const USAGE = 'pnpm run admin:reset-password --email prenom.nom@club.fr';

/** Q113 : dépanne un administrateur que personne d'autre ne peut dépanner. */
await runCommand(({ db }) => {
  const { values } = parseArgs({ options: { email: { type: 'string' } } });
  const email = SignInSchema.shape.email.safeParse(values.email);
  if (!email.success) throw new Error(`Un email valide est nécessaire :\n  ${USAGE}`);
  return showPassword(
    'Mot de passe remis',
    new UsersService(db).resetAdministratorPassword(email.data),
  );
});
