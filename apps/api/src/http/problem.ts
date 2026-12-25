import type { Problem } from '@app/contracts';
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { DrizzleQueryError } from 'drizzle-orm';
import type { Response } from 'express';
import pg from 'pg';

/** Un refus au format « problem+json » (RFC 9457), le même que celui de l'API simulée. */
export class ProblemException extends HttpException {
  constructor(status: number, code: string, title: string, detail?: string) {
    const problem: Problem = {
      type: 'about:blank',
      title,
      status,
      code,
      ...(detail === undefined ? {} : { detail }),
    };
    super(problem, status);
    this.message = detail ?? title;
  }
}

/** Le code d'une erreur que NestJS ou Express lève avant nos contrôleurs. */
const CODES: Readonly<Record<number, readonly [code: string, title: string]>> = {
  404: ['route.not_found', 'Introuvable'],
  413: ['request.too_large', 'Requête trop grande'],
};

/**
 * Donne à toute erreur le format du contrat. Une erreur imprévue répond 500 sans sa cause, qui va
 * au journal technique, sans les valeurs reçues.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException && !isFrameworkError(error)) {
      if (error instanceof ProblemException) response.type('application/problem+json');
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    const status = statusOf(error);
    if (status >= 500) this.logger.error(describeError(error));
    const [code, title] =
      status >= 500
        ? (['server.error', 'Erreur du serveur'] as const)
        : (CODES[status] ?? ['request.invalid', 'Requête invalide']);
    const problem = new ProblemException(status, code, title);
    response.status(status).type('application/problem+json').json(problem.getResponse());
  }
}

/** Les erreurs de NestJS lui-même ont un corps à lui (`statusCode`), en anglais. */
function isFrameworkError(error: HttpException): boolean {
  const body = error.getResponse();
  return typeof body === 'string' || 'statusCode' in body;
}

/** Express signale un corps illisible par une erreur qui porte son statut. */
function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  const status = error instanceof Error && 'status' in error ? error.status : undefined;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : 500;
}

/**
 * Ce qu'on peut écrire d'une erreur au journal technique (phase D : sans données personnelles). Les
 * messages de Drizzle et de PostgreSQL citent les valeurs de la requête : un email, un jeton, le
 * hachage d'un mot de passe. Il n'en reste que le code, la contrainte et l'endroit.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Erreur inconnue';
  const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  const cause = error.cause === undefined ? [] : [`Cause : ${describeError(error.cause)}`];
  return [summaryOf(error), ...frames, ...cause].join('\n');
}

function summaryOf(error: Error): string {
  if (error instanceof DrizzleQueryError) return 'Requête SQL refusée';
  if (error instanceof pg.DatabaseError) {
    return `PostgreSQL ${error.code ?? '?'} ${error.constraint ?? error.table ?? ''}`.trimEnd();
  }
  return `${error.name} : ${error.message}`;
}
