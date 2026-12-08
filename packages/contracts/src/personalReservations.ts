/**
 * P11, réserver pour une sortie perso (phase B, section 11, validée le 07/12) : le réservable,
 * la demande, les demandes à accepter (le filtre « À accepter » de l'onglet Sorties depuis le 08/12)
 * et la décision du responsable du matériel.
 * Règles : RM-17, RM-18, RM-27, marge avant une sortie ; Q65 à Q68.
 */
import { PERSONAL_RESERVATION_STATUSES, RESERVATION_EVENT_TYPES } from '@app/domain';
import { z } from 'zod';
import { DateTimeSchema, IdSchema, IsoDateSchema, PersonRefSchema } from './common';
import { EmailPreviewSchema } from './emails';

/**
 * GET /personal-reservations/availability : ce qui est réservable pour une sortie perso, sur un
 * site qui prête et une période (étape 3). Seules les quantités disponibles : ni prix, ni sortie,
 * ni emprunteur.
 */
export const PersonalAvailabilityQuerySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  siteId: IdSchema,
});
export type PersonalAvailabilityQuery = z.infer<typeof PersonalAvailabilityQuerySchema>;

export const PersonalAvailabilityItemSchema = z.object({
  typeId: IdSchema,
  typeName: z.string().min(1),
  /** Les unités prêtables sur toute la période, moins ce que les réservations occupent (RM-27). */
  available: z.number().int().nonnegative(),
});
export type PersonalAvailabilityItem = z.infer<typeof PersonalAvailabilityItemSchema>;

export const PersonalAvailabilitySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  siteId: IdSchema,
  siteName: z.string().min(1),
  items: z.array(PersonalAvailabilityItemSchema),
});
export type PersonalAvailability = z.infer<typeof PersonalAvailabilitySchema>;

/**
 * POST /personal-reservations : la demande (étapes 1 à 4). Le nom vient du compte (étape 1) ;
 * `borrowerId` sert seulement à qui a `reservation.write`, qui réserve pour un emprunteur.
 */
export const PersonalReservationCreateSchema = z.object({
  borrowerId: IdSchema.optional(),
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  /** Le site de retrait, parmi ceux qui prêtent (06/12). */
  siteId: IdSchema,
  /** Le lieu de la sortie. */
  outingPlace: z.string().trim().min(1),
  lines: z
    .array(z.object({ typeId: IdSchema, quantity: z.number().int().positive() }))
    .min(1)
    .refine(
      (lines) => new Set(lines.map((l) => l.typeId)).size === lines.length,
      'Un type ne figure qu’une fois dans une réservation',
    ),
});
export type PersonalReservationCreate = z.infer<typeof PersonalReservationCreateSchema>;

/** Un événement du journal d'une réservation ([HYPOTHÈSE H165]). */
export const ReservationEventSchema = z.object({
  eventType: z.enum(RESERVATION_EVENT_TYPES),
  occurredAt: DateTimeSchema,
  /** Absent pour le système : l'expiration (Q67). */
  actor: PersonRefSchema.optional(),
  reason: z.string().optional(),
});
export type ReservationEvent = z.infer<typeof ReservationEventSchema>;

const SiteRefSchema = z.object({ id: IdSchema, name: z.string().min(1) });

/** Une réservation perso et son état, telle que la voit son adhérent ou le responsable. */
export const PersonalReservationSchema = z.object({
  id: IdSchema,
  status: z.enum(PERSONAL_RESERVATION_STATUSES),
  /** « Nina Girard » : l'adhérent lui-même, ou qui a `borrower.read`. */
  borrower: z.object({ id: IdSchema, displayName: z.string().min(1) }),
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  outingPlace: z.string().min(1),
  /** Le site de retrait demandé. */
  requestedSite: SiteRefSchema,
  /** Acceptée : le lieu d'emprunt choisi par le responsable du matériel (Q68). */
  pickupSite: SiteRefSchema.optional(),
  lines: z
    .array(
      z.object({ typeId: IdSchema, typeName: z.string(), quantity: z.number().int().positive() }),
    )
    .min(1),
  requestedAt: DateTimeSchema,
  requestedBy: PersonRefSchema,
  /** Demandée : le dernier jour où le responsable peut répondre (Q67, H164). */
  expiresOn: IsoDateSchema.optional(),
  decidedAt: DateTimeSchema.optional(),
  decidedBy: PersonRefSchema.optional(),
  /** Refusée : le motif (Q68). */
  refusalReason: z.string().optional(),
  /** Le dernier email envoyé à l'adhérent pour cette réservation, en aperçu ; null sans adresse. */
  email: EmailPreviewSchema.nullable(),
  history: z.array(ReservationEventSchema),
});
export type PersonalReservation = z.infer<typeof PersonalReservationSchema>;

/**
 * Ce que l'écran affiche après l'envoi (étape 4) : « En attente d'acceptation », le rappel de la
 * cotisation, ou, pour qui a `reservation.write`, une réservation acceptée d'office.
 */
export const PERSONAL_RESERVATION_NOTICES = [
  'awaiting_approval',
  'contribution_reminder',
  'approved',
] as const;

export const PersonalReservationCreatedSchema = z.object({
  reservation: PersonalReservationSchema,
  notices: z.array(z.enum(PERSONAL_RESERVATION_NOTICES)).min(1),
});
export type PersonalReservationCreated = z.infer<typeof PersonalReservationCreatedSchema>;

/** Une demande dans la file, avec ce qu'il faut pour décider (étape 5). */
export const ReservationRequestSchema = PersonalReservationSchema.extend({
  /** La situation de l'adhérent pour l'exercice : il a sa licence, sinon la demande n'existerait pas. */
  contributionPaid: z.boolean(),
  /** Par site qui prête, la quantité disponible de chaque type demandé sur la période. */
  availability: z.array(
    z.object({
      siteId: IdSchema,
      siteName: z.string().min(1),
      lines: z.array(z.object({ typeId: IdSchema, available: z.number().int().nonnegative() })),
    }),
  ),
});
export type ReservationRequest = z.infer<typeof ReservationRequestSchema>;

/** GET /personal-reservations : les demandes à accepter, la plus proche d'abord (écran de décision). */
export const ReservationRequestsSchema = z.object({ items: z.array(ReservationRequestSchema) });
export type ReservationRequests = z.infer<typeof ReservationRequestsSchema>;

/**
 * POST /personal-reservations/{id}/decision (`reservation.approve`) : accepter en choisissant le
 * lieu d'emprunt, parmi les sites qui prêtent, ou refuser avec un motif (étape 5, Q68).
 */
export const ReservationDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve'), pickupSiteId: IdSchema }),
  z.object({ decision: z.literal('refuse'), reason: z.string().trim().min(1) }),
]);
export type ReservationDecision = z.infer<typeof ReservationDecisionSchema>;

export const ReservationDecidedSchema = z.object({
  reservation: PersonalReservationSchema,
  /** L'email à l'adhérent, en aperçu ; null sans adresse connue. */
  email: EmailPreviewSchema.nullable(),
});
export type ReservationDecided = z.infer<typeof ReservationDecidedSchema>;
