/**
 * Écritures du parcours P6, enregistrer un retour (OPS-01 en rafale, OPS-04) : RM-21, retour par
 * scan d'un bénévole habilité (loan.write). Phase D : « enregistrer le retour d'une liste de codes
 * scannés », avec une clé d'idempotence (en-tête IDEMPOTENCY_KEY_HEADER).
 *
 * L'API rattache chaque code à son emprunt ; l'écran ne fait qu'afficher ce rattachement. Un
 * problème signalé au retour part avec le retour et devient une anomalie (OPS-08, gravité Q39).
 */
import {
  ANOMALY_NATURES,
  ANOMALY_SEVERITIES,
  LOAN_KINDS,
  PHYSICAL_CONDITIONS,
  isImmobilizationImposed,
} from '@app/domain';
import { z } from 'zod';
import {
  FromBasketSchema,
  DateTimeSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
  ProblemSchema,
} from './common';
import { PhotoSchema, PhotosAttachSchema } from './documents';
import { EmailPreviewSchema } from './emails';
import { EventSchema } from './events';
import { PlaceSchema } from './reference';

const uniqueCodes = (codes: readonly string[]) => new Set(codes).size === codes.length;
const UNIQUE_MESSAGE = 'Un équipement ne figure qu’une fois dans un retour';

// --- Demande -----------------------------------------------------------------------------------

/**
 * Un problème signalé au retour (OPS-08) : ce qui ne va pas, la gravité (Q39, choisie par la
 * personne : pas de valeur par défaut sur un point de sécurité) et l'immobilisation, imposée pour
 * une gravité majeure ou critique.
 */
export const ReturnProblemSchema = z
  .object({
    description: z.string().trim().min(1),
    /**
     * [VALIDÉ le 07/12, remplace la règle de la PR #45] La nature : dégât constaté,
     * événement subi ou autre.
     */
    nature: z.enum(ANOMALY_NATURES),
    severity: z.enum(ANOMALY_SEVERITIES),
    immobilize: z.boolean(),
    /**
     * [VALIDÉ le 07/12] L'état physique constaté : demandé pour un dégât constaté (Usé,
     * Endommagé, Hors d'usage), absent sinon : l'état ne change pas. L'API refuse selon
     * `anomalyConditionRefusal` (422).
     */
    physicalCondition: z.enum(PHYSICAL_CONDITIONS).optional(),
    /** OPS-08 : les photos du problème, jointes à l'anomalie. */
    photos: PhotosAttachSchema.optional(),
  })
  .refine((p) => p.immobilize || !isImmobilizationImposed(p.severity), {
    error: 'Une anomalie majeure ou critique immobilise toujours',
    path: ['immobilize'],
  });
export type ReturnProblem = z.infer<typeof ReturnProblemSchema>;

/** Un code scanné (RM-21 ; H7 : un code saisi à la main compte comme un scan). */
export const ReturnLineCreateSchema = z.object({
  code: InternalCodeSchema,
  /** Absent : « sans remarque », la valeur par défaut (P6, étape 2). */
  problem: ReturnProblemSchema.optional(),
});

/** POST /returns : les codes scannés, dans n'importe quel ordre. Tout est enregistré, ou rien. */
export const ReturnCreateSchema = z.object({
  lines: z
    .array(ReturnLineCreateSchema)
    .min(1)
    .refine((lines) => uniqueCodes(lines.map((l) => l.code)), UNIQUE_MESSAGE),
  /** Décision du 12/12 : lancé depuis le panier, qui perd ce qui est traité (H199). */
  fromBasket: FromBasketSchema,
});
export type ReturnCreate = z.infer<typeof ReturnCreateSchema>;

/** POST /returns/preview : le rattachement des codes déjà scannés, sans rien écrire (OPS-04). [VALIDÉ le 03/12] H18. */
export const ReturnPreviewRequestSchema = z.object({
  codes: z.array(InternalCodeSchema).min(1).refine(uniqueCodes, UNIQUE_MESSAGE),
});
export type ReturnPreviewRequest = z.infer<typeof ReturnPreviewRequestSchema>;

// --- Rattachement aux emprunts -----------------------------------------------------------------

/** Un équipement d'un emprunt : code, type (la désignation du glossaire), modèle. */
export const ReturnItemSchema = z.object({
  equipmentId: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string().min(1),
  modelName: z.string().min(1),
  /** Q104 (décision du 16/12) : le nom interne, quand il existe, sous le modèle. */
  internalName: z.string().optional(),
});
export type ReturnItem = z.infer<typeof ReturnItemSchema>;

