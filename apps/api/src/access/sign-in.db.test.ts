/** La connexion (phase D, « Connexion » ; décision du 24/12 : mot de passe provisoire). */
import { MeSchema, ProblemSchema } from '@app/contracts';
import { authAccounts, authSessions, users } from '@app/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_ORIGIN } from '../testing/config';
import {
  Browser,
  lastSignInOf,
  startTestServer,
  type Answer,
  type TestServer,
} from '../testing/server';

const NEW_PASSWORD = 'corde-et-mousqueton-2026';

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer();
});
afterAll(async () => {
  await server.close();
});

const refusal = ({ status, json }: Answer) => [status, ProblemSchema.parse(json).code];
const sessionsOf = (id: string) =>
  server.database.db.select().from(authSessions).where(eq(authSessions.userId, id));

describe('connexion', () => {
  it('ouvre une session gardée par le serveur, dans un cookie protégé', async () => {
    const { account, provisionalPassword } = await server.createAccount('cookie', ['member']);
    const answer = await server.browser().signIn('COOKIE@club.example', provisionalPassword);
    expect(answer.status).toBe(200);
    // Ni jeton ni compte dans la réponse : la session n'est que dans le cookie.
    expect(answer.json).toEqual({ passwordChangeRequired: true });
    expect(answer.headers.get('cache-control')).toBe('no-store');
    const cookies = answer.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    const attributes = cookies[0]?.split('; ').slice(1);
    expect(cookies[0]).toMatch(/^__Secure-app\.session_token=/);
    expect(attributes).toEqual(
      expect.arrayContaining(['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']),
    );
    const sessions = await sessionsOf(account.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ ipAddress: null, userAgent: null });
    expect(await lastSignInOf(server, account.id)).toBeInstanceOf(Date);
  });

  it('refuse de la même façon un email inconnu, un mauvais mot de passe et un compte désactivé', async () => {
    const known = await server.createAccount('connu', ['member']);
    const closed = await server.createAccount('ferme', ['member']);
    await server.users.deactivate(closed.account.id, known.account.id);
    const answers = [
      await server.browser().signIn('inconnu@club.example', NEW_PASSWORD),
      await server.browser().signIn(known.account.email, NEW_PASSWORD),
      await server.browser().signIn(closed.account.email, closed.provisionalPassword),
    ];
    for (const answer of answers) {
      expect(refusal(answer)).toEqual([401, 'auth.invalid_credentials']);
      expect(answer.json).toEqual(answers[0]?.json);
      expect(answer.headers.getSetCookie()).toEqual([]);
    }
    expect(await sessionsOf(closed.account.id)).toEqual([]);
  });

  it('refuse une route protégée sans session, ou avec un cookie inventé', async () => {
    const visitor = server.browser();
    expect(refusal(await visitor.call('GET', '/v1/me'))).toEqual([401, 'auth.unauthenticated']);
    visitor.cookie = '__Secure-app.session_token=invente.invente';
    expect(refusal(await visitor.call('GET', '/v1/me'))).toEqual([401, 'auth.unauthenticated']);
  });

  it('ferme la session sur le serveur à la déconnexion', async () => {
    const { id, browser } = await server.signedInAs('sortie', ['member']);
    const { cookie } = browser;
    expect((await browser.call('POST', '/v1/auth/sign-out')).status).toBe(204);
    expect(browser.cookie).toBeUndefined();
    expect(await sessionsOf(id)).toEqual([]);
    // Le cookie copié avant la déconnexion ne sert plus.
    browser.cookie = cookie;
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
  });

  it('prolonge une session qui sert, et refuse une session éteinte (H250)', async () => {
    const { id, browser } = await server.signedInAs('duree', ['member']);
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
    const expireOn = (date: Date) =>
      server.database.db
        .update(authSessions)
        .set({ expiresAt: date })
        .where(eq(authSessions.userId, id));

    await expireOn(inDays(28));
    const answer = await browser.call('GET', '/v1/me');
    expect(answer.status).toBe(200);
    expect(answer.headers.getSetCookie()[0]).toContain('Max-Age=2592000');
    const [session] = await sessionsOf(id);
    expect(session?.expiresAt.getTime()).toBeGreaterThan(inDays(29.9).getTime());

    await expireOn(inDays(-1));
    expect((await browser.call('GET', '/v1/me')).status).toBe(401);
  });

  it.each([
    ['un autre site', { Origin: 'https://ailleurs.example' }],
    ['une page sans origine', { Origin: 'null' }],
  ])('refuse une écriture envoyée par %s', async (_title, headers) => {
    const { browser } = await server.signedInAs(`origine-${String(headers.Origin.length)}`, [
      'administrator',
    ]);
    const answer = await browser.call('POST', '/v1/auth/sign-out', undefined, headers);
    expect(refusal(answer)).toEqual([403, 'auth.origin_refused']);
    expect((await browser.call('GET', '/v1/me')).status).toBe(200);
  });
});

