/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») [VALIDÉ le 12/12] : le panier, la sélection enregistrée de chaque
 * utilisateur, gardée par l'API ; et le mouvement groupé (OPS-10), l'une de ses actions. Ajoutés
 * au contrat v0.
 */
import { BASKET_ACTIONS, MOVE_REFUSALS } from '@app/domain';
import { z } from 'zod';
import { FromBasketSchema, InternalCodeSchema } from './common';
import { EquipmentSummarySchema } from './equipment';
import { PlaceChoiceSchema, PlaceSchema } from './reference';

export const BasketActionSchema = z.enum(BASKET_ACTIONS);

/**
 * GET /me/basket : les équipements du panier, dans l'ordre où ils y sont entrés, chacun avec son
 * verdict (comme une ligne de l'Inventaire). Propre à l'utilisateur ; 403 sans action groupée
 * (`basketActions`, H197).
 */
export const BasketSchema = z.object({
  items: z.array(EquipmentSummarySchema),
});
export type Basket = z.infer<typeof BasketSchema>;

/** POST /me/basket/items : ajouter des équipements, depuis la sélection, la fiche ou une rafale. */
export const BasketAddSchema = z.object({
  codes: z.array(InternalCodeSchema).min(1).max(500),
});
export type BasketAdd = z.infer<typeof BasketAddSchema>;

/** POST /me/basket/items → 200 : le panier, ce qui y est entré, et ce qui y était déjà. */
export const BasketAddedSchema = z.object({
  basket: BasketSchema,
  added: z.array(InternalCodeSchema),
  alreadyIn: z.array(InternalCodeSchema),
});
export type BasketAdded = z.infer<typeof BasketAddedSchema>;

/**
 * POST /movements (OPS-10) : déplacer des équipements vers un site, et un emplacement de ce site
 * si on veut. Chacun est déplacé ou refusé un par un, avec sa raison (`moveRefusal`) ; ce n'est
 * pas « tout ou rien ».
 */
export const MovementCreateSchema = z.object({
  codes: z
    .array(InternalCodeSchema)
    .min(1)
    .max(500)
    .refine((codes) => new Set(codes).size === codes.length, 'Un équipement ne figure qu’une fois'),
  to: PlaceChoiceSchema,
  fromBasket: FromBasketSchema,
});
export type MovementCreate = z.infer<typeof MovementCreateSchema>;

/** POST /movements → 200 : les équipements déplacés, et les refusés avec leur raison. */
export const MovementRecordedSchema = z.object({
  to: PlaceSchema,
  moved: z.array(z.object({ code: InternalCodeSchema, from: PlaceSchema })),
  refused: z.array(
    z.object({
      code: InternalCodeSchema,
      reason: z.enum(MOVE_REFUSALS),
      /** Un composant rattaché : son ensemble, qu'on déplace à sa place. */
      setCode: InternalCodeSchema.optional(),
    }),
  ),
});
export type MovementRecorded = z.infer<typeof MovementRecordedSchema>;
