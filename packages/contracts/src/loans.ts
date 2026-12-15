/**
 * Écritures du parcours P5, prêter pour une sortie perso (OPS-03, OPS-13) : l'emprunt et la
 * participation. Règles : RM-03, RM-17, RM-18 (modifiée le 03/12), RM-20, RM-24 ; H4, H7.
 *
 * Chaque écriture porte une clé d'idempotence (en-tête IDEMPOTENCY_KEY_HEADER). Le verdict de
 * chaque équipement est celui d'evaluateVerdict pour un prêt perso, sans autre calcul.
 */
import { ACCESS_MODES, LOAN_KINDS, OUTING_STATES, PERSONAL_LOAN_REFUSALS } from '@app/domain';
import { z } from 'zod';
import {
  FromBasketSchema,
  CentsSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
  ProblemSchema,
  QueryBooleanSchema,
} from './common';
import { PhotoSchema, PhotosAttachSchema } from './documents';
import { EmailPreviewSchema } from './emails';
import { EventSchema } from './events';
import { PlaceChoiceSchema, PlaceSchema } from './reference';
import { VerdictSchema } from './verdict';

// --- Participation (RM-18) -------------------------------------------------------------------

/**
 * Une participation, toujours pour l'exercice en cours le jour de la saisie. Sans montant, celui
 * fixé par le club (club_settings) s'applique.
 */
export const ParticipationCreateSchema = z.object({
  /** Date de paiement déclarée (phase C). */
  paidOn: IsoDateSchema,
  amountCents: CentsSchema.optional(),
});
export type ParticipationCreate = z.infer<typeof ParticipationCreateSchema>;

/** POST /borrowers/{id}/participations → 201. Une par emprunteur et par exercice. */
export const ParticipationSchema = z.object({
  id: IdSchema,
  borrowerId: IdSchema,
  /** Année de début de l'exercice : 2026 pour 2026-2027. */
  fiscalYear: z.number().int(),
  paidOn: IsoDateSchema,
  amountCents: CentsSchema,
  recordedBy: PersonRefSchema,
});
export type ParticipationDto = z.infer<typeof ParticipationSchema>;

// --- Emprunteurs (OPS-03, étape 2 ; OPS-13) -------------------------------------------------

/** GET /borrowers : recherche par nom ou prénom, sans tenir compte des accents ni de la casse. */
export const BorrowerSearchQuerySchema = z.object({
  q: z.string().trim().optional(),
  /**
   * Un seul emprunteur : celui d'une réservation perso acceptée, prêtée depuis sa fiche (Q78,
   * [PROPOSITION de Guillaume, 08/12]). Ajouté au contrat v0.
   */
  id: IdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /**
   * Seulement les emprunteurs qui ont un emprunt en cours : le filtre « Emprunteur » de
   * l'inventaire (demande du club du 05/12) ne propose qu'eux.
   */
  onLoan: QueryBooleanSchema,
});
export type BorrowerSearchQuery = z.infer<typeof BorrowerSearchQuerySchema>;

export const BorrowerSummarySchema = z.object({
  id: IdSchema,
  firstName: z.string(),
  lastName: z.string(),
  kind: z.enum(['member', 'instructor']),
  /** RM-18 : une participation est-elle enregistrée pour l'exercice en cours ? */
  participationRecorded: z.boolean(),
  /**
   * Décision du 08/12 (Q76) [VALIDÉ le 08/12] : un emprunteur sans majorité confirmée n'emprunte
   * pas pour une sortie perso ; l'API refuse l'emprunt (`loan.borrower_not_adult`).
   */
  personalLoanRefusal: z.enum(PERSONAL_LOAN_REFUSALS).optional(),
  /**
   * P11, étape 6 : ses réservations perso acceptées, pas encore retirées. Au retrait (P5),
   * l'emprunt s'y rattache ([HYPOTHÈSE H166]).
   */
  acceptedReservations: z.array(
    z.object({
      id: IdSchema,
      startOn: IsoDateSchema,
      endOn: IsoDateSchema,
      pickupSiteName: z.string().min(1),
      lines: z.array(z.object({ typeName: z.string(), quantity: z.number().int().positive() })),
    }),
  ),
});
export type BorrowerSummary = z.infer<typeof BorrowerSummarySchema>;

