/**
 * P11, réserver pour une sortie perso (phase B, section 11, validée le 07/12) : le réservable,
 * la demande, les demandes à accepter (le filtre « À accepter » de l'onglet Sorties depuis le 08/12)
 * et la décision du responsable du matériel.
 * Règles : RM-17, RM-18, RM-27, marge avant une sortie ; Q65 à Q68.
 */
import { OUTING_STATES, PERSONAL_RESERVATION_STATUSES, RESERVATION_EVENT_TYPES } from '@app/domain';
import { z } from 'zod';
import {
  DateTimeSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
} from './common';
import { EmailPreviewSchema } from './emails';

const SiteRefSchema = z.object({ id: IdSchema, name: z.string().min(1) });

/**
 * GET /personal-reservations/availability : ce qui est réservable pour une sortie perso, sur les
 * sites cochés, qui prêtent, et une période (étape 3). Seules les quantités disponibles : ni prix,
 * ni sortie, ni emprunteur. Décision du 12/12 : plusieurs sites, séparés par des virgules.
 */
export const PersonalAvailabilityQuerySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  siteIds: z
    .string()
    .transform((v) => v.split(','))
    .pipe(z.array(IdSchema).min(1)),
});
export type PersonalAvailabilityQuery = z.infer<typeof PersonalAvailabilityQuerySchema>;

export const PersonalAvailabilityItemSchema = z.object({
  typeId: IdSchema,
  typeName: z.string().min(1),
  /**
   * Décision du 12/12 : la somme, sur les sites cochés, des unités prêtables sur toute la période,
   * moins ce que les réservations et les demandes en attente occupent (RM-27, Q72). Un type
   * prêtable en sortie perso est proposé même à 0, pour que l'adhérent tente sa demande (Q71).
   */
  available: z.number().int().nonnegative(),
});
export type PersonalAvailabilityItem = z.infer<typeof PersonalAvailabilityItemSchema>;

export const PersonalAvailabilitySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  sites: z.array(SiteRefSchema).min(1),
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
  /** Décision du 12/12 : les sites cochés, parmi ceux qui prêtent (06/12). */
  siteIds: z
    .array(IdSchema)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, 'Un site ne figure qu’une fois'),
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

/** Une part de la répartition par site (décision du 12/12). */
const AllocationLineSchema = z.object({
  typeId: IdSchema,
  typeName: z.string(),
  site: SiteRefSchema,
  quantity: z.number().int().positive(),
});

