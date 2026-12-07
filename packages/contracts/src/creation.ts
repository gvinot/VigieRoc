/**
 * Création d'un équipement (INV-03, ajoutée sur téléphone le 03/12) : un équipement à partir d'un
 * modèle du catalogue, avec une clé d'idempotence (phase D). L'API attribue l'identifiant (D-24),
 * vérifie le n° de série (RM-11), fixe le statut de départ (RM-26) et calcule la date limite
 * (RM-08, RM-32) ; l'écran ne fait que les afficher.
 */
import { DATE_PRECISIONS, LOAN_MODES } from '@app/domain';
import { z } from 'zod';
import { CentsSchema, IdSchema, InternalCodeSchema, IsoDateSchema, ProblemSchema } from './common';
import { EquipmentDetailSchema, SERIAL_MISSING_REASONS } from './equipment';
import { EventSchema } from './events';
import { EquipmentTypeSchema } from './reference';

/** Un modèle du catalogue : type, notice et durées de vie viennent de lui. */
export const ModelSchema = z.object({
  id: IdSchema,
  name: z.string(),
  reference: z.string(),
  manufacturerId: IdSchema,
  manufacturerName: z.string(),
  typeId: IdSchema,
  typeName: z.string(),
  /** Un ensemble, comme la dégaine, se compose de composants rattachés (D-08). */
  isSet: z.boolean(),
  /**
   * La modalité d'emprunt du modèle, sinon celle de son type (RM-28) : ce que donne « comme le
   * modèle » pour un équipement ([PROPOSITION du 07/12, à valider]).
   */
  loanMode: z.enum(LOAN_MODES),
  /**
   * Décision du club du 06/12 : la marge avant une sortie propre au modèle, en jours. Absente,
   * c'est le paramètre du club qui s'applique (`modelOutingMarginDays`).
   */
  outingMarginDays: z.number().int().nonnegative().optional(),
});
export type Model = z.infer<typeof ModelSchema>;
export const ModelListSchema = z.array(ModelSchema);

/**
 * POST /models (phase D : « créer un modèle ») : un modèle créé sur téléphone, à l'enregistrement
 * d'un équipement (décision du club du 06/12, remplace « modèles sur ordinateur seulement » du
 * 03/12). Le fabricant se nomme : l'API reprend celui du même nom, sinon le crée ([HYPOTHÈSE H116]).
 */
export const ModelCreateSchema = z.object({
  manufacturerName: z.string().trim().min(1).max(80),
  reference: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  typeId: IdSchema,
  /** Vide par défaut : la marge du club. */
  outingMarginDays: z.number().int().min(0).max(365).optional(),
});
export type ModelCreate = z.infer<typeof ModelCreateSchema>;
export const ModelCreatedSchema = z.object({ model: ModelSchema });
export type ModelCreated = z.infer<typeof ModelCreatedSchema>;

/**
 * POST /equipment-types : un type créé sur téléphone, quand il manque (décision du club du 06/12).
 * Le code de 3 lettres est choisi (D-24) : majuscules, unique, immuable ensuite.
 */
export const EquipmentTypeCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  categoryId: IdSchema,
  code: z.string().trim(),
  /** Obligatoire : un EPI, ou non. */
  isPpe: z.boolean(),
  /**
   * RM-17 : la modalité d'emprunt du type ; [PROPOSITION du 07/12, à valider] facultative, la valeur
   * par défaut de ses modèles et de ses équipements.
   */
  loanMode: z.enum(LOAN_MODES).optional(),
  /** Une liste parmi les existantes ; sans liste, un EPI est « à compléter » (H118). */
  inspectionTemplateId: IdSchema.optional(),
});
export type EquipmentTypeCreate = z.infer<typeof EquipmentTypeCreateSchema>;
export const EquipmentTypeCreatedSchema = z.object({ type: EquipmentTypeSchema });
export type EquipmentTypeCreated = z.infer<typeof EquipmentTypeCreatedSchema>;

