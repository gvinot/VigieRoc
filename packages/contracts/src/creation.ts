/**
 * Création d'un équipement (INV-03, ajoutée sur téléphone le 03/12) : un équipement à partir d'un
 * modèle du catalogue, avec une clé d'idempotence (phase D). L'API attribue l'identifiant (D-24),
 * vérifie le n° de série (RM-11), fixe le statut de départ (RM-26) et calcule la date limite
 * (RM-08, RM-32) ; l'écran ne fait que les afficher.
 */
import { DATE_PRECISIONS } from '@app/domain';
import { z } from 'zod';
import { CentsSchema, IdSchema, InternalCodeSchema, IsoDateSchema, ProblemSchema } from './common';
import { EquipmentDetailSchema, SERIAL_MISSING_REASONS } from './equipment';
import { EventSchema } from './events';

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
});
export type Model = z.infer<typeof ModelSchema>;
export const ModelListSchema = z.array(ModelSchema);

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
