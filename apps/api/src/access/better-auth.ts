/**
 * Better Auth (D-27), qui vérifie les mots de passe, tient les sessions et limite les essais. Ses
 * propres routes ne sont pas ouvertes : `AuthService` l'appelle, et l'API garde son contrat.
 */
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@app/contracts';
import { authAccounts, authSessions, authVerifications, users, type Database } from '@app/db';
import { Logger } from '@nestjs/common';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Config } from '../config';
import { AttemptLimiter } from './attempt-limiter';

const DAY = 24 * 60 * 60;
/** H250, validée le 25/12 : une session s'éteint après 30 jours sans venir ; venir la prolonge. */
const SESSION_SECONDS = 30 * DAY;
/** H251, validée le 25/12 : les essais permis en une minute, sur chacune des deux routes. */
const ATTEMPTS_PER_EMAIL = { window: 60, max: 5 };
const ATTEMPTS_PER_IP = { window: 60, max: 20 };

const SIGN_IN = '/sign-in/email';
const CHANGE_PASSWORD = '/change-password';
const SignInBodySchema = z.object({ email: z.string() });

/** L'adresse du client, que seul `AuthService` écrit : celle que le client enverrait est ignorée. */
export const CLIENT_IP_HEADER = 'x-client-ip';
/** L'attente en secondes, dans le refus du limiteur de Better Auth comme dans le nôtre. */
export const RETRY_AFTER_HEADER = 'x-retry-after';

export function createBetterAuth(db: Database, config: Pick<Config, 'appOrigin' | 'authSecret'>) {
  const logger = new Logger('BetterAuth');
  const limiter = new AttemptLimiter();
  return betterAuth({
    baseURL: config.appOrigin,
    secret: config.authSecret,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: 'pg',
      transaction: true,
      schema: {
        user: users,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    user: { fields: { name: 'displayName' } },
    account: {
      additionalFields: {
        passwordIsProvisional: { type: 'boolean', required: false, input: false, returned: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      // Un compte se crée par un administrateur (décision du 24/12).
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
    },
    session: { expiresIn: SESSION_SECONDS, updateAge: DAY },
    rateLimit: {
      enabled: true,
      customStorage: { consume: (key, rule) => Promise.resolve(limiter.consume(key, rule)) },
      customRules: { [SIGN_IN]: ATTEMPTS_PER_IP, [CHANGE_PASSWORD]: ATTEMPTS_PER_IP },
    },
    hooks: {
      // Après la limite par adresse IP : une adresse bloquée n'use plus les essais d'un compte.
      before: createAuthMiddleware(async (ctx) => {
        let email: string | undefined;
        if (ctx.path === SIGN_IN) email = SignInBodySchema.parse(ctx.body).email;
        if (ctx.path === CHANGE_PASSWORD) email = (await getSessionFromCtx(ctx))?.user.email;
        if (email === undefined) return;
        // Un email inconnu compte aussi : le refus ne dit pas si le compte existe.
        const key = `${ctx.path} ${email.toLowerCase()}`;
        const { allowed, retryAfter } = limiter.consume(key, ATTEMPTS_PER_EMAIL);
        if (!allowed) {
          throw new APIError('TOO_MANY_REQUESTS', undefined, {
            [RETRY_AFTER_HEADER]: String(retryAfter),
          });
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [user] = await db
              .select({ isActive: users.isActive })
              .from(users)
              .where(eq(users.id, session.userId));
            if (user?.isActive !== true) throw new APIError('UNAUTHORIZED');
            // Minimisation (phase D, RGPD) : ni l'adresse IP ni l'appareil ne sont gardés (H246).
            return { data: { ipAddress: null, userAgent: null } };
          },
        },
      },
      account: {
        update: {
          // Better Auth n'écrit un mot de passe que si la personne le change elle-même.
          before: (account) =>
            Promise.resolve({
              data: account.password === undefined ? {} : { passwordIsProvisional: false },
            }),
        },
      },
    },
    advanced: {
      cookiePrefix: 'app',
      // Phase D : cookie `Secure`, toujours. Les navigateurs l'acceptent aussi sur localhost.
      useSecureCookies: true,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      disableCSRFCheck: false,
      disableOriginCheck: false,
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      // D-20 : la base donne l'identifiant (`uuidv7()`).
      database: { generateId: false },
    },
    onAPIError: { throw: true },
    logger: {
      level: 'warn',
      // Ni les arguments ni la suite du message : une erreur SQL y cite un jeton ou un email.
      log: (level, message: unknown) => {
        const line = typeof message === 'string' ? message.split('\n')[0] : 'Erreur';
        logger[level === 'error' ? 'error' : 'warn'](line);
      },
    },
  });
}

export type BetterAuth = ReturnType<typeof createBetterAuth>;
