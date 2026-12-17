/**
 * Sorties officielles : préparer (P3, OPS-05, OPS-06) et remettre le matériel (P4, OPS-05, OPS-01
 * en rafale, OPS-03). Règles : RM-03, RM-16, RM-17, RM-19, RM-27 ; Q41 ; phase B, section 8.
 *
 * Chaque écriture porte une clé d'idempotence (en-tête IDEMPOTENCY_KEY_HEADER). Le verdict de
 * chaque équipement scanné est celui d'evaluateVerdict pour une sortie officielle, sans autre
 * calcul ; l'API compte ce qui est disponible, réservé, remis et ce qui manque.
 */
import { OUTING_STATES } from '@app/domain';
import { z } from 'zod';
import {
  DateTimeSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
} from './common';
import { EmailPreviewSchema } from './emails';
import { LoanCreatedSchema } from './loans';
import { PersonalReservationSchema } from './personalReservations';
import { EndOfLifeSchema, VerdictSchema } from './verdict';

const Quantity = z.number().int().positive();
const Count = z.number().int().nonnegative();

// --- La sortie (P3, étape 1) ------------------------------------------------------------------

/**
 * La validation par le président, notée par un encadrant, un responsable du matériel ou un
 * administrateur : qui l'a donnée, quand (RM-19, « Noter la validation »).
 */
export const OutingApprovalSchema = z.object({
  approvedByName: z.string().trim().min(1),
  approvedOn: IsoDateSchema,
});
export type OutingApproval = z.infer<typeof OutingApprovalSchema>;

/**
 * La validation d'une sortie, telle que l'API la donne (validé le 07/12, [HYPOTHÈSE H145]) :
 * - `president` : le président l'a validée lui-même dans l'application (`outing.approve`), le
 *   jour de son enregistrement ; `approvedBy` est son compte ;
 * - `noted` : quelqu'un a noté la validation donnée par le président (`outing.write`), avec son
 *   nom et sa date ; `notedBy` est la personne qui l'a notée, `notedAt` le moment de la saisie.
 */
export const OutingApprovalRecordSchema = OutingApprovalSchema.extend({
  kind: z.enum(['president', 'noted']),
  approvedBy: PersonRefSchema.optional(),
  notedBy: PersonRefSchema.optional(),
  notedAt: DateTimeSchema.optional(),
});
export type OutingApprovalRecord = z.infer<typeof OutingApprovalRecordSchema>;

/** POST /outings : la sortie, validée ou non. La fin ne précède pas le début (phase C). */
export const OutingCreateSchema = z.object({
  title: z.string().trim().min(1),
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  place: z.string().trim().min(1),
  /** Le responsable de sortie, un emprunteur connu. */
  leaderBorrowerId: IdSchema,
  approval: OutingApprovalSchema.optional(),
});
export type OutingCreate = z.infer<typeof OutingCreateSchema>;

/** Une ligne réservée : un type, un site, une quantité, et ce qui manquait à la réservation. */
export const OutingReservationLineSchema = z.object({
  typeId: IdSchema,
  typeName: z.string(),
  siteId: IdSchema,
  siteName: z.string(),
  quantity: Quantity,
  /** P3, étape 3 : les unités qui manquaient le jour de la réservation. */
  missing: Count,
  /**
   * La période de la réservation, qui peut déborder celle de la sortie (préparation la veille).
   * Demande du club du 05/12 : la liste des sorties la montre.
   */
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
});
export type OutingReservationLine = z.infer<typeof OutingReservationLineSchema>;

/** Ce qui manque à la remise, par type (Q41). */
export const OutingShortageSchema = z.object({
  typeId: IdSchema,
  typeName: z.string(),
  quantity: Quantity,
});
export type OutingShortage = z.infer<typeof OutingShortageSchema>;

/**
 * Une remise validée : un emprunt rattaché à la sortie (RM-19). Tant qu'il manque du matériel,
 * une remise complémentaire peut suivre ([PROPOSITION] H52).
 */
export const OutingHandoverSchema = z.object({
  loanId: IdSchema,
  loanedOn: IsoDateSchema,
  recordedAt: DateTimeSchema,
  handedOverBy: PersonRefSchema,
  /** RM-19 : la personne qui retire, le responsable de sortie s'il n'en est pas indiqué d'autre. */
  pickedUpByName: z.string().min(1),
  dueOn: IsoDateSchema,
  count: Quantity,
});
export type OutingHandover = z.infer<typeof OutingHandoverSchema>;

