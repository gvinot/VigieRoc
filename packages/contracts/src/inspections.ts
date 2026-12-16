/**
 * Parcours P7, contrôler un équipement (OPS-11, OPS-07) : RM-04, RM-05, RM-10, RM-30, Q40, et Q39
 * pour l'anomalie d'un contrôle non conforme. Phase D : « enregistrer un contrôle ; lire les
 * checklists », avec une clé d'idempotence (en-tête IDEMPOTENCY_KEY_HEADER).
 *
 * Seule une personne habilitée EPI enregistre un contrôle (D-11). L'API calcule le résultat, le
 * nouveau statut et la prochaine échéance ; l'écran ne fait que les afficher.
 */
import {
  ACCESS_MODES,
  ANOMALY_NATURES,
  ANOMALY_SEVERITIES,
  INSPECTION_ITEM_RESULTS,
  INSPECTION_KINDS,
  INSPECTION_RESULTS,
  PHYSICAL_CONDITIONS,
  SAFETY_STATUSES,
  inspectionResult,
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
import { EquipmentDetailSchema } from './equipment';
import { EventSchema } from './events';

// --- Liste de points -------------------------------------------------------------------------

/** Le composant sur lequel porte un point (P7, étape 5 : la dégaine et ses trois composants). */
export const InspectionComponentSchema = z.object({
  code: InternalCodeSchema,
  typeName: z.string(),
  modelName: z.string(),
});

/**
 * Un point de la liste appliquée à l'équipement, repéré par son ordre dans cette liste. Pour une
 * dégaine, les points de chaque composant suivent, avec ce composant ([HYPOTHÈSE H27]).
 */
export const InspectionTemplateItemSchema = z.object({
  order: z.number().int().positive(),
  label: z.string().min(1),
  component: InspectionComponentSchema.optional(),
});
export type InspectionTemplateItem = z.infer<typeof InspectionTemplateItemSchema>;

/**
 * GET /equipment/{id}/inspection-template : la version du modèle de contrôle qui s'applique à cet
 * équipement. Q22 : une liste vide n'est jamais servie ; l'API refuse le contrôle à la place.
 */
export const InspectionTemplateSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  version: z.number().int().positive(),
  /** RM-30 : périodicité du modèle de contrôle, en mois. */
  periodMonths: z.number().int().positive(),
  /** D'où viennent les points, par exemple « Grille d'exemple, avant la grille FFME (Q22) ». */
  sourceLabel: z.string().min(1),
  items: z.array(InspectionTemplateItemSchema).min(1),
});
export type InspectionTemplate = z.infer<typeof InspectionTemplateSchema>;

// --- Demande -----------------------------------------------------------------------------------

/**
 * La réponse à un point : conforme, à surveiller ou non conforme, et un commentaire facultatif.
 * Décision du 05/12 : un point non conforme reçoit ses photos ; elles vont avec celles du contrôle
 * (H57).
 */
export const InspectionAnswerSchema = z
  .object({
    order: z.number().int().positive(),
    result: z.enum(INSPECTION_ITEM_RESULTS),
    comment: z.string().trim().min(1).optional(),
    photos: PhotosAttachSchema.optional(),
  })
  .refine((a) => a.photos === undefined || a.result === 'non_compliant', {
    error: 'Une photo de point accompagne un point non conforme',
    path: ['photos'],
  });
export type InspectionAnswer = z.infer<typeof InspectionAnswerSchema>;

/** P7 : une réponse par point. La complétude face à la liste du type est vérifiée par l'API. */
const AnswersSchema = z
  .array(InspectionAnswerSchema)
  .min(1)
  .refine(
    (answers) => new Set(answers.map((a) => a.order)).size === answers.length,
    'Un point ne reçoit qu’une réponse',
  );

/**
 * POST /inspections/preview : le résultat du contrôle avant de l'enregistrer, sans rien écrire.
 * [HYPOTHÈSE H24] Route ajoutée au contrat v0 pour que l'écran OPS-07 montre le résultat de l'API.
 */
