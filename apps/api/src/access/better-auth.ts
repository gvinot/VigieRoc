/**
 * Better Auth (D-27), qui vérifie les mots de passe, tient les sessions et limite les essais. Ses
 * propres routes ne sont pas ouvertes : `AuthService` l'appelle, et l'API garde son contrat.
 */
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@app/contracts';
import { authAccounts, authSessions, authVerifications, users, type Database } from '@app/db';
import { Logger } from '@nestjs/common';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { eq } from 'drizzle-orm';
import type { Config } from '../config';

const DAY = 24 * 60 * 60;
/** [HYPOTHÈSE H250] Une session s'éteint après 7 jours sans venir ; venir la prolonge. */
const SESSION_SECONDS = 7 * DAY;
/** [HYPOTHÈSE H251] Cinq essais, puis une minute d'attente, par adresse IP et par route. */
const ATTEMPTS = { window: 60, max: 5 };

/** L'adresse du client, que seul `AuthService` écrit : celle que le client enverrait est ignorée. */
export const CLIENT_IP_HEADER = 'x-client-ip';

export function createBetterAuth(db: Database, config: Pick<Config, 'appOrigin' | 'authSecret'>) {
  const logger = new Logger('BetterAuth');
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
      // En mémoire : un seul serveur par club (D-31). Un redémarrage remet les compteurs à zéro.
      storage: 'memory',
      customRules: { '/sign-in/email': ATTEMPTS, '/change-password': ATTEMPTS },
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