export const BorrowerSearchResultSchema = z.object({
  /** L'exercice en cours, désigné par son année de début (RM-18). */
  fiscalYear: z.number().int(),
  /** Le montant de la participation fixé par le club (RM-18, paramétrable). */
  participationAmountCents: CentsSchema,
  items: z.array(BorrowerSummarySchema),
});
export type BorrowerSearchResult = z.infer<typeof BorrowerSearchResultSchema>;

// --- Emprunt perso ---------------------------------------------------------------------------

/** P5, étape 2 : un adhérent créé sur place (nom, prénom, email facultatif). */
export const NewBorrowerSchema = z.object({
  mode: z.literal('new'),
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  email: z.email().optional(),
});
export type NewBorrower = z.infer<typeof NewBorrowerSchema>;

const BorrowerChoiceSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('existing'), id: IdSchema }),
  NewBorrowerSchema,
]);

/** Un équipement remis, avec le mode d'accès à sa fiche avant l'action (R22, H7). */
export const LoanLineCreateSchema = z.object({
  equipmentId: IdSchema,
  accessMode: z.enum(ACCESS_MODES),
});

/**
 * POST /loans pour une sortie perso. L'emprunteur est choisi ou créé sur place ; sa participation
 * peut être enregistrée sur place, dans la même opération, s'il vient de payer (P5, étape 3).
 * Sans participation, le prêt est enregistré avec un avertissement (RM-18 modifiée le 03/12).
 * Tout est enregistré ensemble, ou rien.
 */
export const PersonalLoanCreateSchema = z.object({
  kind: z.literal('personal'),
  borrower: BorrowerChoiceSchema,
  participation: ParticipationCreateSchema.optional(),
  lines: z
    .array(LoanLineCreateSchema)
    .min(1)
    .refine(
      (lines) => new Set(lines.map((l) => l.equipmentId)).size === lines.length,
      'Un équipement ne figure qu’une fois dans un emprunt',
    ),
  /**
   * RM-20 et P5, étape 5, modifiées le 05/12 : obligatoire pour un emprunt perso, jamais dans le
   * passé (`dueOnRefusal`).
   */
  dueOn: IsoDateSchema,
  /**
   * OPS-03, 05/12 : le lieu de retour, facultatif : un site, et un emplacement de ce site si on
   * veut. Il s'affiche sur l'emprunt et au retour (P6), sans rien bloquer.
   */
  returnPlace: PlaceChoiceSchema.optional(),
  /** P5, étape 5 : les photos du matériel remis, jointes à l'emprunt. */
  photos: PhotosAttachSchema.optional(),
  /**
   * P11, étape 6 : la réservation perso acceptée que ce retrait solde, de cet emprunteur
   * ([HYPOTHÈSE H166]). Le responsable choisit les unités ; l'emprunt s'y rattache.
   */
  reservationId: IdSchema.optional(),
  /** Décision du 12/12 : lancé depuis le panier, qui perd ce qui est traité (H199). */
  fromBasket: FromBasketSchema,
});
export type PersonalLoanCreate = z.infer<typeof PersonalLoanCreateSchema>;

/**
 * POST /loans pour une sortie officielle (P4) : l'emprunt est rattaché à une sortie validée, au
 * nom de son responsable (RM-19). La personne qui retire est tracée : sans nom, c'est le
 * responsable de sortie. Sans date, le retour est prévu à la fin de la sortie (P4, étape 5).
 */
export const OfficialLoanCreateSchema = z.object({
  kind: z.literal('official_outing'),
  outingId: IdSchema,
  lines: PersonalLoanCreateSchema.shape.lines,
  pickedUpByName: z.string().trim().min(1).optional(),
  dueOn: IsoDateSchema.optional(),
  /** Le lieu de retour, facultatif, comme au prêt perso (OPS-03, 05/12 ; H90). */
  returnPlace: PlaceChoiceSchema.optional(),
  /** P4, étape 4 : les photos du matériel remis, jointes à l'emprunt. */
  photos: PhotosAttachSchema.optional(),
  /** Décision du 12/12 : lancé depuis le panier, qui perd ce qui est traité (H199). */
  fromBasket: FromBasketSchema,
});
export type OfficialLoanCreate = z.infer<typeof OfficialLoanCreateSchema>;