export const InspectionPreviewRequestSchema = z.object({
  equipmentId: IdSchema,
  /** La version du modèle de contrôle lue : un contrôle garde la version appliquée (phase C). */
  templateId: IdSchema,
  answers: AnswersSchema,
  /**
   * P8 : le contrôle que demande la remise en service, lié à l'anomalie ouverte de l'équipement ou
   * d'un de ses composants (RM-05, [HYPOTHÈSE H43]). Il ne change pas le statut lui-même.
   */
  anomalyId: IdSchema.optional(),
  /**
   * Décision du 05/12 : la date du contrôle, aujourd'hui si elle manque, modifiable vers le passé,
   * jamais dans le futur (`inspectionDateRefusal`). La prochaine échéance en part (RM-30).
   */
  inspectedOn: IsoDateSchema.optional(),
  /**
   * [VALIDÉ le 07/12] La nature de l'anomalie qu'ouvrirait un contrôle non conforme : les états
   * physiques permis la suivent (`allowedPhysicalConditions`, Q69). Un dégât constaté note Usé,
   * Endommagé ou Hors d'usage, et Neuf à la mise en service ; sinon, « Bon » reste possible
   * ([HYPOTHÈSE H154]).
   */
  nature: z.enum(ANOMALY_NATURES).optional(),
});
export type InspectionPreviewRequest = z.infer<typeof InspectionPreviewRequestSchema>;

/** Q40, par le domaine. Sans réponse, le tableau est déjà refusé : rien à déduire. */
const isNonCompliant = (answers: readonly { result: (typeof INSPECTION_ITEM_RESULTS)[number] }[]) =>
  answers.length > 0 && inspectionResult(answers.map((a) => a.result)) === 'non_compliant';

/** POST /inspections : le contrôle, son état physique et ses observations. Tout ou rien. */
export const InspectionCreateSchema = InspectionPreviewRequestSchema.extend({
  /** R22 : comment la fiche a été ouverte (scan, glissement, file de travail). */
  accessMode: z.enum(ACCESS_MODES),
  /** P7, étape 3 : l'état physique constaté (section 4 : mis à jour lors d'un contrôle). */
  physicalCondition: z.enum(PHYSICAL_CONDITIONS),
  /** Décision du 12/12 : lancé depuis le panier, qui perd ce qui est traité (H199). */
  fromBasket: FromBasketSchema,
  notes: z.string().trim().min(1).optional(),
  /** P7, étape 3 : les photos du contrôle, jointes au contrôle (D-23, `inspection_id`). */
  photos: PhotosAttachSchema.optional(),
  /**
   * Décision du 05/12 : les points cochés Conforme d'un coup par « Tout conforme », et encore
   * conformes à l'enregistrement. Le contrôle le garde, et le journal le montre.
   */
  bulkCompliant: z.array(z.number().int().positive()).min(1).optional(),
  /**
   * Q39 : la gravité de l'anomalie créée par un contrôle non conforme, choisie par la personne.
   * [HYPOTHÈSE H23] Majeure ou critique : un contrôle non conforme immobilise (P7), et la gravité
   * mineure est alignée sur « à surveiller » (Q39). Absente pour un contrôle conforme.
   */
  severity: z.enum(ANOMALY_SEVERITIES).optional(),
  /**
   * [VALIDÉ le 07/12] La nature de l'anomalie ouverte par un contrôle non conforme ; présente
   * avec la gravité, et seulement avec elle. L'état physique du contrôle reste demandé (réponse
   * du club du 05/12) ; pour un dégât constaté, il est l'état déclaré de l'anomalie (H147, Q69
   * répondue le 07/12, [HYPOTHÈSE H154]).
   */
  nature: z.enum(ANOMALY_NATURES).optional(),
})
  .refine((b) => (b.nature === undefined) === (b.severity === undefined), {
    error: 'La nature accompagne la gravité d’une anomalie ouverte par le contrôle',
    path: ['nature'],
  })
  .refine(
    (b) => (isNonCompliant(b.answers) && b.anomalyId === undefined) === (b.severity !== undefined),
    {
      error:
        'La gravité accompagne un contrôle non conforme, et lui seul ; lié à une anomalie, il n’en ouvre pas d’autre',
      path: ['severity'],
    },
  )
  .refine((b) => b.severity === undefined || isImmobilizationImposed(b.severity), {
    error: 'Un contrôle non conforme immobilise, gravité majeure ou critique',
    path: ['severity'],
  })
  .refine(
    (b) =>
      (b.bulkCompliant ?? []).every(
        (order) => b.answers.find((a) => a.order === order)?.result === 'compliant',
      ),
    { error: 'Un point coché d’un coup est conforme', path: ['bulkCompliant'] },
  )
  .refine(
    (b) => {
      const keys = [...(b.photos ?? []), ...b.answers.flatMap((a) => a.photos ?? [])].map(
        (p) => p.storageKey,
      );
      return new Set(keys).size === keys.length;
    },
    { error: 'Une photo ne se joint qu’une fois', path: ['photos'] },
  );
