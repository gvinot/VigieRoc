import { randomInt } from 'node:crypto';

/** Sans les caractères qu'on confond en les lisant ou en les dictant : 0 et o, 1, i et l. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 4;
const GROUP_LENGTH = 4;

/**
 * [HYPOTHÈSE H248] Un mot de passe provisoire, tiré au hasard par le serveur : 16 caractères parmi
 * 31 (79 bits), en quatre groupes, comme « k7mp-x3qa-9htd-w2fs ».
 */
export function generateProvisionalPassword(): string {
  const group = () =>
    Array.from({ length: GROUP_LENGTH }, () => ALPHABET.charAt(randomInt(ALPHABET.length))).join(
      '',
    );
  return Array.from({ length: GROUPS }, group).join('-');
}
