/**
 * Phase C, domaine F : accès et notifications (10 tables), plus `basket_items` (Q91), les tables de
 * Better Auth (D-27) et le journal des comptes.
 */
import { USER_EVENT_TYPES, type Permission, type UserEventType } from '@app/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { RESTRICT, citext, id, instant, oneOf } from './columns';
import { equipment } from './equipment';

export const users = pgTable('users', {
  id: id(),
  email: citext('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: instant('last_login_at'),
  invitedAt: instant('invited_at'),
  invitedBy: uuid('invited_by').references((): AnyPgColumn => users.id, RESTRICT),
  /** Le jour où la personne a remplacé son premier mot de passe provisoire (H248). */
  activatedAt: instant('activated_at'),
  // [HYPOTHÈSE H246] Les quatre colonnes que Better Auth veut sur sa table des utilisateurs.
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: instant('created_at').notNull().defaultNow(),
  updatedAt: instant('updated_at').notNull().defaultNow(),
});

/** Better Auth (D-27) : une session ouverte. La supprimer déconnecte l'appareil. */
export const authSessions = pgTable(
  'auth_sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    token: text('token').notNull().unique(),
    expiresAt: instant('expires_at').notNull(),
    /** Toujours vides : ni l'adresse IP ni l'appareil ne sont gardés (H246). */
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [index('auth_sessions_user_idx').on(t.userId)],
);

/**
 * Better Auth : un moyen de connexion d'un utilisateur. Un seul existe, `credential` (email et mot
 * de passe) ; les colonnes de jetons servent aux connexions par un service externe, et restent vides.
 */
export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    /** Le hachage, jamais le mot de passe. */
    password: text('password'),
    /** Décision du 24/12 : posé par un administrateur, à changer avant toute autre action (H246). */
    passwordIsProvisional: boolean('password_is_provisional').notNull().default(false),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: instant('access_token_expires_at'),
    refreshTokenExpiresAt: instant('refresh_token_expires_at'),
    scope: text('scope'),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('auth_accounts_user_idx').on(t.userId),
    unique('auth_accounts_provider_account_key').on(t.providerId, t.accountId),
  ],
);

/** Better Auth : les jetons envoyés par email. Vide tant que l'application n'en envoie pas. */
export const authVerifications = pgTable(
  'auth_verifications',
  {
    id: id(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: instant('expires_at').notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [index('auth_verifications_identifier_idx').on(t.identifier)],
);

/**
 * [HYPOTHÈSE H247] Le journal des comptes, en ajout seul comme `events`, où l'équipement est
 * obligatoire. Ni mot de passe ni email : le compte est désigné par sa clé.
 */
export const userEvents = pgTable(
  'user_events',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    eventType: text('event_type').$type<UserEventType>().notNull(),
    occurredAt: instant('occurred_at').notNull().defaultNow(),
    /** Vide pour les commandes `admin:create` et `admin:reset-password`. */
    actorUserId: uuid('actor_user_id').references(() => users.id, RESTRICT),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    check('user_events_type_check', oneOf(t.eventType, USER_EVENT_TYPES)),
    index('user_events_user_date_idx').on(t.userId, t.occurredAt.desc().nullsFirst()),
  ],
);

/** D-11 : pas de CHECK sur le code, un administrateur pourra créer d'autres rôles. */
export const roles = pgTable('roles', {
  id: id(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  isSystem: boolean('is_system').notNull().default(false),
});

export const permissions = pgTable('permissions', {
  code: text('code').$type<Permission>().primaryKey(),
  description: text('description').notNull(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, RESTRICT),
    permissionCode: text('permission_code')
      .$type<Permission>()
      .notNull()
      .references(() => permissions.code, RESTRICT),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionCode] })],
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, RESTRICT),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] })],
);

/** Habilitation EPI. Son justificatif est un document rattaché à elle (H237). */
export const ppeQualifications = pgTable(
  'ppe_qualifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    grantedOn: date('granted_on').notNull(),
    /** Dernier jour de validité, inclus ; vide si sans limite. */
    validUntil: date('valid_until'),
    /** [HYPOTHÈSE H238] Vide pour une habilitation reprise sans son auteur. */
    grantedBy: uuid('granted_by').references(() => users.id, RESTRICT),
    /** L'habilitation cesse dès ce jour. */
    revokedOn: date('revoked_on'),
  },
  (t) => [
    index('ppe_qualifications_user_idx').on(t.userId),
    check('ppe_qualifications_validity_check', sql`${t.validUntil} >= ${t.grantedOn}`),
  ],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    /** [QUESTION Q109] Les codes seront fixés avec les notifications : pas encore de CHECK. */
    notificationType: text('notification_type').notNull(),
    inApp: boolean('in_app').notNull(),
    byEmail: boolean('by_email').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.notificationType] })],
);

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    notificationType: text('notification_type').notNull(),
    content: jsonb('content').$type<Record<string, unknown>>().notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
    readAt: instant('read_at'),
  },
  (t) => [
    index('notifications_unread_idx')
      .on(t.userId, t.createdAt.desc().nullsFirst())
      .where(sql`${t.readAt} is null`),
  ],
);

/** File d'envoi, écrite dans la transaction métier (phase D). */
export const emailOutbox = pgTable(
  'email_outbox',
  {
    id: id(),
    recipient: text('recipient').notNull(),
    template: text('template').notNull(),
    content: jsonb('content').$type<Record<string, unknown>>().notNull(),
    /** [QUESTION Q109] Les statuts seront fixés avec la file d'envoi : pas encore de CHECK. */
    status: text('status').notNull(),
    attempts: integer('attempts').notNull().default(0),
    createdAt: instant('created_at').notNull().defaultNow(),
    sentAt: instant('sent_at'),
  },
  (t) => [
    index('email_outbox_unsent_idx')
      .on(t.createdAt)
      .where(sql`${t.sentAt} is null`),
  ],
);

export const savedViews = pgTable(
  'saved_views',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, RESTRICT),
    name: text('name').notNull(),
    filters: jsonb('filters').$type<Record<string, unknown>>().notNull(),
    isShared: boolean('is_shared').notNull().default(false),
  },
  (t) => [unique('saved_views_user_name_key').on(t.userId, t.name)],
);

/** Q91 : le sac de chaque utilisateur, seule table supprimée en cascade avec lui (phase C). */
export const basketItems = pgTable(
  'basket_items',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, RESTRICT),
    addedAt: instant('added_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.equipmentId] })],
);