export type InspectionCreate = z.infer<typeof InspectionCreateSchema>;

// --- Réponses ----------------------------------------------------------------------------------

/** Un point dans un résultat : son libellé, sa réponse et son commentaire. */
export const InspectionPointSchema = InspectionTemplateItemSchema.extend({
  result: z.enum(INSPECTION_ITEM_RESULTS),
  comment: z.string().optional(),
});
export type InspectionPoint = z.infer<typeof InspectionPointSchema>;

/** RM-10 : un composant dont le statut s'impose à son ensemble. */
export const RestrictingComponentSchema = z.object({
  code: InternalCodeSchema,
  typeName: z.string(),
  safetyStatus: z.enum(SAFETY_STATUSES),
});

/** POST /inspections/preview → 200 : ce que l'enregistrement donnerait. */
export const InspectionPreviewSchema = z.object({
  kind: z.enum(INSPECTION_KINDS),
  /** La date du contrôle retenue : celle demandée, ou aujourd'hui. */
  inspectedOn: IsoDateSchema,
  /**
   * Les états physiques que ce contrôle peut noter (05/12 ; Q69, répondue le 07/12) : non
   * conforme, « Bon » seulement hors dégât constaté, et « Neuf » seulement au contrôle de mise en
   * service, quelle que soit la nature. L'écran ne propose qu'eux.
   */
  physicalConditions: z.array(z.enum(PHYSICAL_CONDITIONS)).min(1),
  /** Q40 : « à surveiller » laisse le contrôle conforme. */
  result: z.enum(INSPECTION_RESULTS),
  safetyStatusBefore: z.enum(SAFETY_STATUSES),
  /** P7 et RM-10 : le statut après l'enregistrement. */
  safetyStatusAfter: z.enum(SAFETY_STATUSES),
  /** RM-30 : seulement pour un contrôle conforme. */
  nextDueOn: IsoDateSchema.optional(),
  /** Les points « à surveiller », notés dans l'historique. */
  watch: z.array(InspectionPointSchema),
  /** Les points non conformes : ils ouvrent une anomalie. */
  nonCompliant: z.array(InspectionPointSchema),
  restrictingComponents: z.array(RestrictingComponentSchema),
});
export type InspectionPreview = z.infer<typeof InspectionPreviewSchema>;

/** L'anomalie ouverte par un contrôle non conforme (P7, Q39). */
export const InspectionAnomalySchema = z.object({
  id: IdSchema,
  description: z.string(),
  severity: z.enum(ANOMALY_SEVERITIES),
  immobilizing: z.literal(true),
});

/** POST /inspections → 201. */
export const InspectionRecordedSchema = InspectionPreviewSchema.extend({
  inspection: z.object({
    id: IdSchema,
    equipmentId: IdSchema,
    code: InternalCodeSchema,
    templateId: IdSchema,
    templateVersion: z.number().int().positive(),
    inspectedOn: IsoDateSchema,
    recordedAt: DateTimeSchema,
    /** La personne habilitée qui a contrôlé (D-11). */
    inspector: PersonRefSchema,
    physicalCondition: z.enum(PHYSICAL_CONDITIONS),
    notes: z.string().optional(),
    points: z.array(InspectionPointSchema).min(1),
    /** Toutes les photos du contrôle : celles de l'état et du résultat, puis celles des points. */
    photos: z.array(PhotoSchema),
    /** Les points cochés d'un coup par « Tout conforme » (05/12). */
    bulkCompliant: z.array(z.number().int().positive()).optional(),
  }),
  anomaly: InspectionAnomalySchema.optional(),
  /** La fiche après le contrôle, avec le verdict d'evaluateVerdict. */
  equipment: EquipmentDetailSchema,
  /** Le journal : « contrôle », puis l'anomalie et l'immobilisation s'il y a lieu. */
  events: z.array(EventSchema).min(1),
});
export type InspectionRecorded = z.infer<typeof InspectionRecordedSchema>;

