/** Un serveur de test : l'application entière, sur sa propre base, appelée comme un navigateur. */
import { SignedInSchema, type ProvisionalPassword } from '@app/contracts';
import { authAccounts, loadAccess, users } from '@app/db';
import { createTestDatabase, type TestDatabase } from '@app/db/testing';
import type { Role } from '@app/domain';
import type { INestApplication, LoggerService, Type } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { UsersService } from '../access/users.service';
import { createApp } from '../app';
import { APP_ORIGIN, testConfig } from './config';

export interface Answer {
  readonly status: number;
  readonly json: unknown;
  readonly headers: Headers;
}

/** Un navigateur : une adresse IP, un cookie de session, et l'origine de l'application. */
export class Browser {
  private static count = 0;
  private readonly ip = `10.0.${String(Math.floor(++Browser.count / 250))}.${String(Browser.count % 250)}`;
  cookie: string | undefined;

  constructor(private readonly baseUrl: string) {}

  async call(
    method: string,
    path: string,
    body?: unknown,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<Answer> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Origin: APP_ORIGIN,
        'X-Forwarded-For': this.ip,
        ...(this.cookie === undefined ? {} : { Cookie: this.cookie }),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      this.cookie = /Max-Age=0/i.test(cookie) ? undefined : cookie.split(';')[0];
    }
    const text = await response.text();
    return {
      status: response.status,
      json: text === '' ? undefined : (JSON.parse(text) as unknown),
      headers: response.headers,
    };
  }

  signIn(email: string, password: string): Promise<Answer> {
    return this.call('POST', '/v1/auth/sign-in', { email, password });
  }
}

/** Garde tout ce que le serveur écrit à son journal technique. */
class CapturedLogs implements LoggerService {
  readonly lines: string[] = [];
  private readonly keep = (...values: unknown[]) => {
    this.lines.push(
      values.map((v) => (v instanceof Error ? (v.stack ?? '') : String(v))).join(' '),
    );
  };
  readonly log = this.keep;
  readonly warn = this.keep;
  readonly error = this.keep;
}

export interface RunningServer {
  readonly app: INestApplication;
  readonly database: TestDatabase;
  readonly users: UsersService;
  readonly logs: readonly string[];
  readonly browser: () => Browser;
  /** Remet un mot de passe, déjà rendu définitif, et ouvre une session avec lui. */
  readonly signIn: (account: Account) => Promise<{ password: string; browser: Browser }>;
  readonly close: () => Promise<void>;
}

interface Account {
  readonly id: string;
  readonly email: string;
}

/** Lance l'application sur une base déjà remplie. */
export async function serve(
  database: TestDatabase,
  extraModules: readonly Type[] = [],
): Promise<RunningServer> {
  const app = await createApp(testConfig(database.url), extraModules);
  const logs = new CapturedLogs();
  app.useLogger(logs);
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const service = new UsersService(database.db);
  const browser = () => new Browser(url);
  return {
    app,
    database,
    users: service,
    logs: logs.lines,
    browser,
    signIn: async ({ id, email }) => {
      const { provisionalPassword: password } = await service.resetPassword(id, id);
      await database.db
        .update(authAccounts)
        .set({ passwordIsProvisional: false })
        .where(eq(authAccounts.userId, id));
      const visitor = browser();
      const answer = await visitor.signIn(email, password);
      if (SignedInSchema.parse(answer.json).passwordChangeRequired) throw new Error('Provisoire');
      return { password, browser: visitor };
    },
    close: async () => {
      await app.close();
      await database.close();
    },
  };
}

export interface TestServer extends RunningServer {
  /** Un compte neuf, avec son mot de passe provisoire. */
  readonly createAccount: (name: string, roles: readonly Role[]) => Promise<ProvisionalPassword>;
  /** Un navigateur connecté à un compte neuf, dont le mot de passe n'est plus provisoire. */
  readonly signedInAs: (
    name: string,
    roles: readonly Role[],
  ) => Promise<Account & { password: string; browser: Browser }>;
}

/** Une base neuve, avec les rôles par défaut et le premier administrateur. */
export async function startTestServer(extraModules: readonly Type[] = []): Promise<TestServer> {
  const database = await createTestDatabase();
  await loadAccess(database.db);
  const server = await serve(database, extraModules);
  const first = await server.users.createFirstAdministrator({
    email: 'premier.administrateur@club.example',
    displayName: 'Premier administrateur',
  });
  const createAccount: TestServer['createAccount'] = (name, roles) =>
    server.users.create(
      { email: `${name}@club.example`, displayName: name, roles: [...roles] },
      first.account.id,
    );
  return {
    ...server,
    createAccount,
    signedInAs: async (name, roles) => {
      const { account } = await createAccount(name, roles);
      return { id: account.id, email: account.email, ...(await server.signIn(account)) };
    },
  };
}

/** La dernière connexion d'un compte. */
export async function lastSignInOf({ database }: RunningServer, id: string): Promise<Date | null> {
  const [row] = await database.db
    .select({ lastLoginAt: users.lastLoginAt })
    .from(users)
    .where(eq(users.id, id));
  return row?.lastLoginAt ?? null;
}
