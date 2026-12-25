import type { ProvisionalPassword } from '@app/contracts';
import { ProblemException } from '../http/problem';

/** Ce qu'affiche une commande qui remet un mot de passe provisoire : la seule fois où il se voit. */
export async function showPassword(
  title: string,
  request: Promise<ProvisionalPassword>,
): Promise<string> {
  const { account, provisionalPassword } = await request.catch((error: unknown) => {
    // Un refus s'affiche par sa raison, pas par sa réponse HTTP.
    throw error instanceof ProblemException ? new Error(error.message) : error;
  });
  return [
    `${title} : ${account.displayName} (${account.email})`,
    `Mot de passe provisoire : ${provisionalPassword}`,
    'Il ne sera plus affiché. Il est à changer à la prochaine connexion.',
  ].join('\n');
}
