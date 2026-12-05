/**
 * Référentiels, profil de l'utilisateur et routes propres à la démonstration.
 */
import { LOAN_MODES, PERMISSIONS, PLACE_COLORS, ROLES } from '@app/domain';
import { z } from 'zod';
import { IdSchema } from './common';

/** La couleur d'un lieu (H39), nommée comme le jeton `--lieu-*` du design system. */
export const PlaceColorSchema = z.enum(PLACE_COLORS);

/**
 * Un site et ses emplacements, chacun avec sa couleur. Celle d'un emplacement est déjà résolue :
 * sans couleur propre, il prend celle de son site (composant Lieu).
 */
export const SiteSchema = z.object({
  id: IdSchema,
  name: z.string(),
  color: PlaceColorSchema.optional(),
  locations: z.array(
    z.object({ id: IdSchema, name: z.string(), color: PlaceColorSchema.optional() }),
  ),
});
export const SiteListSchema = z.array(SiteSchema);

/**
 * Un lieu tel qu'une opération le note : un site, et un emplacement de ce site si on veut, avec
 * la couleur qu'il donne (composant Lieu). Le lieu de retour d'un emprunt (OPS-03, 05/12).
 */
export const PlaceSchema = z.object({
  siteId: IdSchema,
  siteName: z.string(),
  locationId: IdSchema.optional(),
  locationName: z.string().optional(),
  placeColor: PlaceColorSchema.optional(),
});
export type Place = z.infer<typeof PlaceSchema>;

/** Le lieu choisi dans une demande : un site, et un emplacement de ce site, facultatif. */
export const PlaceChoiceSchema = z.object({ siteId: IdSchema, locationId: IdSchema.optional() });
export type PlaceChoice = z.infer<typeof PlaceChoiceSchema>;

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

/**
 * GET /club : le nom du club, depuis ses paramètres (club_settings, PAR-09). Il s'imprime à côté
 * du QR de chaque étiquette (phase D, révision de D-24 ; Q58).
 */
export const ClubSchema = z.object({ name: z.string().min(1) });
export type Club = z.infer<typeof ClubSchema>;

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