/** GET /equipment/{id}/inspection-template : le contrôle d'une remise en service (P8). */
export const InspectionTemplateQuerySchema = z.object({ anomalyId: IdSchema.optional() });

/** Refus inspection.answers_incomplete : les points sans réponse, ou hors de la liste. */
export const InspectionAnswersProblemSchema = ProblemSchema.extend({
  missing: z.array(InspectionTemplateItemSchema),
  unknown: z.array(z.number().int()),
});

// --- File de travail -----------------------------------------------------------------------------

/** Pourquoi l'équipement est à contrôler (statut effectif, phase C). */
export const INSPECTION_DUE_CAUSES = [
  'inspection_overdue',
  'commissioning',
  'inspection_missing',
  'recorded',
  /** Section 4 : immobilisé sans anomalie ouverte, après un remplacement de composant (H44). */
  'after_repair',
] as const;

export const InspectionDueItemSchema = z.object({
  equipmentId: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string(),
  modelName: z.string(),
  /** Q104 (décision du 16/12) : le nom interne, quand il existe, sous le modèle. */
  internalName: z.string().optional(),
  siteName: z.string(),
  cause: z.enum(INSPECTION_DUE_CAUSES),
  /** L'échéance dépassée, ou celle déjà connue d'un équipement remis « à contrôler ». */
  dueOn: IsoDateSchema.optional(),
  /** Q22 : le type a-t-il une liste de points ? Sans elle, le contrôle est refusé. */
  checklistAvailable: z.boolean(),
  /**
   * [HYPOTHÈSE H68] Le rebut est proposé : l'équipement reste dans la file, mais son contrôle
   * serait refusé (`inspection.disposal_proposed`) tant qu'un administrateur n'a pas tranché.
   */
  disposalProposed: z.boolean(),
});
export type InspectionDueItem = z.infer<typeof InspectionDueItemSchema>;

/** GET /inspections/due (OPS-11) : les contrôles à faire, les plus anciennes échéances d'abord. */
export const InspectionsDueSchema = z.object({ items: z.array(InspectionDueItemSchema) });
export type InspectionsDue = z.infer<typeof InspectionsDueSchema>;

// --- Un contrôle enregistré (consultation) -----------------------------------------------------

/**
 * GET /inspections/{id} : un contrôle enregistré, ouvert depuis l'historique de l'équipement
 * ([HYPOTHÈSE H107]). Ajoutée au contrat v0 : la fiche de vie mène à ses contrôles (P2, OPS-12).
 * En lecture seule : un contrôle ne se modifie pas, une erreur se corrige par une annulation au
 * journal (RM-07).
 */
export const InspectionDetailSchema = z.object({
  id: IdSchema,
  equipment: z.object({ id: IdSchema, code: InternalCodeSchema, modelName: z.string() }),
  kind: z.enum(INSPECTION_KINDS),
  result: z.enum(INSPECTION_RESULTS),
  inspectedOn: IsoDateSchema,
  /** Le moment de la saisie, qui peut suivre le jour du contrôle (05/12). */
  recordedAt: DateTimeSchema,
  inspector: PersonRefSchema,
  physicalCondition: z.enum(PHYSICAL_CONDITIONS),
  notes: z.string().optional(),
  /** RM-30 : seulement pour un contrôle conforme. */
  nextDueOn: IsoDateSchema.optional(),
  points: z.array(InspectionPointSchema).min(1),
  /** Les points cochés d'un coup par « Tout conforme » (05/12). */
  bulkCompliant: z.array(z.number().int().positive()).optional(),
  photos: z.array(PhotoSchema),
  /** R22 : le contrôle a suivi un scan, ou une fiche ouverte sans scan. */
  accessMode: z.enum(ACCESS_MODES).optional(),
  /** L'anomalie ouverte par ce contrôle non conforme, ou celle dont il prépare la remise. */
  anomalyId: IdSchema.optional(),
  /** RM-07 : le contrôle a été annulé par une correction au journal. */
  corrected: z.boolean(),
});
export type InspectionDetail = z.infer<typeof InspectionDetailSchema>;
