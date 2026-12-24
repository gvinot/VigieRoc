import { describe, expect, it } from 'vitest';
import { PasswordChangeSchema } from './accounts';

describe('PasswordChangeSchema (H249)', () => {
  it.each([
    [11, false],
    [12, true],
    [128, true],
    [129, false],
  ])('un nouveau mot de passe de %i caractères : %s', (length, accepted) => {
    const change = { currentPassword: 'actuel', newPassword: 'a'.repeat(length) };
    expect(PasswordChangeSchema.safeParse(change).success).toBe(accepted);
  });

  it('refuse de garder le même mot de passe', () => {
    const same = 'corde-et-mousqueton';
    const result = PasswordChangeSchema.safeParse({ currentPassword: same, newPassword: same });
    expect(result.success).toBe(false);
  });
});
