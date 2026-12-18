/**
 * Le suivi des étiquettes QR (demande de Guillaume du 06/12, [VALIDÉ le 06/12], H102 à H105).
 * Trois routes ajoutées au contrat v0 : l'impression d'une planche, le scan par la caméra et
 * « Étiquette manquante ».
 */
import { LABEL_STATES } from '@app/domain';
import { z } from 'zod';
import { FromBasketSchema, InternalCodeSchema } from './common';
import { EquipmentDetailSchema } from './equipment';
import { EventSchema } from './events';

/**
 * POST /labels/prints : les équipements d'une planche, au moment où elle part à l'impression
 * (INV-07, H103). Ils passent à « imprimée ». Demande label.print, comme la planche (Q93, réponse
 * du club du 18/12).
 */
export const LabelPrintRequestSchema = z.object({
  codes: z.array(InternalCodeSchema).min(1).max(1000),
  /** Décision du 12/12 : lancé depuis le panier, qui perd ce qui est traité (H199). */
  fromBasket: FromBasketSchema,
});
export type LabelPrintRequest = z.infer<typeof LabelPrintRequestSchema>;

const LabelLineSchema = z.object({ code: InternalCodeSchema, labelState: z.enum(LABEL_STATES) });

export const LabelPrintedSchema = z.object({ items: z.array(LabelLineSchema) });
export type LabelPrinted = z.infer<typeof LabelPrintedSchema>;

/**
 * POST /labels/scans : un code lu par la caméra, sur n'importe quel écran de scan (H103). Le
 * premier passe l'équipement à « confirmée ». « Saisir le code » n'appelle pas cette route.
 * Le texte du QR est envoyé tel quel ; l'API le lit comme au scan (D-24).
 */
export const LabelScanRequestSchema = z.object({ value: z.string().trim().min(1).max(200) });
export type LabelScanRequest = z.infer<typeof LabelScanRequestSchema>;

export const LabelScannedSchema = LabelLineSchema.extend({
  /** Vrai si ce scan vient de confirmer l'étiquette. */
  confirmed: z.boolean(),
});
export type LabelScanned = z.infer<typeof LabelScannedSchema>;

/**
 * POST /equipment/{id}/label-missing → 200 (H104) : l'étiquette manque, l'équipement revient
 * « à étiqueter ». Demande label.print, le droit de réimprimer (Q93, [HYPOTHÈSE H231]) ; écrit
 * au journal. Le verdict ne change pas.
 */
export const LabelMissingDeclaredSchema = z.object({
  equipment: EquipmentDetailSchema,
  events: z.array(EventSchema).min(1),
});
export type LabelMissingDeclared = z.infer<typeof LabelMissingDeclaredSchema>;
