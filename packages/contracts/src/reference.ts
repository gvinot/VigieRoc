/**
 * Référentiels, profil de l'utilisateur et routes propres à la démonstration.
 */
import {
  BASKET_ACTIONS,
  LIFESPAN_SOURCES,
  LOAN_MODES,
  PERMISSIONS,
  PLACE_COLORS,
  ROLES,
} from '@app/domain';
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
  /**
   * Décision du club du 06/12 (RM-03 restreint) : le site prête du matériel. Un site qui ne prête
   * pas n'apparaît pas dans les choix de site de la réservation, du prêt et de la disponibilité.
   */
  lendsEquipment: z.boolean(),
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
  /**
   * RM-17 ; [PROPOSITION du 07/12, à valider] facultative : la valeur par défaut de ses modèles et
   * de ses équipements.
   */
  loanMode: z.enum(LOAN_MODES).optional(),
  tracksLength: z.boolean(),
  inspectionRequired: z.boolean(),
  /** La liste de contrôle du type, s'il en a une (phase C, `inspection_template_id`). */
  inspectionTemplateId: IdSchema.optional(),
  /**
   * [PROPOSITION du 06/12, H118] Un type EPI sans liste de contrôle : ses équipements sont « à
   * compléter » jusqu'à ce qu'il en reçoive une (`ppeChecklistMissing`).
   */
  checklistMissing: z.boolean(),
  /**
   * [HYPOTHÈSE H217] La durée de vie que ce type EPI peut prêter à un type créé sur téléphone
   * (« comme un type existant », `referenceLifespan`) : ses règles valides aujourd'hui, quand
   * elles disent toutes la même chose. Absente sinon.
   */
  referenceLifespan: z
    .object({
      source: z.enum(LIFESPAN_SOURCES),
      durations: z.union([
        z.literal('unlimited'),
        z.object({
          fromManufactureMonths: z.number().int().positive().optional(),
          storageMonths: z.number().int().positive().optional(),
          fromFirstUseMonths: z.number().int().positive().optional(),
        }),
      ]),
    })
    .optional(),
});
export type EquipmentType = z.infer<typeof EquipmentTypeSchema>;
export const EquipmentTypeListSchema = z.array(EquipmentTypeSchema);

/** Une catégorie de matériel (phase C, `categories`), pour le choix d'un nouveau type. */
export const CategorySchema = z.object({ id: IdSchema, name: z.string() });
export const CategoryListSchema = z.array(CategorySchema);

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
  /**
   * L'onglet « Rebuts » d'Opérations (validé le 07/12, [HYPOTHÈSE H144]) : l'administrateur et le
   * responsable du matériel. Calculé par l'API (`seesDisposalQueue`).
   */
  disposalQueue: z.boolean(),
  /**
   * Section 11 (validée le 07/12, [HYPOTHÈSE H156]) : un adhérent sans autre rôle a la barre du bas
   * à quatre entrées, Inventaire, Réserver, Scanner et Mon compte. Calculé par l'API
   * (`hasMemberInterface`).
   */
  memberInterface: z.boolean(),
  /**
   * Décision du 08/12 [VALIDÉ le 08/12, H169] : l'entrée Réserver de la barre de l'adhérent, absente
   * sans majorité confirmée. Calculé par l'API (`hasReserveEntry`).
   */
  reserveEntry: z.boolean(),
  /**
   * Décision du 08/12 [VALIDÉ le 08/12, H170] : l'onglet Contrôles d'Opérations, masqué sans
   * habilitation EPI valide ce jour. Calculé par l'API (`seesInspectionQueue`).
   */
  inspectionQueue: z.boolean(),
  /**
   * Décision du 12/12 (« Panier ») : les actions groupées de l'utilisateur, chacune selon ses
   * permissions, « Contrôler » avec une habilitation EPI valide ce jour. Vide : pas de panier ni de
   * sélecteur « Unitaire / En rafale » au scanner ([HYPOTHÈSE H197]). Calculé par l'API
   * (`basketActions`).
   */
  basketActions: z.array(z.enum(BASKET_ACTIONS)),
  /** La fiche d'emprunteur reliée au compte (phase C, « compte lié »), s'il en a une. */
  borrowerId: IdSchema.optional(),
});
export type Me = z.infer<typeof MeSchema>;

/**
 * GET /me/tasks (décision du 12/12) : les pastilles de nombre, ce qui attend une action de
 * l'utilisateur selon ses permissions (`taskCounts`) : les sorties à accepter, à remettre ou à
 * récupérer, les anomalies ouvertes et les contrôles à faire ; depuis le 15/12 (Q86), les rebuts à
 * valider pour qui a `disposal.approve`. `total` est la pastille de l'entrée Opérations de la
 * barre du bas.
 */
export const TaskCountsSchema = z.object({
  outings: z.number().int().nonnegative(),
  anomalies: z.number().int().nonnegative(),
  inspections: z.number().int().nonnegative(),
  disposals: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export type TaskCountsDto = z.infer<typeof TaskCountsSchema>;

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