/** Une réservation perso et son état, telle que la voit son adhérent ou le responsable. */
export const PersonalReservationSchema = z.object({
  id: IdSchema,
  status: z.enum(PERSONAL_RESERVATION_STATUSES),
  /**
   * Décision du 12/12 : l'état de la sortie perso (`outingState`) ; une réservation acceptée ou
   * retirée prend celui de ses emprunts : à remettre, en cours, à récupérer, terminée.
   */
  state: z.enum(OUTING_STATES),
  /**
   * Le titre de la sortie : le lieu de la sortie (H176) ; pour une sortie créée par un prêt sans
   * réservation, « Sortie perso de P. Nom » (décision du 12/12).
   */
  title: z.string().min(1),
  /**
   * Décision du 12/12 : la sortie perso que crée un prêt sans réservation (P5) ; ni demande ni
   * acceptation, le matériel est prêté.
   */
  createdByLoan: z.literal(true).optional(),
  /** « Nina Girard » : l'adhérent lui-même, ou qui a `borrower.read`. */
  borrower: z.object({ id: IdSchema, displayName: z.string().min(1) }),
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  /** Le lieu de la sortie ; facultatif pour une sortie créée par un prêt (décision du 12/12). */
  outingPlace: z.string().min(1).optional(),
  /** Décision du 12/12 : les sites cochés par l'adhérent, dans l'ordre du club. */
  requestedSites: z.array(SiteRefSchema).min(1),
  /** Acceptée : le lieu d'emprunt (le lieu de remise) choisi par le responsable du matériel (Q68). */
  pickupSite: SiteRefSchema.optional(),
  /**
   * Acceptée ou retirée : la répartition par site et par type (décision du 12/12) ; c'est elle qui
   * compte dans le stock de chaque site.
   */
  allocation: z.array(AllocationLineSchema).optional(),
  /**
   * Acceptée : ce qui est réparti sur un autre site que le lieu de remise, à déplacer avant la
   * remise (« 2 cordes d'Aplemont vers Louis Blanc »).
   */
  moves: z
    .array(
      z.object({
        typeId: IdSchema,
        typeName: z.string(),
        quantity: z.number().int().positive(),
        from: SiteRefSchema,
        to: SiteRefSchema,
      }),
    )
    .optional(),
  /**
   * Q71, Q72 : une demande que le stock ne couvre pas, ou plus (une sortie officielle a pu lui en
   * prendre) : « Stock insuffisant », type par type. Seulement pour qui a `reservation.approve`.
   */
  stockShortage: z
    .array(
      z.object({
        typeId: IdSchema,
        typeName: z.string(),
        missing: z.number().int().positive(),
      }),
    )
    .optional(),
  /**
   * Le matériel : demandé, tant que la demande attend ; accepté, une fois acceptée (Q81, décision
   * du 16/12 : le responsable du matériel a pu réduire les quantités).
   */
  lines: z
    .array(
      z.object({ typeId: IdSchema, typeName: z.string(), quantity: z.number().int().positive() }),
    )
    .min(1),
  /**
   * Q81 [VALIDÉ le 16/12] : ce que le responsable du matériel n'a pas accepté, type par type (la
   * demande moins l'acceptation, `declinedLines`). Absent quand tout est accepté.
   */
  declinedLines: z
    .array(
      z.object({ typeId: IdSchema, typeName: z.string(), quantity: z.number().int().positive() }),
    )
    .min(1)
    .optional(),
  requestedAt: DateTimeSchema,
  requestedBy: PersonRefSchema,
  /** Demandée : le dernier jour où le responsable peut répondre (Q67, H164). */
  expiresOn: IsoDateSchema.optional(),
  decidedAt: DateTimeSchema.optional(),
  decidedBy: PersonRefSchema.optional(),
  /** Refusée : le motif (Q68). */
  refusalReason: z.string().optional(),
  /** Annulée (Q73) : qui, quand, et le motif (obligatoire pour le responsable du matériel). */
  cancelledAt: DateTimeSchema.optional(),
  cancelledBy: PersonRefSchema.optional(),
  cancellationReason: z.string().optional(),
  /**
   * Q73 : l'utilisateur peut annuler cette réservation ; `reasonRequired` pour le responsable du
   * matériel, qui annule une réservation acceptée avec un motif. Absent sinon.
   */
  cancellation: z.object({ reasonRequired: z.boolean() }).optional(),
  /** Le dernier email envoyé à l'adhérent pour cette réservation, en aperçu ; null sans adresse. */
  email: EmailPreviewSchema.nullable(),
  history: z.array(ReservationEventSchema),
  /**
   * Q94 ([PROPOSITION de Guillaume, 15/12]) : les équipements de la sortie pas encore rendus, dans
   * l'ordre de leurs codes, pour « Enregistrer le retour » depuis sa fiche. Seulement pour qui a
   * `loan.write`, quand la sortie est « En cours » ou « À récupérer » ; absent sinon.
   */
  toReturn: z.array(InternalCodeSchema).min(1).optional(),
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
  /**
   * Par site qui prête, la quantité disponible pour cette demande de chaque type demandé sur la
   * période : après les réservations fermes et les demandes arrivées avant elle (Q72).
   */
  availability: z.array(
    z.object({
      siteId: IdSchema,
      siteName: z.string().min(1),
      lines: z.array(z.object({ typeId: IdSchema, available: z.number().int().nonnegative() })),
    }),
  ),
  /**
   * Décision du 12/12 : pour chaque lieu de remise possible, la répartition préremplie, le lieu
   * de remise d'abord, le reste sur les autres sites cochés (`proposedAllocation`).
   */
  proposedAllocations: z.array(
    z.object({
      pickupSiteId: IdSchema,
      parts: z.array(
        z.object({ typeId: IdSchema, siteId: IdSchema, quantity: z.number().int().positive() }),
      ),
    }),
  ),
});
export type ReservationRequest = z.infer<typeof ReservationRequestSchema>;

