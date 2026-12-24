/** La garde (phase B, section 7 : 24 permissions, 6 rôles) et `GET /v1/me`. */
import { MeSchema, ProblemSchema } from '@app/contracts';
import { permissions, rolePermissions, roles } from '@app/db';
import { seedDemo } from '@app/db/demo';
import { createTestDatabase } from '@app/db/testing';
import {
  PERMISSIONS,
  ROLES,
  basketActions,
  effectivePermissions,
  hasMemberInterface,
  hasReserveEntry,
  isQualifiedOn,
  isoDate,
  seesDisposalQueue,
  seesInspectionQueue,
  type Permission,
  type Role,
} from '@app/domain';
import { buildDemoDataset } from '@app/fixtures';
import { Controller, Get, Module } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve, startTestServer, type Browser, type TestServer } from '../testing/server';
import { RequirePermission } from './access.decorators';

/** Une route par permission, `GET /v1/probe/{permission}`. */
@Controller('probe')
class ProbeController {}
for (const permission of PERMISSIONS) {
  const descriptor: PropertyDescriptor = { value: () => ({ permission }), configurable: true };
  Object.defineProperty(ProbeController.prototype, permission, descriptor);
  Get(permission)(ProbeController.prototype, permission, descriptor);
  RequirePermission(permission)(ProbeController.prototype, permission, descriptor);
}

/** Une route dont on a oublié de dire qui peut l'appeler. */
@Controller('oubli')
class ForgottenController {
  @Get()
  read(): string {
    return 'ouvert';
  }
}

@Module({ controllers: [ProbeController, ForgottenController] })
class ProbeModule {}

/** Le tableau de la phase B, section 7 ; `inspection.record` y est « si habilité ». */
const READER: readonly Permission[] = ['dashboard.read', 'equipment.read', 'anomaly.report'];
const INSTRUCTOR: readonly Permission[] = [
  ...READER,
  'loan.write',
  'reservation.write',
  'reservation.request',
  'label.print',
  'outing.write',
  'movement.write',
  'safety.restrict',
  'disposal.propose',
  'borrower.read',
  'borrower.write',
];
const GRANTED: Readonly<Record<Role, readonly Permission[]>> = {
  administrator: PERMISSIONS.filter(
    (p) => !['outing.approve', 'loan.self', 'inspection.record'].includes(p),
  ),
  president: [...READER, 'outing.approve', 'borrower.read', 'finance.read'],
  equipment_manager: [...INSTRUCTOR, 'equipment.write', 'reservation.approve'],
  instructor: INSTRUCTOR,
  treasurer: [
    ...READER,
    'borrower.read',
    'borrower.write',
    'membership.write',
    'finance.read',
    'finance.write',
  ],
  member: [...READER, 'reservation.request'],
};
const INSPECTORS: readonly Role[] = ['administrator', 'equipment_manager', 'instructor'];

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer([ProbeModule]);
});
afterAll(async () => {
  await server.close();
});

async function openRoutes(browser: Browser): Promise<Permission[]> {
  const answers = await Promise.all(
    PERMISSIONS.map(async (permission) => ({
      permission,
      answer: await browser.call('GET', `/v1/probe/${permission}`),
    })),
  );
  for (const { permission, answer } of answers) {
    if (answer.status === 200) continue;
    expect(answer.status).toBe(403);
    expect(ProblemSchema.parse(answer.json)).toMatchObject({
      code: 'auth.forbidden',
      detail: `Permission requise : ${permission}`,
    });
  }
  return answers.filter((a) => a.answer.status === 200).map((a) => a.permission);
}

const inOrder = (granted: readonly Permission[]) => PERMISSIONS.filter((p) => granted.includes(p));