describe('mot de passe provisoire', () => {
  it('ne permet que de le changer ou de se déconnecter, puis ouvre le reste', async () => {
    const { account, provisionalPassword } = await server.createAccount('premier-acces', [
      'administrator',
    ]);
    const visitor = server.browser();
    await visitor.signIn(account.email, provisionalPassword);
    for (const [method, path] of [
      ['GET', '/v1/me'],
      ['GET', '/v1/users'],
      ['POST', '/v1/users'],
      ['POST', `/v1/users/${account.id}/password-reset`],
    ] as const) {
      expect(refusal(await visitor.call(method, path))).toEqual([
        403,
        'auth.password_change_required',
      ]);
    }

    const change = await visitor.call('POST', '/v1/me/password', {
      currentPassword: provisionalPassword,
      newPassword: NEW_PASSWORD,
    });
    expect(change.status).toBe(204);
    expect(MeSchema.parse((await visitor.call('GET', '/v1/me')).json).id).toBe(account.id);
    const [user] = await server.database.db.select().from(users).where(eq(users.id, account.id));
    expect(user?.activatedAt).toBeInstanceOf(Date);

    const later = server.browser();
    expect((await later.signIn(account.email, provisionalPassword)).status).toBe(401);
    expect((await later.signIn(account.email, NEW_PASSWORD)).json).toEqual({
      passwordChangeRequired: false,
    });
  });

  it.each<[string, (current: string) => object, number, string]>([
    [
      'le mot de passe actuel est faux',
      () => ({ currentPassword: 'pas-le-bon', newPassword: NEW_PASSWORD }),
      400,
      'auth.current_password_invalid',
    ],
    [
      'le nouveau est le provisoire',
      (current) => ({ currentPassword: current, newPassword: current }),
      400,
      'request.invalid',
    ],
    [
      'le nouveau a 11 caractères',
      (current) => ({ currentPassword: current, newPassword: 'a'.repeat(11) }),
      400,
      'request.invalid',
    ],
    [
      'le nouveau a 129 caractères',
      (current) => ({ currentPassword: current, newPassword: 'a'.repeat(129) }),
      400,
      'request.invalid',
    ],
  ])('reste provisoire si %s', async (title, body, status, code) => {
    const name = title.replaceAll(/[^a-z0-9]/g, '');
    const { account, provisionalPassword } = await server.createAccount(name, ['member']);
    const visitor = server.browser();
    await visitor.signIn(account.email, provisionalPassword);
    const answer = await visitor.call('POST', '/v1/me/password', body(provisionalPassword));
    expect(refusal(answer)).toEqual([status, code]);
    expect(refusal(await visitor.call('GET', '/v1/me'))).toEqual([
      403,
      'auth.password_change_required',
    ]);
  });

  it('ferme les autres sessions au changement', async () => {
    const { email, password, browser } = await server.signedInAs('deux-appareils', ['member']);
    const phone = server.browser();
    await phone.signIn(email, password);
    await browser.call('POST', '/v1/me/password', {
      currentPassword: password,
      newPassword: NEW_PASSWORD,
    });
    expect((await browser.call('GET', '/v1/me')).status).toBe(200);
    expect((await phone.call('GET', '/v1/me')).status).toBe(401);
  });
});