/** Où en est la remise d'un type : réservé contre remis. */
export const HandoverProgressSchema = z.object({
  typeId: IdSchema,
  typeName: z.string(),
  reserved: Count,
  handedOver: Count,
  missing: Count,
});
export type HandoverProgress = z.infer<typeof HandoverProgressSchema>;

export const OutingSchema = z.object({
  id: IdSchema,
  title: z.string(),
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  place: z.string(),
  leader: z.object({
    id: IdSchema,
    /** « P. Lemoine », comme une trace. */
    displayName: z.string().min(1),
    /** Le récapitulatif ne part que si l'email est connu (phase B, section 8). */
    hasEmail: z.boolean(),
  }),
  approval: OutingApprovalRecordSchema.optional(),
  /** planned : pas encore validée ; approved : validée ; done : passée. */
  status: z.enum(['planned', 'approved', 'done']),
  /**
   * Décision du 12/12 : l'état de la sortie, lu dans sa validation et ses emprunts (`outingState`) :
   * en attente de validation, à remettre, en cours, à récupérer, terminée.
   */
  state: z.enum(OUTING_STATES),
  createdBy: PersonRefSchema.optional(),
  createdAt: DateTimeSchema.optional(),
  /** La réservation, une ligne par type et par site (RM-27). */
  reservations: z.array(OutingReservationLineSchema),
  reservedOn: DateTimeSchema.optional(),
  reservedBy: PersonRefSchema.optional(),
  /** Les remises, la première d'abord. */
  handovers: z.array(OutingHandoverSchema),
  /** Réservé contre remis, par type, toutes remises comprises. */
  progress: z.array(HandoverProgressSchema),
  /** Q41 : après une remise, ce qui manque encore, par type ; vide avant toute remise. */
  shortages: z.array(OutingShortageSchema),
  /**
   * Q94 ([PROPOSITION de Guillaume, 15/12]) : les équipements de la sortie pas encore rendus, dans
   * l'ordre de leurs codes, pour « Enregistrer le retour » depuis sa fiche. Seulement pour qui a
   * `loan.write`, quand la sortie est « En cours » ou « À récupérer » ; absent sinon.
   */
  toReturn: z.array(InternalCodeSchema).min(1).optional(),
});
export type Outing = z.infer<typeof OutingSchema>;

/**
 * POST /outings → 201, POST /outings/{id}/approval et POST /outings/{id}/president-approval
 * (corps vide, `outing.approve`) → 200 : la sortie enregistrée.
 */
export const OutingCreatedSchema = z.object({ outing: OutingSchema });
export type OutingCreated = z.infer<typeof OutingCreatedSchema>;

/**
 * Une ligne de l'onglet Sorties (décision du 08/12, [VALIDÉ le 08/12], H174) : une sortie
 * officielle, ou une sortie perso, c'est-à-dire une réservation perso, avec son état. Le nom de
 * l'adhérent n'y est que pour lui-même et pour qui a `borrower.read`.
 */
export const OutingEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('official'),
    outing: OutingSchema,
    /**
     * Audit du club du 12/12 : une sortie officielle en attente de validation que l'utilisateur
     * peut valider (`outing.approve`, `isToApprove`).
     */
    toApprove: z.boolean(),
  }),
  z.object({
    kind: z.literal('personal'),
    reservation: PersonalReservationSchema,
    /** Une demande que l'utilisateur peut accepter ou refuser (`reservation.approve`). */
    toApprove: z.boolean(),
  }),
]);
export type OutingEntry = z.infer<typeof OutingEntrySchema>;

/**
 * GET /outings : les sorties qui ne sont pas finies, officielles et perso, la plus proche d'abord ;
 * décision du 12/12, aussi celles dont un emprunt n'est pas tout rendu.
 * `toApprove` : le nombre de sorties du filtre « À accepter », ce que l'utilisateur peut décider
 * (audit du club du 12/12) : les sorties officielles à valider avec `outing.approve`, les demandes
 * perso avec `reservation.approve` ; absent sans l'une ni l'autre (`hasToApproveFilter`).
 */
export const OutingsSchema = z.object({
  items: z.array(OutingEntrySchema),
  toApprove: z.number().int().nonnegative().optional(),
});
export type Outings = z.infer<typeof OutingsSchema>;

// --- Disponibilité et réservation (P3, étapes 2 à 4) --------------------------------------------

/** GET /availability : une période, et la sortie qui réserve (ses réservations ne comptent pas). */
export const AvailabilityQuerySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  outingId: IdSchema.optional(),
});
export type AvailabilityQuery = z.infer<typeof AvailabilityQuerySchema>;