/** Un emprunt touché par le retour : ce qui revient, ce qui manque et reste emprunté. */
export const ReturnLoanSchema = z.object({
  loanId: IdSchema,
  kind: z.enum(LOAN_KINDS),
  loanedOn: IsoDateSchema,
  dueOn: IsoDateSchema.optional(),
  borrowerId: IdSchema,
  /** Données personnelles : seulement avec borrower.read (phase B, section 7). */
  borrowerName: z.string().optional(),
  /** Sortie officielle : son titre et son premier jour. */
  outing: z.object({ id: IdSchema, title: z.string(), startOn: IsoDateSchema }).optional(),
  /** OPS-03, 05/12 : le lieu de retour noté au prêt, affiché sans rien bloquer. */
  returnPlace: PlaceSchema.optional(),
  /** Dans l'ordre des scans. */
  returned: z.array(ReturnItemSchema).min(1),
  /** Pas scannés : ils restent empruntés. */
  missing: z.array(ReturnItemSchema),
});
export type ReturnLoan = z.infer<typeof ReturnLoanSchema>;

/**
 * Un code qui ne peut pas être rendu : il n'est sur aucun emprunt en cours, ou c'est un composant
 * rattaché, qui suit son ensemble (RM-29) : c'est l'ensemble qu'on scanne.
 */
export const ReturnRefusalSchema = z.object({
  code: InternalCodeSchema,
  reason: z.enum(['not_on_loan', 'attached_to_set']),
  setCode: InternalCodeSchema.optional(),
});
export type ReturnRefusal = z.infer<typeof ReturnRefusalSchema>;

/** POST /returns/preview → 200. */
export const ReturnPreviewSchema = z.object({
  loans: z.array(ReturnLoanSchema),
  refused: z.array(ReturnRefusalSchema),
});
export type ReturnPreview = z.infer<typeof ReturnPreviewSchema>;

// --- Réponse ------------------------------------------------------------------------------------

/** Un avertissement : le retour est enregistré, l'écran le signale. */
export const ReturnWarningSchema = z.discriminatedUnion('code', [
  /**
   * RM-18 (modifiée le 03/12) : une alerte au retour rappelle une participation toujours absente
   * pour l'exercice du prêt perso.
   */
  z.object({
    code: z.literal('participation_missing'),
    borrowerId: IdSchema,
    borrowerName: z.string().optional(),
    fiscalYear: z.number().int(),
  }),
]);
export type ReturnWarning = z.infer<typeof ReturnWarningSchema>;

/** L'anomalie ouverte par un problème signalé au retour (OPS-08). */
export const ReturnAnomalySchema = z.object({
  id: IdSchema,
  equipmentId: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string(),
  description: z.string(),
  nature: z.enum(ANOMALY_NATURES),
  severity: z.enum(ANOMALY_SEVERITIES),
  /** L'anomalie immobilise l'équipement (section 4, Q39). */
  immobilizing: z.boolean(),
  /** L'emprunt de la ligne d'origine (phase C). */
  loanId: IdSchema,
  photos: z.array(PhotoSchema),
});
export type ReturnAnomaly = z.infer<typeof ReturnAnomalySchema>;

/** POST /returns → 201. */
export const ReturnRecordedSchema = z.object({
  returnedOn: IsoDateSchema,
  recordedAt: DateTimeSchema,
  /** RM-21 : le bénévole habilité qui a enregistré le retour. */
  receivedBy: PersonRefSchema,
  /** Chaque emprunt touché ; closed quand plus rien n'en manque. */
  loans: z.array(ReturnLoanSchema.extend({ closed: z.boolean() })).min(1),
  anomalies: z.array(ReturnAnomalySchema),
  warnings: z.array(ReturnWarningSchema),
  /**
   * Les emails rangés dans la boîte d'envoi : un par emprunteur à qui il manque du matériel, si
   * son adresse est connue. Aucun email sans manquant (phase B, section 8).
   */
  emails: z.array(z.object({ borrowerId: IdSchema, email: EmailPreviewSchema })),
  /** Le journal : un « retour » par équipement rendu, puis l'anomalie et l'immobilisation. */
  events: z.array(EventSchema).min(1),
});
export type ReturnRecorded = z.infer<typeof ReturnRecordedSchema>;

/** Refus return.not_on_loan : les codes qui ne peuvent pas être rendus. Rien n'est enregistré. */
export const ReturnRefusedProblemSchema = ProblemSchema.extend({
  lines: z.array(ReturnRefusalSchema).min(1),
});
export type ReturnRefusedProblem = z.infer<typeof ReturnRefusedProblemSchema>;
