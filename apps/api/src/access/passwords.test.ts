import { PASSWORD_MIN_LENGTH } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { generateProvisionalPassword } from './passwords';

describe('generateProvisionalPassword (H248)', () => {
  it('tire quatre groupes lisibles, assez longs pour le contrat, jamais les mêmes', () => {
    const passwords = Array.from({ length: 200 }, generateProvisionalPassword);
    for (const password of passwords) {
      expect(password).toMatch(/^([a-hjkmnp-z2-9]{4}-){3}[a-hjkmnp-z2-9]{4}$/);
      expect(password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    }
    expect(new Set(passwords).size).toBe(200);
  });
});
