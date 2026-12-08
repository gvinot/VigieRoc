/**
 * Comptes adhérents (phase B, section 11, validée le 07/12) : l'inscription sur invitation, la
 * liste des diplômes du club, la licence et la cotisation emprunt saisies par le trésorier, et
 * le compte de l'adhérent (« Mon compte »).
 */
import { CONTRIBUTION_REFUSALS, LOAN_KINDS } from '@app/domain';
import { z } from 'zod';
import {
  DateTimeSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
} from './common';
import { EmailPreviewSchema } from './emails';
import { PersonalReservationSchema } from './personalReservations';

/**
 * La situation d'un emprunteur pour l'exercice en cours : licence, cotisation emprunt (la
 * participation de RM-18) et majorité confirmée (Q65). Elle ne donne aucun droit (section 7) :
 * elle décide seulement si une réservation perso passe (P11).
 */
export const MembershipSchema = z.object({
  /** L'exercice, désigné par son année de début : 2026 pour 2026-2027. */
  fiscalYear: z.number().int(),
  licencePaidOn: IsoDateSchema.optional(),
  contributionPaidOn: IsoDateSchema.optional(),
  adultConfirmed: z.boolean(),
});
export type Membership = z.infer<typeof MembershipSchema>;

/** Un diplôme de la liste du club (phase C, `qualification_types`). */
export const QualificationTypeSchema = z.object({ id: IdSchema, name: z.string().min(1) });
export const QualificationTypeListSchema = z.array(QualificationTypeSchema);
export type QualificationType = z.infer<typeof QualificationTypeSchema>;

// --- Licence et cotisation, saisies par le trésorier ---------------------------------------------

/** Le compte d'un emprunteur : aucun, invité (l'invitation attend), ou créé. */
export const MEMBER_ACCOUNT_STATES = ['none', 'invited', 'active'] as const;

/** Un emprunteur et sa situation pour l'exercice (écran Adhérents). */
export const MemberSchema = z.object({
  borrowerId: IdSchema,
  firstName: z.string(),
  lastName: z.string(),
  kind: z.enum(['member', 'instructor']),
  email: z.email().optional(),
  account: z.enum(MEMBER_ACCOUNT_STATES),
  membership: MembershipSchema,
  /**
   * Décision du 08/12 [VALIDÉ le 08/12, H171] : pourquoi la cotisation emprunt ne peut pas être
   * notée (majorité non confirmée) ; absent si elle peut l'être. Calculé par l'API
   * (`contributionRefusal`) ; la licence se note toujours.
   */
  contributionRefusal: z.enum(CONTRIBUTION_REFUSALS).optional(),
});
export type Member = z.infer<typeof MemberSchema>;

/** GET /members : les emprunteurs, triés par nom, et l'exercice en cours. */
export const MembersSchema = z.object({
  fiscalYear: z.number().int(),
  items: z.array(MemberSchema),
});
export type Members = z.infer<typeof MembersSchema>;

/**
 * POST /borrowers/{id}/membership-payments : noter la licence ou la cotisation emprunt payée pour
 * l'exercice en cours, avec la date de paiement (`membership.write`). [HYPOTHÈSE H160] Une par
 * exercice, comme la participation (H10) ; la date n'est pas dans le futur (H9).
 */
export const MembershipPaymentCreateSchema = z.object({
  kind: z.enum(['licence', 'contribution']),
  paidOn: IsoDateSchema,
});
export type MembershipPaymentCreate = z.infer<typeof MembershipPaymentCreateSchema>;

export const MembershipPaymentRecordedSchema = z.object({
  member: MemberSchema,
  recordedBy: PersonRefSchema,
});
export type MembershipPaymentRecorded = z.infer<typeof MembershipPaymentRecordedSchema>;

// --- Inscription sur invitation ----------------------------------------------------------------

/**
 * POST /invitations : un administrateur invite un adhérent par son email (section 11, « phase de
 * test »), depuis la liste des adhérents ou la fiche d'un emprunteur, qui sera relié au compte.
 */
export const InvitationCreateSchema = z.object({
  email: z.email(),
  borrowerId: IdSchema.optional(),
});
export type InvitationCreate = z.infer<typeof InvitationCreateSchema>;

