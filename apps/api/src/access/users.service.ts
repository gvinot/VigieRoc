import type { ProvisionalPassword, UserAccount, UserAccountCreate } from '@app/contracts';
import {
  authAccounts,
  authSessions,
  roles,
  userEvents,
  userRoles,
  users,
  type Database,
} from '@app/db';
import { ROLES, type Role } from '@app/domain';
import { Inject, Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { DrizzleQueryError, asc, eq, inArray } from 'drizzle-orm';
import pg from 'pg';
import { DATABASE } from '../database/database.module';
import { ProblemException } from '../http/problem';
import { generateProvisionalPassword } from './passwords';

/** Le fournisseur de Better Auth pour un email et un mot de passe. */
const PASSWORD_PROVIDER = 'credential';

function refused(code: string, detail: string): ProblemException {
  return new ProblemException(409, code, 'Opération refusée', detail);
}

/**
 * Les comptes (décision du 24/12). Chaque changement et sa ligne au journal `user_events` sont dans
 * la même transaction. `actorId` est l'administrateur qui agit.
 */
@Injectable()
export class UsersService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  list(): Promise<UserAccount[]> {
    return readAccounts(this.db);
  }

  create(account: UserAccountCreate, actorId: string): Promise<ProvisionalPassword> {
    return this.insert(account, actorId);
  }

  /** `admin:create` : le premier administrateur. Personne n'est connecté : le journal le dit. */
  createFirstAdministrator(
    account: Pick<UserAccountCreate, 'email' | 'displayName'>,
  ): Promise<ProvisionalPassword> {
    return this.insert({ ...account, roles: ['administrator'] }, null);
  }

  async deactivate(id: string, actorId: string): Promise<UserAccount> {
    return this.db.transaction(async (tx) => {
      await lockAdministrators(tx);
      const account = await requireAccount(tx, id);
      if (!account.active) return account;
      await keepAnAdministrator(tx, account);
      await tx
        .update(users)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(users.id, id));
      await tx.delete(authSessions).where(eq(authSessions.userId, id));
      await tx
        .insert(userEvents)
        .values({ userId: id, eventType: 'user_deactivated', actorUserId: actorId });
      return { ...account, active: false };
    });
  }

  /**
   * Q112 : les rôles, gardés par la désactivation, valent de nouveau. L'ancien mot de passe ne sert
   * plus.
   */
  async reactivate(id: string, actorId: string): Promise<ProvisionalPassword> {
    const provisional = await newProvisionalPassword();
    return this.db.transaction(async (tx) => {
      await lockAdministrators(tx);
      const account = await requireAccount(tx, id);
      if (account.active) throw refused('user.already_active', 'Ce compte est déjà actif');
      await tx.update(users).set({ isActive: true, updatedAt: new Date() }).where(eq(users.id, id));
      await setProvisionalPassword(tx, id, provisional.hash);
      await tx
        .insert(userEvents)
        .values({ userId: id, eventType: 'user_reactivated', actorUserId: actorId });
      return {
        account: { ...account, active: true, passwordProvisional: true },
        provisionalPassword: provisional.password,
      };
    });
  }

  async setRoles(id: string, wanted: readonly Role[], actorId: string): Promise<UserAccount> {
    const next = ROLES.filter((r) => wanted.includes(r));
    return this.db.transaction(async (tx) => {
      await lockAdministrators(tx);
      const account = await requireAccount(tx, id);
      if (next.join() === account.roles.join()) return account;
      if (!next.includes('administrator')) await keepAnAdministrator(tx, account);
      await tx.delete(userRoles).where(eq(userRoles.userId, id));
      await grantRoles(tx, id, next);
      await tx.insert(userEvents).values({
        userId: id,
        eventType: 'roles_changed',
        actorUserId: actorId,
        payload: { before: account.roles, after: next },
      });
      return { ...account, roles: next };
    });
  }

  /** Aussi pour un mot de passe oublié. */
  async resetPassword(id: string, actorId: string): Promise<ProvisionalPassword> {
    const provisional = await newProvisionalPassword();
    return this.db.transaction(async (tx) =>
      resetPassword(tx, await requireAccount(tx, id), provisional, actorId),
    );
  }

  /** `admin:reset-password` (Q113) : personne n'est connecté, l'auteur est vide au journal. */
  async resetAdministratorPassword(email: string): Promise<ProvisionalPassword> {
    const provisional = await newProvisionalPassword();
    return this.db.transaction(async (tx) => {
      await lockAdministrators(tx);
      const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      const account = user && (await requireAccount(tx, user.id));
      if (!account?.roles.includes('administrator')) {
        throw refused('user.not_administrator', 'Aucun administrateur n’a cette adresse');
      }
      if (!account.active) {
        throw refused(
          'user.inactive',
          'Ce compte est désactivé : un administrateur actif peut le réactiver',
        );
      }
      return resetPassword(tx, account, provisional, null);
    });
  }

  /** `actorId` vide : la commande `admin:create`, refusée dès qu'un administrateur existe. */
  private async insert(
    { email, displayName, roles: wanted }: UserAccountCreate,
    actorId: string | null,
  ): Promise<ProvisionalPassword> {
    const provisional = await newProvisionalPassword();
    const granted = ROLES.filter((r) => wanted.includes(r));
    try {
      return await this.db.transaction(async (tx) => {
        if (actorId === null) {
          await lockAdministrators(tx);
          if ((await administratorIds(tx)).length > 0) {
            throw refused(
              'user.administrator_exists',
              'Un administrateur existe déjà : c’est lui qui crée les autres comptes',
            );
          }
        }
        const [created] = await tx
          .insert(users)
          .values({
            email: email.toLowerCase(),
            displayName,
            invitedAt: new Date(),
            invitedBy: actorId,
          })
          .returning({ id: users.id });
        if (created === undefined) throw new Error('Compte non créé');
        const { id } = created;
        await setProvisionalPassword(tx, id, provisional.hash);
        await grantRoles(tx, id, granted);
        await tx.insert(userEvents).values({
          userId: id,
          eventType: 'user_created',
          actorUserId: actorId,
          payload: { roles: granted },
        });
        return {
          account: await requireAccount(tx, id),
          provisionalPassword: provisional.password,
        };
      });
    } catch (error) {
      if (isEmailTaken(error)) {
        throw refused('user.email_taken', 'Un compte a déjà cette adresse, peut-être désactivé');
      }
      throw error;
    }
  }
}