/** POST /loans : une sortie perso ou une sortie officielle. */
export const LoanCreateSchema = z.discriminatedUnion('kind', [
  PersonalLoanCreateSchema,
  OfficialLoanCreateSchema,
]);
export type LoanCreate = z.infer<typeof LoanCreateSchema>;

export const LoanSchema = z.object({
  id: IdSchema,
  kind: z.enum(LOAN_KINDS),
  borrowerId: IdSchema,
  /** RM-19 : la sortie officielle de l'emprunt. */
  outingId: IdSchema.optional(),
  /** RM-19 : la personne qui retire le matériel d'une sortie officielle. */
  pickedUpByName: z.string().min(1).optional(),
  /** P11, étape 6 : la réservation perso retirée par cet emprunt (H166). */
  reservationId: IdSchema.optional(),
  /** RM-24 : le bénévole habilité qui a validé l'emprunt. */
  handedOverBy: PersonRefSchema,
  loanedOn: IsoDateSchema,
  dueOn: IsoDateSchema.optional(),
  /** OPS-03, 05/12 : le lieu de retour, s'il est renseigné. */
  returnPlace: PlaceSchema.optional(),
  lines: z.array(z.object({ equipmentId: IdSchema, code: InternalCodeSchema })).min(1),
  /** Les photos du matériel remis (section 9). */
  photos: z.array(PhotoSchema),
});
export type LoanDto = z.infer<typeof LoanSchema>;

/**
 * POST /loans/preview : ce que le prêt perso signalerait, sans rien écrire ([PROPOSITION de
 * Guillaume du 06/12], H112, à faire confirmer par le club : Q61, Q62). Ajoutée au contrat v0,
 * comme les autres aperçus : l'écran affiche ce que l'API répond.
 */
export const LoanPreviewRequestSchema = z.object({
  equipmentIds: z.array(IdSchema).min(1),
  /** Sans date de retour, aucun avertissement : seulement la comparaison au réservé (Q75). */
  dueOn: IsoDateSchema.optional(),
  /** La réservation perso que ce prêt retire : elle ne s'avertit pas d'elle-même (H166). */
  reservationId: IdSchema.optional(),
});
export type LoanPreviewRequest = z.infer<typeof LoanPreviewRequestSchema>;

/**
 * Un type, sur un site, dont les réservations ne seraient plus couvertes après ce prêt
 * (`reservationsAtRisk`) : les sorties qui chevauchent la période du prêt, marge comprise, la
 * plus proche d'abord, la quantité qu'elles réservent et les unités prêtables qui resteraient.
 */
export const LoanReservationWarningSchema = z.object({
  siteId: IdSchema,
  siteName: z.string().min(1),
  typeId: IdSchema,
  typeName: z.string().min(1),
  reserved: z.number().int().positive(),
  loanableAfter: z.number().int().nonnegative(),
  outings: z
    .array(
      z.object({
        outingId: IdSchema.optional(),
        title: z.string().min(1),
        startOn: IsoDateSchema,
        endOn: IsoDateSchema,
      }),
    )
    .min(1),
});
export type LoanReservationWarning = z.infer<typeof LoanReservationWarningSchema>;

export const LoanPreviewSchema = z.object({
  /** Le paramètre du club « Marge avant une sortie », en jours (H113). */
  marginDays: z.number().int().nonnegative(),
  reservationWarnings: z.array(LoanReservationWarningSchema),
  /**
   * Q75 (réponse du club du 12/12) : au retrait d'une réservation perso, le prêté comparé au
   * réservé, type par type, sans bloquer (`handoverProgress`) ; on peut prêter plus que réservé.
   */
  reservationProgress: z
    .array(
      z.object({
        typeId: IdSchema,
        typeName: z.string(),
        reserved: z.number().int().nonnegative(),
        handedOver: z.number().int().nonnegative(),
        missing: z.number().int().nonnegative(),
      }),
    )
    .optional(),
});
export type LoanPreview = z.infer<typeof LoanPreviewSchema>;

