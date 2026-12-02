/**
 * Référentiels, profil de l'utilisateur et routes propres à la démonstration.
 */
import { LOAN_MODES, PERMISSIONS, ROLES } from '@app/domain';
import { z } from 'zod';
import { IdSchema } from './common';

export const SiteSchema = z.object({
  id: IdSchema,
  name: z.string(),
  locations: z.array(z.object({ id: IdSchema, name: z.string() })),
});
export const SiteListSchema = z.array(SiteSchema);

export const EquipmentTypeSchema = z.object({
  id: IdSchema,
  code: z.string().regex(/^[A-Z]{3}$/),
  name: z.string(),
  categoryId: IdSchema,
  categoryName: z.string(),
  isPpe: z.boolean(),
  loanMode: z.enum(LOAN_MODES),
  tracksLength: z.boolean(),
  inspectionRequired: z.boolean(),
});
export const EquipmentTypeListSchema = z.array(EquipmentTypeSchema);

/** GET /me : qui est connecté et ce qu'il peut faire. L'interface masque, l'API décide. */
export const MeSchema = z.object({
  id: IdSchema,
  displayName: z.string(),
  roles: z.array(z.enum(ROLES)),
  permissions: z.array(z.enum(PERMISSIONS)),
  ppeQualified: z.boolean(),
});
export type Me = z.infer<typeof MeSchema>;

/**
 * Démonstration seulement (phase B section 9) : connexion simulée par choix d'un profil, et
 * réinitialisation des données. Ces routes n'existeront pas dans l'API réelle.
 */
export const DemoProfileSchema = MeSchema.pick({
  id: true,
  displayName: true,
  roles: true,
  ppeQualified: true,
}).extend({ description: z.string() });
export const DemoProfileListSchema = z.array(DemoProfileSchema);
export const DemoProfileChoiceSchema = z.object({ userId: IdSchema });
