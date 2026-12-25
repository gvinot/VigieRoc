import type { PasswordChange, SignIn, SignedIn } from '@app/contracts';
import { authAccounts, users, type Database } from '@app/db';
import { Inject, Injectable } from '@nestjs/common';
import { isAPIError } from 'better-auth/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { Request as HttpRequest, Response as HttpResponse } from 'express';
import { z } from 'zod';
import { CONFIG, type Config } from '../config';
import { DATABASE } from '../database/database.module';
import { ProblemException } from '../http/problem';
import {
  CLIENT_IP_HEADER,
  RETRY_AFTER_HEADER,
  createBetterAuth,
  type BetterAuth,
} from './better-auth';

const SignInAnswerSchema = z.object({ user: z.object({ id: z.uuid() }) });

/** La connexion : traduit entre le contrat de l'API et Better Auth. */
@Injectable()
export class AuthService {
  private readonly auth: BetterAuth;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
  ) {
    this.auth = createBetterAuth(db, config);
  }

  /**
   * Un seul refus pour un email inconnu, un mauvais mot de passe et un compte désactivé : la
   * réponse ne dit pas si le compte existe.
   */
  async signIn(credentials: SignIn, req: HttpRequest, res: HttpResponse): Promise<SignedIn> {
    const answer = await this.call('/sign-in/email', credentials, req, res);
    if (!answer.ok) {
      throw new ProblemException(
        401,
        'auth.invalid_credentials',
        'Connexion refusée',
        'Email ou mot de passe incorrect, ou compte désactivé',
      );
    }
    const { user } = SignInAnswerSchema.parse(await answer.json());
    await this.db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    const [account] = await this.db
      .select({ passwordChangeRequired: authAccounts.passwordIsProvisional })
      .from(authAccounts)
      .where(eq(authAccounts.userId, user.id));
    return { passwordChangeRequired: account?.passwordChangeRequired ?? true };
  }

  async signOut(req: HttpRequest, res: HttpResponse): Promise<void> {
    await this.call('/sign-out', {}, req, res);
  }

  /** Ferme aussi toutes les autres sessions, et en ouvre une nouvelle pour cet appareil (H250). */
  async changePassword(
    userId: string,
    change: PasswordChange,
    req: HttpRequest,
    res: HttpResponse,
  ): Promise<void> {
    const body = { ...change, revokeOtherSessions: true };
    const answer = await this.call('/change-password', body, req, res);
    if (!answer.ok) {
      throw new ProblemException(
        400,
        'auth.current_password_invalid',
        'Mot de passe inchangé',
        'Le mot de passe actuel est incorrect',
      );
    }
    await this.db
      .update(users)
      .set({ activatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.activatedAt)));
  }

  /** Qui a ouvert la session du cookie ; prolonge une session qui sert (H250). */
  async sessionUserId(req: HttpRequest, res: HttpResponse): Promise<string | undefined> {
    const { headers, response } = await this.auth.api.getSession({
      headers: this.headersOf(req),
      returnHeaders: true,
    });
    forwardCookies(headers, res);
    return response?.user.id;
  }

  /** Passe par le routeur de Better Auth : lui seul applique le limiteur de débit. */
  private async call(
    path: string,
    body: object,
    req: HttpRequest,
    res: HttpResponse,
  ): Promise<Response> {
    const headers = this.headersOf(req);
    headers.set('content-type', 'application/json');
    const answer = await this.auth
      .handler(
        new Request(`${this.config.appOrigin}/api/auth${path}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        }),
      )
      .catch((error: unknown) => {
        // Un refus de Better Auth ; une panne, elle, remonte jusqu'à ProblemFilter.
        if (isAPIError(error) && error.statusCode < 500) {
          return new Response(null, {
            status: error.statusCode,
            headers: error.headers as NonNullable<ResponseInit['headers']>,
          });
        }
        throw error;
      });
    if (answer.status === 429) {
      res.setHeader('Retry-After', answer.headers.get(RETRY_AFTER_HEADER) ?? '60');
      throw new ProblemException(
        429,
        'auth.too_many_attempts',
        'Trop d’essais',
        'Attendez une minute avant de réessayer',
      );
    }
    forwardCookies(answer.headers, res);
    return answer;
  }

  private headersOf(req: HttpRequest): Headers {
    const headers = new Headers({ origin: this.config.appOrigin });
    if (req.headers.cookie !== undefined) headers.set('cookie', req.headers.cookie);
    if (req.ip !== undefined) headers.set(CLIENT_IP_HEADER, req.ip);
    return headers;
  }
}

function forwardCookies(from: Headers, res: HttpResponse): void {
  for (const cookie of from.getSetCookie()) res.append('Set-Cookie', cookie);
}
