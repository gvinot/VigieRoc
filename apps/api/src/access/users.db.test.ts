/** Les comptes, gérés par l'administrateur, et leur journal (décision du 24/12). */
import {
  ProblemSchema,
  ProvisionalPasswordSchema,
  UserAccountListSchema,
  UserAccountSchema,
} from '@app/contracts';
import { authAccounts, userEvents, users } from '@app/db';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer, type Answer, type Browser, type TestServer } from '../testing/server';

let server: TestServer;
let admin: { id: string; browser: Browser };
beforeAll(async () => {
  server = await startTestServer();
  admin = await server.signedInAs('admin', ['administrator']);
});
afterAll(async () => {
  await server.close();
});

const refusal = ({ status, json }: Answer) => [status, ProblemSchema.parse(json).code];
/**
 * Le journal d'un compte. `signedInAs` y laisse deux lignes : la création et le mot de passe remis.
 */
const journalOf = (id: string) =>
  server.database.db
    .select({
      eventType: userEvents.eventType,
      actorUserId: userEvents.actorUserId,
      payload: userEvents.payload,
    })
    .from(userEvents)
    .where(eq(userEvents.userId, id))
    .orderBy(asc(userEvents.id));

describe('comptes', () => {
  it('crée un compte avec un mot de passe provisoire, le liste et l’inscrit au journal', async () => {
    const answer = await admin.browser.call('POST', '/v1/users', {
      email: 'Claire.Martin@club.example',
      displayName: ' C. Martin ',
      roles: ['member', 'treasurer', 'member'],
    });
    expect(answer.status).toBe(201);
    const { account, provisionalPassword } = ProvisionalPasswordSchema.parse(answer.json);
    expect(account).toEqual({
      id: account.id,
      email: 'claire.martin@club.example',
      displayName: 'C. Martin',
      roles: ['treasurer', 'member'],
      active: true,
      passwordProvisional: true,
    });
    const list = await admin.browser.call('GET', '/v1/users');
    expect(UserAccountListSchema.parse(list.json)).toContainEqual(account);
    expect(JSON.stringify(list.json)).not.toContain(provisionalPassword);

    const [stored] = await server.database.db
      .select()
      .from(users)
      .innerJoin(authAccounts, eq(authAccounts.userId, users.id))
      .where(eq(users.id, account.id));
    expect(stored?.users.invitedBy).toBe(admin.id);
    expect(stored?.auth_accounts.password).not.toContain(provisionalPassword);
    expect(await journalOf(account.id)).toEqual([
      {
        eventType: 'user_created',
        actorUserId: admin.id,
        payload: { roles: ['treasurer', 'member'] },
      },
    ]);
  });

  it.each<[string, object, number, string]>([
    ['un email déjà pris', { email: 'ADMIN@club.example' }, 409, 'user.email_taken'],
    ['un email illisible', { email: 'pas un email' }, 400, 'request.invalid'],
    ['un nom vide', { displayName: '  ' }, 400, 'request.invalid'],
    ['un rôle inconnu', { roles: ['chef'] }, 400, 'request.invalid'],
  ])('refuse %s, sans rien écrire', async (_title, change, status, code) => {
    const count = async () => (await server.database.db.select().from(users)).length;
    const before = await count();
    const body = { email: 'nouveau@club.example', displayName: 'Nouveau', roles: [], ...change };
    expect(refusal(await admin.browser.call('POST', '/v1/users', body))).toEqual([status, code]);
    expect(await count()).toBe(before);
  });

  it('désactive un compte : ses sessions se ferment, une seule ligne au journal', async () => {
    const { id, browser } = await server.signedInAs('depart', ['member']);
    expect((await browser.call('GET', '/v1/me')).status).toBe(200);
    for (let i = 0; i < 2; i++) {
      const answer = await admin.browser.call('POST', `/v1/users/${id}/deactivation`);
      expect(answer.status).toBe(200);
      expect(UserAccountSchema.parse(answer.json).active).toBe(false);
    }
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
    expect((await journalOf(id)).slice(2)).toEqual([
      { eventType: 'user_deactivated', actorUserId: admin.id, payload: {} },
    ]);
  });

  it('réactive un compte : ses rôles d’avant, un nouveau mot de passe provisoire (Q112)', async () => {
    const roles = ['treasurer', 'member'] as const;
    const { id, email, password, browser } = await server.signedInAs('retour', roles);
    await admin.browser.call('POST', `/v1/users/${id}/deactivation`);
    const answer = await admin.browser.call('POST', `/v1/users/${id}/reactivation`);
    expect(answer.status).toBe(200);
    const { account, provisionalPassword } = ProvisionalPasswordSchema.parse(answer.json);
    expect(account).toMatchObject({ id, roles, active: true, passwordProvisional: true });
    expect(await server.users.list()).toContainEqual(account);

    // Ni l'ancienne session ni l'ancien mot de passe ne reviennent avec le compte.
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
    expect((await server.browser().signIn(email, password)).status).toBe(401);
    expect((await server.browser().signIn(email, provisionalPassword)).json).toEqual({
      passwordChangeRequired: true,
    });
    const journal = await journalOf(id);
    expect(journal.slice(3)).toEqual([
      { eventType: 'user_reactivated', actorUserId: admin.id, payload: {} },
    ]);
    expect(JSON.stringify(journal)).not.toContain(provisionalPassword);
  });

  it('refuse de réactiver un compte actif, dont le mot de passe reste valable', async () => {
    const { id, browser } = await server.signedInAs('deja-actif', ['member']);
    const answer = await admin.browser.call('POST', `/v1/users/${id}/reactivation`);
    expect(refusal(answer)).toEqual([409, 'user.already_active']);
    expect((await browser.call('GET', '/v1/me')).status).toBe(200);
    expect(await journalOf(id)).toHaveLength(2);
  });

  it('refuse la session d’un compte désactivé, même si elle existe encore', async () => {
    const { id, browser } = await server.signedInAs('session-restante', ['member']);
    await server.database.db.update(users).set({ isActive: false }).where(eq(users.id, id));
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
  });

  it('remplace les rôles, avec effet immédiat, avant et après au journal', async () => {
    const { id, browser } = await server.signedInAs('promotion', ['member']);
    expect((await browser.call('GET', '/v1/users')).status).toBe(403);
    const roles = ['instructor', 'administrator'];
    for (let i = 0; i < 2; i++) {
      const answer = await admin.browser.call('PUT', `/v1/users/${id}/roles`, { roles });
      expect(UserAccountSchema.parse(answer.json).roles).toEqual(['administrator', 'instructor']);
    }
    expect((await browser.call('GET', '/v1/users')).status).toBe(200);
    expect((await journalOf(id)).slice(2)).toEqual([
      {
        eventType: 'roles_changed',
        actorUserId: admin.id,
        payload: { before: ['member'], after: ['administrator', 'instructor'] },
      },
    ]);
  });

  it('remet un mot de passe provisoire : l’ancien et les sessions ne servent plus', async () => {
    const { id, email, password, browser } = await server.signedInAs('oubli', ['member']);
    const answer = await admin.browser.call('POST', `/v1/users/${id}/password-reset`);
    expect(answer.status).toBe(200);
    const { account, provisionalPassword } = ProvisionalPasswordSchema.parse(answer.json);
    expect(account.passwordProvisional).toBe(true);
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
    expect((await server.browser().signIn(email, password)).status).toBe(401);
    expect((await server.browser().signIn(email, provisionalPassword)).json).toEqual({
      passwordChangeRequired: true,
    });
    const journal = await journalOf(id);
    expect(journal.slice(2)).toEqual([
      { eventType: 'password_reset', actorUserId: admin.id, payload: {} },
    ]);
    expect(JSON.stringify(journal)).not.toContain(provisionalPassword);
  });

  it('répond 404 à l’administrateur pour un compte inconnu', async () => {
    const path = '/v1/users/01980000-0000-7000-8000-000000000000';
    for (const answer of [
      await admin.browser.call('POST', `${path}/deactivation`),
      await admin.browser.call('POST', `${path}/reactivation`),
      await admin.browser.call('POST', `${path}/password-reset`),
      await admin.browser.call('PUT', `${path}/roles`, { roles: [] }),
    ]) {
      expect(refusal(answer)).toEqual([404, 'user.not_found']);
    }
  });
});

