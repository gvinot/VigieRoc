/**
 * Connexion et comptes (phase D, D-27 ; phase B section 7 ; décision du 24/12 pour le pilote) :
 * l'administrateur crée un compte avec un mot de passe provisoire, que la personne change à sa
 * première connexion. Aucun email n'est envoyé.
 */
import { ROLES } from '@app/domain';
import { z } from 'zod';
import { DateTimeSchema, IdSchema } from './common';

/** [HYPOTHÈSE H249] Aucune source ne fixe ces longueurs. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const EnteredPasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);

/** POST /auth/sign-in : ouvrir une session, gardée par le serveur ; la réponse pose le cookie. */
export const SignInSchema = z.object({ email: z.email(), password: EnteredPasswordSchema });
export type SignIn = z.infer<typeof SignInSchema>;

export const SignedInSchema = z.object({
  /**
   * Le mot de passe est provisoire : tant qu'il n'est pas changé, l'API refuse tout le reste
   * (403, `auth.password_change_required`), `GET /me` compris.
   */
  passwordChangeRequired: z.boolean(),
});
export type SignedIn = z.infer<typeof SignedInSchema>;

/** POST /me/password : changer son mot de passe ; ses autres sessions sont fermées. */
export const PasswordChangeSchema = z
  .object({
    currentPassword: EnteredPasswordSchema,
    newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    error: 'Le nouveau mot de passe doit être différent de l’actuel',
  });
export type PasswordChange = z.infer<typeof PasswordChangeSchema>;

/** Un compte, vu par l'administrateur (`users.manage`). */
export const UserAccountSchema = z.object({
  id: IdSchema,
  email: z.email(),
  displayName: z.string().min(1),
  roles: z.array(z.enum(ROLES)),
  /** Faux : le compte est désactivé, la connexion est refusée. */
  active: z.boolean(),
  /** La personne n'a pas encore remplacé le mot de passe donné par l'administrateur. */
  passwordProvisional: z.boolean(),
  lastSignInAt: DateTimeSchema.optional(),
});
export type UserAccount = z.infer<typeof UserAccountSchema>;

/** GET /users : tous les comptes, désactivés compris, triés par nom. */
export const UserAccountListSchema = z.array(UserAccountSchema);

/** PUT /users/{id}/roles : les rôles du compte, qui remplacent les précédents (cumulables, D-11). */
export const UserRolesSchema = z.object({ roles: z.array(z.enum(ROLES)) });
export type UserRoles = z.infer<typeof UserRolesSchema>;

/** POST /users : créer un compte. L'API choisit le mot de passe provisoire (H248). */
export const UserAccountCreateSchema = UserRolesSchema.extend({
  email: z.email(),
  displayName: z.string().trim().min(1),
});
export type UserAccountCreate = z.infer<typeof UserAccountCreateSchema>;

/**
 * POST /users → 201, POST /users/{id}/password-reset et POST /users/{id}/reactivation → 200 : le mot
 * de passe provisoire, à remettre à la personne. Il n'est donné qu'ici : l'API n'en garde que le
 * hachage.
 */
export const ProvisionalPasswordSchema = z.object({
  account: UserAccountSchema,
  provisionalPassword: z.string().min(PASSWORD_MIN_LENGTH),
});
export type ProvisionalPassword = z.infer<typeof ProvisionalPasswordSchema>;
