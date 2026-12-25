import type { Permission } from '@app/domain';
import {
  Inject,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { CONFIG, type Config } from '../config';
import { ProblemException } from '../http/problem';
import { ACCESS_RULE, type AccessRule, type AuthenticatedRequest } from './access.decorators';
import { AuthService } from './auth.service';
import { CurrentUserService } from './current-user.service';

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function forbidden(code: string, detail?: string): ProblemException {
  return new ProblemException(403, code, 'Action non permise', detail);
}

/**
 * Phase D, « Autorisations » : vérifie chaque route, avant toute lecture de ce qu'elle désigne. Le
 * refus est donc le même que la ressource existe ou non.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly currentUser: CurrentUserService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rule === undefined) {
      this.logger.error(`Route sans règle d'accès : ${request.method} ${context.getClass().name}`);
      throw forbidden('auth.forbidden');
    }
    // Une écriture ne vient que de l'application : un autre site ne peut pas se servir du cookie.
    if (
      !READ_METHODS.includes(request.method) &&
      request.headers.origin !== this.config.appOrigin
    ) {
      throw forbidden('auth.origin_refused', 'Requête envoyée depuis un autre site');
    }
    if (rule.kind === 'public') return true;

    const userId = await this.auth.sessionUserId(request, response);
    const user = userId === undefined ? undefined : await this.currentUser.read(userId);
    if (user === undefined) {
      throw new ProblemException(401, 'auth.unauthenticated', 'Connexion nécessaire');
    }
    const provisionalAllowed = rule.kind === 'signed_in' && rule.withProvisionalPassword;
    if (user.passwordProvisional && !provisionalAllowed) {
      throw forbidden(
        'auth.password_change_required',
        'Changez d’abord votre mot de passe provisoire',
      );
    }
    if (rule.kind === 'permission') requirePermission(user.permissions, rule.permission);
    request.user = user;
    return true;
  }
}

function requirePermission(granted: ReadonlySet<Permission>, permission: Permission): void {
  if (!granted.has(permission)) {
    throw forbidden('auth.forbidden', `Permission requise : ${permission}`);
  }
}