describe('administrateurs', () => {
  it('garde toujours un administrateur actif (H252), même si deux se retirent en même temps', async () => {
    const other = await startTestServer();
    try {
      const [first] = await other.users.list();
      const { account: second } = await other.createAccount('second', ['administrator']);
      const firstId = first?.id ?? '';
      const results = await Promise.allSettled([
        other.users.deactivate(firstId, second.id),
        other.users.setRoles(second.id, ['member'], firstId),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      const left = (await other.users.list()).filter(
        (u) => u.active && u.roles.includes('administrator'),
      );
      expect(left).toHaveLength(1);
      const lastId = left[0]?.id ?? '';
      await expect(other.users.deactivate(lastId, lastId)).rejects.toMatchObject({
        response: { code: 'user.last_administrator' },
      });
      await expect(other.users.setRoles(lastId, [], lastId)).rejects.toMatchObject({
        response: { code: 'user.last_administrator' },
      });
    } finally {
      await other.close();
    }
  });

  it('ne crée qu’une fois le premier administrateur par la commande', async () => {
    const [first] = await server.database.db
      .select()
      .from(users)
      .where(eq(users.email, 'premier.administrateur@club.example'));
    expect(first?.invitedBy).toBeNull();
    expect(await journalOf(first?.id ?? '')).toEqual([
      { eventType: 'user_created', actorUserId: null, payload: { roles: ['administrator'] } },
    ]);
    await expect(
      server.users.createFirstAdministrator({
        email: 'autre@club.example',
        displayName: 'Autre',
      }),
    ).rejects.toMatchObject({ response: { code: 'user.administrator_exists' } });
  });

  it('remet par la commande un mot de passe à un administrateur, sans auteur au journal (Q113)', async () => {
    const { id, email, password, browser } = await server.signedInAs('oubli-admin', [
      'administrator',
    ]);
    const { account, provisionalPassword } = await server.users.resetAdministratorPassword(
      email.toUpperCase(),
    );
    expect(account).toMatchObject({ id, passwordProvisional: true });
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
    expect((await server.browser().signIn(email, password)).status).toBe(401);
    expect((await server.browser().signIn(email, provisionalPassword)).json).toEqual({
      passwordChangeRequired: true,
    });
    expect((await journalOf(id)).slice(2)).toEqual([
      { eventType: 'password_reset', actorUserId: null, payload: {} },
    ]);
  });

  it('refuse cette commande pour tout autre compte, sans rien changer', async () => {
    const member = await server.signedInAs('simple-adherent', ['member']);
    const closed = await server.signedInAs('ancien-admin', ['administrator']);
    await server.users.deactivate(closed.id, admin.id);
    for (const [email, code] of [
      ['personne@club.example', 'user.not_administrator'],
      [member.email, 'user.not_administrator'],
      [closed.email, 'user.inactive'],
    ] as const) {
      await expect(server.users.resetAdministratorPassword(email)).rejects.toMatchObject({
        response: { code },
      });
    }
    expect((await member.browser.call('GET', '/v1/me')).status).toBe(200);
    expect(await journalOf(member.id)).toHaveLength(2);
    expect(await journalOf(closed.id)).toHaveLength(3);
  });
});
