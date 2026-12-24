import type { Permission } from '@app/domain';
import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { CurrentUser } from './current-user.service';

/** Qui peut appeler une route. Une route qui ne le dit pas est refusée à tous (AccessGuard). */
export type AccessRule =
  | { readonly kind: 'public' }
  | { readonly kind: 'signed_in'; readonly withProvisionalPassword: boolean }
  | { readonly kind: 'permission'; readonly permission: Permission };

export const ACCESS_RULE = Symbol('ACCESS_RULE');
const rule = (value: AccessRule) => SetMetadata(ACCESS_RULE, value);

/** Sans connexion. */
export const Public = () => rule({ kind: 'public' });

/** Toute personne connectée, une fois son mot de passe provisoire changé. */
export const SignedIn = () => rule({ kind: 'signed_in', withProvisionalPassword: false });

/** Toute personne connectée, même avec un mot de passe provisoire : le changer. */
export const SignedInWithAnyPassword = () =>
  rule({ kind: 'signed_in', withProvisionalPassword: true });

/** Les personnes dont un rôle accorde cette permission (phase B, section 7). */
export const RequirePermission = (permission: Permission) =>
  rule({ kind: 'permission', permission });

export type AuthenticatedRequest = Request & { user?: CurrentUser };

/** La personne connectée, que la garde a déjà lue. */
export const User = createParamDecorator((_: unknown, context: ExecutionContext): CurrentUser => {
  const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (user === undefined) throw new Error('@User() sur une route publique');
  return user;
});
