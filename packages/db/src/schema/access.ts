/**
 * Phase C, domaine F : accès et notifications (10 tables), plus `basket_items` (Q91).
 * Les tables de sessions de Better Auth (D-27) viendront avec la branche des comptes.
 */
import type { Permission } from '@app/domain';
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
import { RESTRICT, citext, id, instant } from './columns';
import { equipment } from './equipment';

export const users = pgTable('users', {
  id: id(),
  email: citext('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: instant('last_login_at'),
  invitedAt: instant('invited_at'),
  invitedBy: uuid('invited_by').references((): AnyPgColumn => users.id, RESTRICT),
  activatedAt: instant('activated_at'),
});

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