interface Provisional {
  readonly password: string;
  readonly hash: string;
}

/** À appeler avant la transaction : le hachage est lent, exprès. */
async function newProvisionalPassword(): Promise<Provisional> {
  const password = generateProvisionalPassword();
  return { password, hash: await hashPassword(password) };
}

/** Remplace le mot de passe et ferme les sessions ouvertes avec l'ancien (H250). */
async function setProvisionalPassword(tx: Database, userId: string, hash: string): Promise<void> {
  const change = { password: hash, passwordIsProvisional: true, updatedAt: new Date() };
  await tx
    .insert(authAccounts)
    .values({ userId, accountId: userId, providerId: PASSWORD_PROVIDER, ...change })
    .onConflictDoUpdate({
      target: [authAccounts.providerId, authAccounts.accountId],
      set: change,
    });
  await tx.delete(authSessions).where(eq(authSessions.userId, userId));
}

async function resetPassword(
  tx: Database,
  account: UserAccount,
  { password, hash }: Provisional,
  actorUserId: string | null,
): Promise<ProvisionalPassword> {
  await setProvisionalPassword(tx, account.id, hash);
  await tx
    .insert(userEvents)
    .values({ userId: account.id, eventType: 'password_reset', actorUserId });
  return { account: { ...account, passwordProvisional: true }, provisionalPassword: password };
}

/** Tous les comptes, ou un seul, avec leurs rôles. */
async function readAccounts(db: Database, id?: string): Promise<UserAccount[]> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      active: users.isActive,
      lastLoginAt: users.lastLoginAt,
      passwordProvisional: authAccounts.passwordIsProvisional,
      role: roles.code,
    })
    .from(users)
    .leftJoin(authAccounts, eq(authAccounts.userId, users.id))
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(roles.id, userRoles.roleId))
    .where(id === undefined ? undefined : eq(users.id, id))
    .orderBy(asc(users.displayName), asc(users.id));
  const accounts = new Map<string, UserAccount>();
  for (const { role, lastLoginAt, passwordProvisional, ...row } of rows) {
    const known = accounts.get(row.id)?.roles ?? [];
    accounts.set(row.id, {
      ...row,
      roles: ROLES.filter((r) => r === role || known.includes(r)),
      passwordProvisional: passwordProvisional ?? false,
      ...(lastLoginAt === null ? {} : { lastSignInAt: lastLoginAt.toISOString() }),
    });
  }
  return [...accounts.values()];
}

async function requireAccount(tx: Database, id: string): Promise<UserAccount> {
  const [account] = await readAccounts(tx, id);
  if (account === undefined) {
    throw new ProblemException(
      404,
      'user.not_found',
      'Introuvable',
      'Aucun compte avec cet identifiant',
    );
  }
  return account;
}

async function grantRoles(tx: Database, userId: string, granted: readonly Role[]): Promise<void> {
  if (granted.length === 0) return;
  const rows = await tx
    .select({ id: roles.id })
    .from(roles)
    .where(inArray(roles.code, [...granted]));
  if (rows.length !== granted.length) {
    throw new Error('Rôles par défaut absents de la base : lancez `pnpm run db:access`.');
  }
  await tx.insert(userRoles).values(rows.map((r) => ({ userId, roleId: r.id })));
}

/** Un seul changement d'administrateurs à la fois : deux retraits croisés n'en laisseraient aucun. */
async function lockAdministrators(tx: Database): Promise<void> {
  await tx
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.code, 'administrator'))
    .for('no key update');
}

/** Les comptes qui ont le rôle, désactivés compris. */
async function administratorIds(tx: Database) {
  return tx
    .select({ id: users.id, isActive: users.isActive })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(eq(roles.code, 'administrator'));
}

/** [HYPOTHÈSE H252] Sans administrateur actif, plus personne ne pourrait gérer les comptes. */
async function keepAnAdministrator(tx: Database, account: UserAccount): Promise<void> {
  if (!account.active || !account.roles.includes('administrator')) return;
  const others = (await administratorIds(tx)).filter((a) => a.isActive && a.id !== account.id);
  if (others.length === 0) {
    throw refused(
      'user.last_administrator',
      'C’est le dernier administrateur actif : donnez d’abord ce rôle à un autre compte',
    );
  }
}

function isEmailTaken(error: unknown): boolean {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  return cause instanceof pg.DatabaseError && cause.constraint === 'users_email_unique';
}