export const InvitationSchema = z.object({
  /** Le jeton du lien : il ouvre l'inscription, sans compte. */
  token: IdSchema,
  email: z.email(),
  /** La fiche d'emprunteur reliée au compte, si l'invitation part de cette fiche. */
  borrower: z.object({ id: IdSchema, firstName: z.string(), lastName: z.string() }).optional(),
  invitedBy: PersonRefSchema,
  invitedAt: DateTimeSchema,
  status: z.enum(['pending', 'accepted']),
});
export type Invitation = z.infer<typeof InvitationSchema>;

/** POST /invitations → 201 : l'invitation, et l'email du lien, en aperçu. */
export const InvitationCreatedSchema = z.object({
  invitation: InvitationSchema,
  /** L'adresse de l'inscription, dans l'application. */
  link: z.string().min(1),
  email: EmailPreviewSchema,
});
export type InvitationCreated = z.infer<typeof InvitationCreatedSchema>;

/**
 * POST /invitations/{token}/acceptance : l'adhérent s'inscrit. Section 11 [VALIDÉ le 07/12] : nom,
 * prénom, « Je suis majeur » au lieu de la date de naissance, diplômes facultatifs dans la liste
 * du club, et son mot de passe. [HYPOTHÈSE H159] Dans le prototype, le mot de passe est demandé
 * mais ni vérifié ni gardé : la connexion reste simulée (section 9).
 */
export const InvitationAcceptanceSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  adultConfirmed: z.boolean(),
  qualificationIds: z.array(IdSchema),
  password: z.string().min(8),
});
export type InvitationAcceptance = z.infer<typeof InvitationAcceptanceSchema>;

export const InvitationAcceptedSchema = z.object({
  /** Le compte créé, avec le seul rôle Adhérent ; la démonstration s'y connecte. */
  userId: IdSchema,
  displayName: z.string().min(1),
  borrowerId: IdSchema,
});
export type InvitationAccepted = z.infer<typeof InvitationAcceptedSchema>;

// --- Mon compte --------------------------------------------------------------------------------

/**
 * Un emprunt de l'historique d'un emprunteur (décision du 08/12, [VALIDÉ le 08/12], H172) : la
 * date d'emprunt, la date de retour, le matériel, et s'il partait en sortie officielle ou perso.
 * Ni prix, ni personne d'autre.
 */
export const BorrowerLoanSchema = z.object({
  loanId: IdSchema,
  kind: z.enum(LOAN_KINDS),
  /** En cours tant qu'un équipement n'est pas rendu. */
  status: z.enum(['open', 'closed']),
  loanedOn: IsoDateSchema,
  /** Le retour prévu, s'il est fixé. */
  dueOn: IsoDateSchema.optional(),
  /** Rendu : le jour où le dernier équipement est revenu. */
  returnedOn: IsoDateSchema.optional(),
  items: z
    .array(
      z.object({
        code: InternalCodeSchema,
        typeName: z.string(),
        returnedOn: IsoDateSchema.optional(),
      }),
    )
    .min(1),
});
export type BorrowerLoan = z.infer<typeof BorrowerLoanSchema>;

/**
 * GET /borrowers/{id}/loans (`borrower.read`) : l'historique d'emprunt d'un emprunteur, le plus
 * récent d'abord, pour sa fiche (Plus › Adhérents).
 */
export const BorrowerLoansSchema = z.object({ items: z.array(BorrowerLoanSchema) });
export type BorrowerLoans = z.infer<typeof BorrowerLoansSchema>;

/**
 * GET /me/account : « Mon compte » (section 11). Ses réservations et leur état, ses emprunts en
 * cours et passés, sa situation pour l'exercice. Rien d'un autre adhérent.
 */
export const MyAccountSchema = z.object({
  displayName: z.string(),
  email: z.email(),
  /**
   * La fiche d'emprunteur reliée au compte. Décision du 08/12 : l'inscription la crée ; un compte
   * qui n'en a pas n'est pas un compte d'adhérent (H173).
   */
  borrower: z
    .object({
      id: IdSchema,
      firstName: z.string(),
      lastName: z.string(),
      qualifications: z.array(z.string()),
      membership: MembershipSchema,
    })
    .optional(),
  reservations: z.array(PersonalReservationSchema),
  /** Ses emprunts en cours et passés, le plus récent d'abord (décision du 08/12, H172). */
  loans: z.array(BorrowerLoanSchema),
});
export type MyAccount = z.infer<typeof MyAccountSchema>;