/** GET /personal-reservations : les demandes à accepter, la plus proche d'abord (écran de décision). */
export const ReservationRequestsSchema = z.object({ items: z.array(ReservationRequestSchema) });
export type ReservationRequests = z.infer<typeof ReservationRequestsSchema>;

/**
 * POST /personal-reservations/{id}/decision (`reservation.approve`) : accepter en choisissant le
 * lieu d'emprunt, parmi les sites qui prêtent, ou refuser avec un motif (étape 5, Q68). Décision
 * du 12/12 : la répartition par site et par type, telle que le responsable l'a laissée ou
 * modifiée ; absente, c'est la répartition préremplie pour ce lieu de remise.
 * Q81 (décision du 16/12) : les quantités acceptées, type par type, que la répartition suit ;
 * absentes, tout est accepté. Chaque type demandé une fois, jamais au-dessus de la demande, pas
 * tout à 0 (422, `reservation.accepted_lines`, `reservation.nothing_accepted`).
 * Q105, réponse du club du 18/12 : à l'acceptation partielle, un motif facultatif, que l'email à
 * l'adhérent reprend après ce qui n'est pas accepté ([HYPOTHÈSE H232] : ignoré quand tout est
 * accepté, ou vide).
 */
export const ReservationDecisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    pickupSiteId: IdSchema,
    lines: z
      .array(z.object({ typeId: IdSchema, quantity: z.number().int().nonnegative() }))
      .min(1)
      .optional(),
    reason: z.string().trim().optional(),
    allocation: z
      .array(
        z.object({ typeId: IdSchema, siteId: IdSchema, quantity: z.number().int().nonnegative() }),
      )
      .optional(),
  }),
  z.object({ decision: z.literal('refuse'), reason: z.string().trim().min(1) }),
]);
export type ReservationDecision = z.infer<typeof ReservationDecisionSchema>;

export const ReservationDecidedSchema = z.object({
  reservation: PersonalReservationSchema,
  /** L'email à l'adhérent, en aperçu ; null sans adresse connue. */
  email: EmailPreviewSchema.nullable(),
});
export type ReservationDecided = z.infer<typeof ReservationDecidedSchema>;

/**
 * POST /personal-reservations/{id}/cancellation (Q73, réponse du club du 12/12) : l'adhérent
 * annule sa demande ou sa réservation acceptée, jusqu'au retrait ; le responsable du matériel
 * (`reservation.approve`) annule une réservation acceptée, avec un motif.
 */
export const ReservationCancellationSchema = z.object({
  reason: z.string().trim().optional(),
});
export type ReservationCancellation = z.infer<typeof ReservationCancellationSchema>;

/**
 * → 200 : la réservation annulée, et l'email qui part, en aperçu : à l'adhérent, si le
 * responsable l'a annulée (Q73) ; au responsable du matériel qui l'avait acceptée, si l'adhérent
 * annule une réservation acceptée (Q82, décision du 16/12). `emailTo` dit lequel.
 */
export const ReservationCancelledSchema = z.object({
  reservation: PersonalReservationSchema,
  email: EmailPreviewSchema.nullable(),
  emailTo: z.enum(['member', 'manager']).optional(),
});
export type ReservationCancelled = z.infer<typeof ReservationCancelledSchema>;
