import {
  authAccounts,
  permissions,
  ppeQualifications,
  rolePermissions,
  roles,
  userRoles,
  users,
  type Database,
} from '@app/db';
import {
  PERMISSIONS,
  ROLES,
  isQualifiedOn,
  isoDate,
  withQualification,
  type Permission,
  type PpeQualification,
  type Role,
} from '@app/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DATABASE } from '../database/database.module';

export interface CurrentUser {
  readonly id: string;
  readonly displayName: string;
  readonly roles: readonly Role[];
  /** L'union des permissions de ses rôles, moins celles qui demandent une habilitation absente. */
  readonly permissions: ReadonlySet<Permission>;
  readonly ppeQualified: boolean;
  readonly passwordProvisional: boolean;
}

/** Ce qu'une personne peut faire, lu en base à chaque requête : un changement vaut aussitôt. */
@Injectable()
export class CurrentUserService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** `undefined` si le compte est désactivé. */
  async read(id: string): Promise<CurrentUser | undefined> {
    const [account] = await this.db
      .select({
        displayName: users.displayName,
        passwordProvisional: authAccounts.passwordIsProvisional,
        today: sql<string>`app_today()::text`,
      })
      .from(users)
      .innerJoin(authAccounts, eq(authAccounts.userId, users.id))
      .where(and(eq(users.id, id), users.isActive));
    if (account === undefined) return undefined;

    const granted = await this.db
      .select({ role: roles.code, permission: permissions.code })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
      .leftJoin(permissions, eq(permissions.code, rolePermissions.permissionCode))
      .where(eq(userRoles.userId, id));
    const roleCodes = new Set(granted.map((g) => g.role));
    const today = isoDate(account.today);
    const qualifications = await this.qualificationsOf(id);
    const effective = withQualification(
      granted.flatMap((g) => g.permission ?? []),
      qualifications,
      today,
    );
    return {
      id,
      displayName: account.displayName,
      roles: ROLES.filter((r) => roleCodes.has(r)),
      permissions: new Set(PERMISSIONS.filter((p) => effective.has(p))),
      ppeQualified: isQualifiedOn(qualifications, today),
      passwordProvisional: account.passwordProvisional,
    };
  }

  private async qualificationsOf(userId: string): Promise<PpeQualification[]> {
    const rows = await this.db
      .select({
        grantedOn: ppeQualifications.grantedOn,
        validUntil: ppeQualifications.validUntil,
        revokedOn: ppeQualifications.revokedOn,
      })
      .from(ppeQualifications)
      .where(eq(ppeQualifications.userId, userId));
    return rows.map((r) => ({
      grantedOn: isoDate(r.grantedOn),
      ...(r.validUntil === null ? {} : { validUntil: isoDate(r.validUntil) }),
      ...(r.revokedOn === null ? {} : { revokedOn: isoDate(r.revokedOn) }),
    }));
  }
}