/** Un avertissement : le prêt est enregistré, l'écran le signale. */
export const LoanWarningSchema = z.discriminatedUnion('code', [
  /** RM-18 modifiée le 03/12 : pas de participation enregistrée pour cet exercice. */
  z.object({ code: z.literal('participation_missing'), fiscalYear: z.number().int() }),
]);
export type LoanWarning = z.infer<typeof LoanWarningSchema>;

/** POST /loans → 201 : l'emprunt, la participation saisie sur place, les événements écrits. */
export const LoanCreatedSchema = z.object({
  loan: LoanSchema,
  participation: ParticipationSchema.optional(),
  warnings: z.array(LoanWarningSchema),
  /** Le journal de chaque équipement : emprunt, et mise en service à la première utilisation. */
  events: z.array(EventSchema).min(1),
  /** L'email rangé dans la boîte d'envoi, avec le matériel emprunté ; null sans adresse connue. */
  email: EmailPreviewSchema.nullable(),
});
export type LoanCreated = z.infer<typeof LoanCreatedSchema>;

/**
 * Refus loan.not_loanable (RM-03, RM-17) : les équipements non prêtables pour ce prêt et leur verdict,
 * tel qu'evaluateVerdict le donne. Rien n'est enregistré.
 */
export const LoanRefusedProblemSchema = ProblemSchema.extend({
  lines: z
    .array(z.object({ equipmentId: IdSchema, code: InternalCodeSchema, verdict: VerdictSchema }))
    .min(1),
});
export type LoanRefusedProblem = z.infer<typeof LoanRefusedProblemSchema>;

// --- Les emprunts en cours, sur l'Accueil (décision du 12/12) ----------------------------------

/**
 * GET /loans/open : les emprunts en cours, groupés par sortie, ou par emprunteur
 * (`borrower.read`). Décision du 12/12 : deux vues de l'Accueil.
 */
export const OpenLoansQuerySchema = z.object({ by: z.enum(['outing', 'borrower']) });
export type OpenLoansQuery = z.infer<typeof OpenLoansQuerySchema>;

/** Ce que montre chaque groupe : l'état, le retour le plus proche, les équipements pas rendus. */
const OpenLoanGroupFields = {
  /** L'état des emprunts du groupe (`loansState`) : en cours ou à récupérer. */
  state: z.enum(OUTING_STATES),
  /** Le retour prévu le plus proche ([HYPOTHÈSE H187], `outingDueOn`) ; absent sans date. */
  dueOn: IsoDateSchema.optional(),
  /** Les équipements empruntés pas encore rendus. */
  count: z.number().int().positive(),
};

export const OpenLoanGroupSchema = z.discriminatedUnion('kind', [
  /** Une sortie officielle : un toucher ouvre sa fiche. */
  z.object({
    kind: z.literal('official'),
    outingId: IdSchema,
    title: z.string().min(1),
    ...OpenLoanGroupFields,
  }),
  /** Une sortie perso : un toucher ouvre sa fiche. */
  z.object({
    kind: z.literal('personal'),
    reservationId: IdSchema,
    title: z.string().min(1),
    ...OpenLoanGroupFields,
  }),
  /** Un emprunteur : un toucher ouvre l'inventaire filtré sur lui. */
  z.object({
    kind: z.literal('borrower'),
    borrowerId: IdSchema,
    name: z.string().min(1),
    ...OpenLoanGroupFields,
  }),
]);
export type OpenLoanGroup = z.infer<typeof OpenLoanGroupSchema>;

/** Le retour le plus proche d'abord ; sans date, à la fin ([HYPOTHÈSE H190]). */
export const OpenLoansSchema = z.object({ items: z.array(OpenLoanGroupSchema) });
export type OpenLoans = z.infer<typeof OpenLoansSchema>;
