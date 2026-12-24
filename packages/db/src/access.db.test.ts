/** Les permissions et rôles par défaut de tous les environnements (H245), chargés autant qu'on veut. */
import { ROLE_PERMISSIONS, ROLES, type Role } from '@app/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { permissions, rolePermissions, roles } from './schema';
import { loadAccess } from './seed/access';
import { createTestDatabase, type TestDatabase } from './testing';

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(async () => {
  await database.close();
});

async function matrix(): Promise<Record<string, string[]>> {
  const rows = await database.db
    .select({ role: roles.code, permission: rolePermissions.permissionCode })
    .from(roles)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id));
  return Object.fromEntries(
    ROLES.map((r) => [r, rows.flatMap((x) => (x.role === r ? x.permission : [])).sort()]),
  );
}
const defaults = Object.fromEntries(
  ROLES.map((r) => [r, [...new Set<string>(ROLE_PERMISSIONS[r])].sort()]),
);
const without = (role: Role, permission: string) => ({
  ...defaults,
  [role]: defaults[role]?.filter((p) => p !== permission),
});

describe('loadAccess', () => {
  it('écrit la matrice de la phase B, et ne change rien la deuxième fois', async () => {
    const first = await loadAccess(database.db);
    expect(await matrix()).toEqual(defaults);
    expect(await loadAccess(database.db)).toEqual(first);
    expect(await matrix()).toEqual(defaults);
  });

  it('ne rend pas une permission qu’un administrateur a retirée d’un rôle (D-11)', async () => {
    const [role] = await database.db.select().from(roles).where(eq(roles.code, 'instructor'));
    await database.db
      .delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, role?.id ?? ''),
          eq(rolePermissions.permissionCode, 'label.print'),
        ),
      );
    await loadAccess(database.db);
    expect(await matrix()).toEqual(without('instructor', 'label.print'));
  });

  it('donne une permission nouvelle aux rôles qui la prévoient', async () => {
    // Comme si la base venait d'une version qui n'avait pas encore `label.print`.
    await database.db
      .delete(rolePermissions)
      .where(eq(rolePermissions.permissionCode, 'label.print'));
    await database.db.delete(permissions).where(eq(permissions.code, 'label.print'));
    await loadAccess(database.db);
    expect(await matrix()).toEqual(defaults);
  });
});