describe('limiteur de débit (H251)', () => {
  const expectBlocked = (answer: Answer) => {
    expect(refusal(answer)).toEqual([429, 'auth.too_many_attempts']);
    const seconds = Number(answer.headers.get('retry-after'));
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(60);
  };

  it('refuse le sixième essai pour un même email, d’où qu’il vienne', async () => {
    const { account, provisionalPassword } = await server.createAccount('essais', ['member']);
    const neighbour = await server.createAccount('voisin', ['member']);
    const visitor = server.browser();
    for (let i = 0; i < 4; i++) {
      expect((await visitor.signIn(account.email, `mauvais-essai-${String(i)}`)).status).toBe(401);
    }
    const elsewhere = server.browser();
    // Écrit en majuscules, c'est le même email.
    expect((await elsewhere.signIn(account.email.toUpperCase(), 'mauvais')).status).toBe(401);
    // Même le bon mot de passe est refusé.
    expectBlocked(await visitor.signIn(account.email, provisionalPassword));
    expectBlocked(await elsewhere.signIn(account.email, provisionalPassword));
    // Sur le même réseau, un autre compte se connecte.
    const other = await visitor.signIn(neighbour.account.email, neighbour.provisionalPassword);
    expect(other.status).toBe(200);
  });

  it('limite de la même façon un email inconnu', async () => {
    const attempt = () => server.browser().signIn('personne@club.example', 'mauvais');
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    expectBlocked(await attempt());
  });

  it('refuse le 21e essai d’une même adresse IP, sans user les essais du compte visé', async () => {
    const target = await server.createAccount('cible', ['member']);
    const visitor = server.browser();
    // Se donner une autre adresse n'y change rien.
    const attempt = (i: number, email: string) =>
      visitor.call(
        'POST',
        '/v1/auth/sign-in',
        { email, password: 'mauvais' },
        { 'X-Client-IP': `192.0.2.${String(i)}` },
      );
    for (let i = 0; i < 20; i++) {
      expect((await attempt(i, `inconnu-${String(i)}@club.example`)).status).toBe(401);
    }
    for (let i = 20; i < 26; i++) expectBlocked(await attempt(i, target.account.email));
    const answer = await server.browser().signIn(target.account.email, target.provisionalPassword);
    expect(answer.status).toBe(200);
  });

  const guessCurrent = (browser: Browser) =>
    browser.call('POST', '/v1/me/password', {
      currentPassword: 'pas-le-bon',
      newPassword: NEW_PASSWORD,
    });

  it('limite par compte les essais du mot de passe actuel, sur tous ses appareils', async () => {
    const { email, password, browser } = await server.signedInAs('essais-actuel', ['member']);
    const phone = server.browser();
    await phone.signIn(email, password);
    for (let i = 0; i < 4; i++) expect((await guessCurrent(browser)).status).toBe(400);
    expect((await guessCurrent(phone)).status).toBe(400);
    expectBlocked(await guessCurrent(phone));
    expectBlocked(await guessCurrent(browser));
  });

  it('limite aussi ces essais par adresse IP', async () => {
    const network = { 'X-Forwarded-For': '198.51.100.7' };
    const change = { currentPassword: 'pas-le-bon', newPassword: NEW_PASSWORD };
    for (let person = 0; person < 5; person++) {
      const { browser } = await server.signedInAs(`reseau-${String(person)}`, ['member']);
      const attempt = () => browser.call('POST', '/v1/me/password', change, network);
      if (person === 4) expectBlocked(await attempt());
      else for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(400);
    }
  });
});

describe('secrets', () => {
  it('n’écrit ni mot de passe, ni jeton, ni email au journal technique, même en panne', async () => {
    const { id, email, password, browser } = await server.signedInAs('journal', ['administrator']);
    const [session] = await sessionsOf(id);
    const [stored] = await server.database.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, id));
    const rename = (from: string, to: string) =>
      server.database.db.execute(sql.raw(`alter table ${from} rename to ${to}`));

    await server.browser().signIn(email, 'un-mauvais-essai');
    await fetch(`${await server.app.getUrl()}/v1/auth/sign-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: APP_ORIGIN },
      body: `{"email":"${email}","password":"${password}`,
    });
    await rename('auth_sessions', 'panne');
    try {
      expect(refusal(await browser.call('GET', '/v1/me'))).toEqual([500, 'server.error']);
      expect(refusal(await new Browser(await server.app.getUrl()).signIn(email, password))).toEqual(
        [500, 'server.error'],
      );
    } finally {
      await rename('panne', 'auth_sessions');
    }

    const logs = server.logs.join('\n');
    expect(logs).toContain('PostgreSQL 42P01');
    for (const secret of [email, password, 'un-mauvais-essai', session?.token, stored?.password]) {
      expect(secret).toBeTruthy();
      expect(logs).not.toContain(secret);
    }
  });
});