describe('garde de permissions', () => {
  it.each(ROLES.map((role) => [role, GRANTED[role]] as const))(
    '%s : ses permissions ouvrent leurs routes, les autres répondent 403',
    async (role, granted) => {
      const { id, browser } = await server.signedInAs(`role-${role}`, [role]);
      expect(await openRoutes(browser)).toEqual(inOrder(granted));

      // Habilité EPI, `inspection.record` s'ouvre à ceux dont le rôle la prévoit, et à eux seuls.
      await server.database.db.execute(
        sql`insert into ppe_qualifications (user_id, granted_on) values (${id}, app_today())`,
      );
      const qualified: Permission[] = INSPECTORS.includes(role) ? ['inspection.record'] : [];
      expect(await openRoutes(browser)).toEqual(inOrder([...granted, ...qualified]));
    },
  );

  it('additionne les rôles cumulés ; sans rôle, rien n’est permis', async () => {
    const both = await server.signedInAs('cumul', ['treasurer', 'instructor']);
    expect(await openRoutes(both.browser)).toEqual(
      inOrder([...GRANTED.treasurer, ...GRANTED.instructor]),
    );
    const none = await server.signedInAs('sans-role', []);
    expect(await openRoutes(none.browser)).toEqual([]);
  });

  it('suit les rôles de la base, sans se reconnecter', async () => {
    const { browser } = await server.signedInAs('president-modifie', ['president']);
    const [role] = await server.database.db.select().from(roles).where(eq(roles.code, 'president'));
    const link = and(
      eq(rolePermissions.roleId, role?.id ?? ''),
      eq(rolePermissions.permissionCode, 'finance.read'),
    );
    await server.database.db.delete(rolePermissions).where(link);
    try {
      expect((await browser.call('GET', '/v1/probe/finance.read')).status).toBe(403);
    } finally {
      await server.database.db
        .insert(rolePermissions)
        .values({ roleId: role?.id ?? '', permissionCode: 'finance.read' });
    }
    expect((await browser.call('GET', '/v1/probe/finance.read')).status).toBe(200);
  });

  it('refuse une route qui ne dit pas qui peut l’appeler', async () => {
    const { browser } = await server.signedInAs('oubli', ['administrator']);
    expect((await browser.call('GET', '/v1/oubli')).status).toBe(403);
    expect(server.logs.join('\n')).toContain("Route sans règle d'accès");
  });

  it('répond la même chose que le compte existe ou non, avant de lire la requête', async () => {
    const { id, browser } = await server.signedInAs('curieux', ['equipment_manager']);
    const unknown = '01980000-0000-7000-8000-000000000000';
    const answers = await Promise.all(
      [id, unknown, 'pas-un-identifiant'].flatMap((target) => [
        browser.call('POST', `/v1/users/${target}/deactivation`),
        browser.call('POST', `/v1/users/${target}/password-reset`),
        browser.call('PUT', `/v1/users/${target}/roles`, { roles: 'n’importe quoi' }),
      ]),
    );
    for (const answer of answers) {
      expect(answer.status).toBe(403);
      expect(answer.json).toEqual(answers[0]?.json);
    }
  });

  it('a en base les 24 permissions du domaine', async () => {
    const rows = await server.database.db.select({ code: permissions.code }).from(permissions);
    expect(rows.map((r) => r.code).sort()).toEqual([...PERMISSIONS].sort());
  });
});

describe('GET /v1/me', () => {
  it('donne à chaque profil fictif la réponse de l’API simulée', async () => {
    const database = await createTestDatabase();
    const { rows } = await database.db.execute<{ today: string }>(
      sql`select app_today()::text as today`,
    );
    const today = isoDate(rows[0]?.today ?? '');
    const data = buildDemoDataset(today);
    await seedDemo(database.db, data);
    const demo = await serve(database);
    try {
      for (const user of data.users) {
        const { browser } = await demo.signIn(user);
        const me = MeSchema.strict().parse((await browser.call('GET', '/v1/me')).json);

        // Les mêmes calculs que `MockStore.me()`, sur les mêmes données.
        const expected = effectivePermissions(user.roles, user.qualifications, today);
        const borrower = data.borrowers.find((b) => b.userId === user.id);
        const qualified = isQualifiedOn(user.qualifications, today);
        expect({
          ...me,
          roles: [...me.roles].sort(),
          permissions: [...me.permissions].sort(),
        }).toEqual({
          id: user.id,
          displayName: user.displayName,
          roles: [...user.roles].sort(),
          permissions: [...expected].sort(),
          ppeQualified: qualified,
          disposalQueue: seesDisposalQueue(expected),
          memberInterface: hasMemberInterface(user.roles),
          reserveEntry: hasReserveEntry(user.roles, borrower?.adultConfirmedOn !== undefined),
          inspectionQueue: seesInspectionQueue(user.roles, user.qualifications, today),
          basketActions: basketActions([...expected], qualified),
          ...(borrower === undefined ? {} : { borrowerId: borrower.id }),
        });
      }
    } finally {
      await demo.close();
    }
  });
});
