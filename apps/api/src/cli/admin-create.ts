import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { UserAccountCreateSchema } from '@app/contracts';
import { runCommand } from '@app/db/command';
import { UsersService } from '../access/users.service';
import { showPassword } from './show-password';

const USAGE = 'pnpm run admin:create --email prenom.nom@club.fr --name "P. Nom"';

/** Décision du 24/12 : crée le premier administrateur, et affiche son mot de passe provisoire. */
await runCommand(({ db }) => {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const input = UserAccountCreateSchema.pick({ email: true, displayName: true }).safeParse({
    email: values.email,
    displayName: values.name,
  });
  if (!input.success) throw new Error(`Un email valide et un nom sont nécessaires :\n  ${USAGE}`);
  return showPassword(
    'Administrateur créé',
    new UsersService(db).createFirstAdministrator(input.data),
  );
});