export const AvailabilityItemSchema = z.object({
  siteId: IdSchema,
  siteName: z.string(),
  typeId: IdSchema,
  typeName: z.string(),
  /** RM-16 : unités prêtables pour une sortie officielle aujourd'hui, selon leur verdict. */
  loanable: Count,
  /** RM-27 : réservées par d'autres sorties sur une période qui chevauche. */
  reserved: Count,
  available: Count,
});
export type AvailabilityItem = z.infer<typeof AvailabilityItemSchema>;

/** Par site, les types qu'une sortie officielle peut emprunter (RM-17, RM-28). */
export const AvailabilitySchema = z.object({
  startOn: IsoDateSchema,
  endOn: IsoDateSchema,
  items: z.array(AvailabilityItemSchema),
});
export type Availability = z.infer<typeof AvailabilitySchema>;

/** POST /reservations : des quantités par type et par site, pour la période de la sortie. */
export const ReservationCreateSchema = z.object({
  outingId: IdSchema,
  lines: z
    .array(z.object({ typeId: IdSchema, siteId: IdSchema, quantity: Quantity }))
    .min(1)
    .refine(
      (lines) => new Set(lines.map((l) => `${l.typeId}|${l.siteId}`)).size === lines.length,
      'Un type ne figure qu’une fois par site dans une réservation',
    ),
});
export type ReservationCreate = z.infer<typeof ReservationCreateSchema>;

/** Un manque signalé à la réservation (P3, étape 3). */
export const ReservationShortageSchema = z.object({
  typeId: IdSchema,
  typeName: z.string(),
  siteId: IdSchema,
  siteName: z.string(),
  requested: Quantity,
  available: Count,
  missing: Quantity,
  /** Les unités disponibles du même type sur les autres sites, pour la même période. */
  elsewhere: z.array(z.object({ siteName: z.string(), available: Quantity })),
});
export type ReservationShortage = z.infer<typeof ReservationShortageSchema>;

/** POST /reservations → 201 : la sortie réservée, ses manques et le récapitulatif. */
export const ReservationCreatedSchema = z.object({
  outing: OutingSchema,
  shortages: z.array(ReservationShortageSchema),
  /** Le récapitulatif au responsable de sortie ; null sans email connu (phase B, section 8). */
  email: EmailPreviewSchema.nullable(),
});
export type ReservationCreated = z.infer<typeof ReservationCreatedSchema>;

// --- La remise (P4) -----------------------------------------------------------------------------

/** POST /outings/{id}/handover/preview : les codes scannés jusqu'ici, sans rien écrire. */
export const HandoverPreviewRequestSchema = z.object({
  codes: z
    .array(InternalCodeSchema)
    .min(1)
    .refine(
      (codes) => new Set(codes).size === codes.length,
      'Un équipement ne figure qu’une fois dans une remise',
    ),
});
export type HandoverPreviewRequest = z.infer<typeof HandoverPreviewRequestSchema>;

/** Un code scanné : le verdict pour une sortie officielle, tel qu'evaluateVerdict le donne. */
export const HandoverItemSchema = z.object({
  code: InternalCodeSchema,
  equipmentId: IdSchema,
  typeId: IdSchema,
  typeName: z.string(),
  modelName: z.string(),
  /** Q104 (décision du 16/12) : le nom interne, quand il existe, sous le modèle. */
  internalName: z.string().optional(),
  siteName: z.string(),
  verdict: VerdictSchema,
  /** Q34 : la date limite, pour l'avertissement quand le retour prévu tombe après. */
  endOfLife: EndOfLifeSchema,
  /**
   * P4, étape 3 : pour un équipement refusé, les unités prêtables du même type qui restent sur
   * son site, hors celles déjà scannées et celles réservées par d'autres sorties.
   */
  remainingOnSite: Count.optional(),
});
export type HandoverItem = z.infer<typeof HandoverItemSchema>;

export const HandoverPreviewSchema = z.object({
  items: z.array(HandoverItemSchema),
  /** Réservé contre remis : les remises déjà validées, plus les codes acceptés de celle-ci. */
  progress: z.array(HandoverProgressSchema),
  reserved: Count,
  /** Les codes acceptés de cette remise. */
  accepted: Count,
});
export type HandoverPreview = z.infer<typeof HandoverPreviewSchema>;

/** POST /loans → 201, pour une sortie officielle : l'emprunt et la sortie, avec sa remise. */
export const OfficialLoanCreatedSchema = LoanCreatedSchema.extend({ outing: OutingSchema });
export type OfficialLoanCreated = z.infer<typeof OfficialLoanCreatedSchema>;