/**
 * PATCH /equipment-types/{id} (demande du 07/12) : un type EPI sans liste reçoit une liste
 * existante, à choisir sur téléphone ; écrire les points d'une nouvelle liste reste sur ordinateur.
 */
export const EquipmentTypeChecklistSchema = z.object({ inspectionTemplateId: IdSchema });
export type EquipmentTypeChecklist = z.infer<typeof EquipmentTypeChecklistSchema>;
export const EquipmentTypeUpdatedSchema = z.object({ type: EquipmentTypeSchema });
export type EquipmentTypeUpdated = z.infer<typeof EquipmentTypeUpdatedSchema>;

/** GET /inspection-templates (phase D : « lire les checklists ») : les listes existantes. */
export const InspectionTemplateSummarySchema = z.object({
  id: IdSchema,
  name: z.string(),
  version: z.number().int().positive(),
  itemCount: z.number().int().nonnegative(),
});
export const InspectionTemplateListSchema = z.array(InspectionTemplateSummarySchema);

/** PATCH /equipment/{id} → la fiche complétée, son verdict, et l'événement « modification ». */
export const EquipmentCompletedSchema = z.object({
  equipment: EquipmentDetailSchema,
  events: z.array(EventSchema).min(1),
});
export type EquipmentCompleted = z.infer<typeof EquipmentCompletedSchema>;

/** POST /equipment : un équipement, à partir d'un modèle existant. */
export const EquipmentCreateSchema = z
  .object({
    modelId: IdSchema,
    serialNumber: z.string().trim().min(1).optional(),
    /** RM-11 : sans n° de série, son motif ; sur téléphone, « non fourni par le fabricant ». */
    serialMissingReason: z.enum(SERIAL_MISSING_REASONS).optional(),
    /** Absente, la date limite est indéterminée et la fiche à compléter (RM-08). */
    manufacturedOn: IsoDateSchema.optional(),
    /** RM-32 : au mois près sur téléphone, le premier jour du mois. */
    manufacturedOnPrecision: z.enum(DATE_PRECISIONS).optional(),
    /** Vide : la mise en service se fixe au premier prêt. */
    firstUsedOn: IsoDateSchema.optional(),
    /** Décision du 05/12 : au mois et à l'année sur téléphone, le premier jour du mois (RM-32). */
    firstUsedOnPrecision: z.enum(DATE_PRECISIONS).optional(),
    siteId: IdSchema,
    locationId: IdSchema.optional(),
    purchasedOn: IsoDateSchema.optional(),
    purchasePriceCents: CentsSchema.optional(),
    /** [PROPOSITION du 07/12, à valider] La modalité de l'équipement ; absente, comme le modèle. */
    loanMode: z.enum(LOAN_MODES).optional(),
  })
  .refine((b) => (b.serialNumber === undefined) !== (b.serialMissingReason === undefined), {
    error: 'Un n° de série, ou le motif de son absence, mais pas les deux',
    path: ['serialMissingReason'],
  })
  .refine((b) => (b.manufacturedOn === undefined) === (b.manufacturedOnPrecision === undefined), {
    error: 'Une date de fabrication va avec sa précision',
    path: ['manufacturedOnPrecision'],
  })
  .refine((b) => b.firstUsedOn !== undefined || b.firstUsedOnPrecision === undefined, {
    error: 'Une précision de mise en service va avec sa date',
    path: ['firstUsedOnPrecision'],
  });
export type EquipmentCreate = z.infer<typeof EquipmentCreateSchema>;

/** POST /equipment → 201 : la fiche créée, avec son verdict, et l'événement « création ». */
export const EquipmentCreatedSchema = z.object({
  equipment: EquipmentDetailSchema,
  events: z.array(EventSchema).min(1),
});
export type EquipmentCreated = z.infer<typeof EquipmentCreatedSchema>;

/** Refus equipment.serial_duplicate (RM-11) : l'équipement qui porte déjà ce n° de série. */
export const SerialDuplicateProblemSchema = ProblemSchema.extend({
  existingCode: InternalCodeSchema,
});
