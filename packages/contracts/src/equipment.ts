/**
 * Équipements : liste filtrée (INV-01), fiche (INV-02, OPS-02), scan (OPS-01), unités voisines.
 */
import {
  ALERT_TYPES,
  ANOMALY_SEVERITIES,
  AVAILABILITIES,
  DATE_PRECISIONS,
  EFFECTIVE_SAFETY_STATUSES,
  FIRST_USE_STATUSES,
  INVENTORY_SORTS,
  LABEL_STATES,
  LOAN_KINDS,
  LOAN_MODES,
  NO_LOCATION,
  OBSOLESCENCE_GROUPS,
  PHYSICAL_CONDITIONS,
  VERDICT_FILTERS,
  VERDICT_TITLES,
} from '@app/domain';
import { z } from 'zod';
import {
  CentsSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PageQuerySchema,
  PersonRefSchema,
  QueryBooleanSchema,
  listOf,
  pageSchema,
} from './common';
import { PlaceColorSchema, PlaceSchema } from './reference';
import {
  EffectiveSafetyStatusSchema,
  EndOfLifeSchema,
  TraceDecisionSchema,
  VerdictBriefSchema,
  VerdictSchema,
} from './verdict';

export const AlertTypeSchema = z.enum(ALERT_TYPES);

/** RM-11 : pourquoi le n° de série manque (phase C) : non fourni, illisible ou à saisir. */
export const SERIAL_MISSING_REASONS = ['not_provided', 'illegible', 'to_enter'] as const;

/** Une ligne de l'inventaire. */
export const EquipmentSummarySchema = z.object({
  id: IdSchema,
  code: InternalCodeSchema,
  typeId: IdSchema,
  typeCode: z.string(),
  typeName: z.string(),
  modelName: z.string(),
  /**
   * [HYPOTHÈSE H216] Décision du 16/12 : un nom libre que le club donne à l'équipement (« Corde
   * rouge du mur »), facultatif, non unique ; il ne remplace jamais l'identifiant (D-24). [VALIDÉ le
   * 16/12, Q97] Il est dans la ligne de l'Inventaire, sous le modèle, et la recherche le trouve ;
   * pas sur l'étiquette. Phase C : `equipment.internal_name`.
   */
  internalName: z.string().optional(),
  siteId: IdSchema,
  siteName: z.string(),
  /** L'emplacement, d'où part par défaut la série d'une fiche scannée (OPS-02, 04/12). */
  locationId: IdSchema.optional(),
  locationName: z.string().optional(),
  /** La couleur que l'équipement reçoit de son lieu (H39). */
  placeColor: PlaceColorSchema.optional(),
  /**
   * [VALIDÉ le 07/12] Le statut de sécurité effectif, jamais plus permissif que le verdict : la
   * ligne Sécurité de la fiche et le filtre Statut le suivent. Le statut enregistré reste dans
   * l'historique.
   */
  safetyStatus: EffectiveSafetyStatusSchema,
  availability: z.enum(AVAILABILITIES),
  verdict: VerdictBriefSchema,
  endOfLifeOn: IsoDateSchema.optional(),
  nextInspectionDueOn: IsoDateSchema.optional(),
  /**
   * La date de retour prévue de l'emprunt en cours, s'il en a une ([HYPOTHÈSE H70], affichée sur
   * toute ligne d'équipement emprunté depuis le 05/12).
   */
  loanDueOn: IsoDateSchema.optional(),
  /**
   * Demande du club du 06/12 : l'emprunteur de l'emprunt en cours, en « P. Nom », sur la ligne de
   * l'inventaire. Avec borrower.read seulement (section 7, minimisation de la phase D) ; pour une
   * sortie officielle, le responsable de sortie ([HYPOTHÈSE H121]).
   */
  loanBorrowerShortName: z.string().optional(),
  alerts: z.array(AlertTypeSchema),
  /**
   * L'étiquette QR (demande du 06/12, H102) : sans étiquette, imprimée, ou confirmée par un scan
   * de la caméra. Elle ne change rien au verdict.
   */
  labelState: z.enum(LABEL_STATES),
  /**
   * Avec le tri « obsolescence la plus proche » seulement (demande du club du 05/12, H93) : le
   * groupe de la ligne, que l'écran sépare par un intitulé (`obsolescenceGroup`).
   */
  obsolescenceGroup: z.enum(OBSOLESCENCE_GROUPS).optional(),
  /**
   * Avec les tris Sortie et Emprunteur seulement (décision du 12/12) : la section de l'emprunt en
   * cours, sa sortie ou son emprunteur, que l'écran sépare par son titre ; absente pour un
   * équipement non emprunté, rangé dans « Non emprunté », en fin de liste.
   */
  loanSection: z.object({ id: z.string().min(1), title: z.string().min(1) }).optional(),
});
export type EquipmentSummary = z.infer<typeof EquipmentSummarySchema>;

export const EquipmentPageSchema = pageSchema(EquipmentSummarySchema);

/**
 * Filtres de l'inventaire ; les rebutés sont exclus sauf demande (phase B section 5). Depuis le
 * 06/12 ([VALIDÉ le 06/12], H101), un filtre prend plusieurs valeurs, qui s'additionnent ; les
 * filtres se cumulent (`matchesInventoryFilter`). Verdict et Catégorie gardent une seule valeur.
 */
export const EquipmentListQuerySchema = PageQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  typeId: listOf(IdSchema),
  /** Une seule : la catégorie vient de l'accueil, la feuille Filtres ne la propose pas. */
  categoryId: IdSchema.optional(),
  siteId: listOf(IdSchema),
  /**
   * Des emplacements, et « none » pour « Sans emplacement » (demande du 06/12, H100). Se combine
   * avec le site : les deux filtres se cumulent.
   */
  locationId: listOf(z.union([IdSchema, z.literal(NO_LOCATION)])),
  /** Le statut effectif, « Non autorisé » compris (validé le 07/12). */
  safetyStatus: listOf(z.enum(EFFECTIVE_SAFETY_STATUSES)),
  availability: listOf(z.enum(AVAILABILITIES)),
  /**
   * Un titre du verdict ; avec « alert », il forme le filtre Échéances, dont les valeurs
   * s'additionnent (« Fin de vie proche » ou une alerte).
   */
  verdict: z.enum(VERDICT_TITLES).optional(),
  /**
   * [HYPOTHÈSE H33] Prêtable, Utilisable ou Non utilisable, par les réponses d'evaluateVerdict. Une
   * seule valeur : elles s'emboîtent (un prêtable est utilisable).
   */
  verdictFilter: z.enum(VERDICT_FILTERS).optional(),
  /**
   * Une ou plusieurs alertes : l'équipement en porte au moins une. Le groupe Échéances de
   * l'inventaire en coche plusieurs, et la tuile Obsolescence de l'accueil ouvre N-1, N-2 et date
   * limite dépassée ensemble (TDB-01).
   */
  alert: listOf(AlertTypeSchema),
  includeDisposed: QueryBooleanSchema,
  /**
   * Les emprunteurs d'un emprunt en cours (demande du club du 05/12). Données personnelles : le
   * filtre demande borrower.read, comme l'annuaire (section 7, minimisation de la phase D).
   */
  borrowerId: listOf(IdSchema),
  /** L'état de l'étiquette QR (demande du 06/12, H105) : à étiqueter, imprimée, confirmée. */
  label: listOf(z.enum(LABEL_STATES)),
  /**
   * Le tri (demande du club du 05/12) : identifiant par défaut, site, obsolescence la plus proche
   * ou nom du matériel. Le glissement depuis l'inventaire suit la liste dans cet ordre. Décision
   * du 12/12 : Sortie et Emprunteur, en sections ; Emprunteur demande borrower.read.
   */
  sort: z.enum(INVENTORY_SORTS).optional(),
});
export type EquipmentListQuery = z.infer<typeof EquipmentListQuerySchema>;

/** Emprunt en cours vu depuis la fiche. Le nom de l'emprunteur demande borrower.read. */
const CurrentLoanSchema = z.object({
  loanId: IdSchema,
  kind: z.enum(LOAN_KINDS),
  loanedOn: IsoDateSchema,
  dueOn: IsoDateSchema.optional(),
  borrowerName: z.string().optional(),
  outingId: IdSchema.optional(),
  outingTitle: z.string().optional(),
  /** Le lieu de retour de l'emprunt, s'il est renseigné (OPS-03, 05/12 ; H90). */
  returnPlace: PlaceSchema.optional(),
});

/** Anomalie ouverte, sans décision. */
const OpenAnomalySchema = z.object({
  id: IdSchema,
  reportedOn: IsoDateSchema,
  reportedBy: PersonRefSchema,
  description: z.string(),
  /** Gravité Q39 (validée le 03/12) : mineure, majeure, critique. */
  severity: z.enum(ANOMALY_SEVERITIES).optional(),
});

const ComponentSchema = z.object({
  id: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string(),
  verdictTitle: z.enum(VERDICT_TITLES),
});

/** La fiche d'un équipement : tout ce que montrent la fiche rapide et la fiche complète. */
export const EquipmentDetailSchema = EquipmentSummarySchema.omit({ verdict: true }).extend({
  categoryName: z.string(),
  isPpe: z.boolean(),
  manufacturerName: z.string(),
  /** Le modèle, que « Modifier l'équipement » propose de corriger (décision du 16/12). */
  modelId: IdSchema,
  modelReference: z.string().optional(),
  serialNumber: z.string().optional(),
  serialMissingReason: z.enum(SERIAL_MISSING_REASONS).optional(),
  lotNumber: z.string().optional(),
  manufacturedOn: IsoDateSchema.optional(),
  manufacturedOnPrecision: z.enum(DATE_PRECISIONS),
  purchasedOn: IsoDateSchema.optional(),
  firstUseStatus: z.enum(FIRST_USE_STATUSES),
  firstUsedOn: IsoDateSchema.optional(),
  /** Au mois près pour une mise en service saisie à la création (05/12), au jour au premier prêt. */
  firstUsedOnPrecision: z.enum(DATE_PRECISIONS).optional(),
  tracksLength: z.boolean(),
  lengthM: z.number().positive().optional(),
  physicalCondition: z.enum(PHYSICAL_CONDITIONS),
  loanEnabled: z.boolean(),
  /** La modalité effective : celle de l'équipement, sinon du modèle, sinon du type (RM-28). */
  loanMode: z.enum(LOAN_MODES),
  /** [PROPOSITION du 07/12, à valider] La modalité choisie pour l'équipement ; absente, comme le modèle. */
  loanModeOverride: z.enum(LOAN_MODES).optional(),
  /** Ce que donne « comme le modèle » : la modalité du modèle, sinon du type. */
  modelLoanMode: z.enum(LOAN_MODES),
  endOfLife: EndOfLifeSchema,
  parent: z.object({ id: IdSchema, code: InternalCodeSchema }).optional(),
  components: z.array(ComponentSchema),
  currentLoan: CurrentLoanSchema.optional(),
  openAnomalies: z.array(OpenAnomalySchema),
  /**
   * Demande du 07/12 : le rebut proposé qui attend un administrateur (RM-06). La fiche dit « Rebut
   * en attente » ; aucune décision sur l'anomalie ne passe d'ici là (H69).
   */
  pendingDisposal: z
    .object({ id: IdSchema, proposedOn: IsoDateSchema, proposedBy: PersonRefSchema })
    .optional(),
  verdict: VerdictSchema,
  /**
   * Demande du club du 06/12 (H124) : les dates qui manquent à une fiche « À compléter » et qui se
   * saisissent sur la fiche, avec equipment.write seulement. Absent sinon.
   */
  completion: z
    .object({ fields: z.array(z.enum(['manufacture_date', 'first_use_date'])).min(1) })
    .optional(),
  /** Une à trois décisions humaines qui expliquent le verdict, la plus récente d'abord. */
  trace: z.array(TraceDecisionSchema).max(3),
  notes: z.string().optional(),
  /** Visible avec finance.read seulement. */
  purchasePriceCents: CentsSchema.optional(),
  /** Verrouillage optimiste : à renvoyer avec toute modification. */
  version: z.number().int().positive(),
});
export type EquipmentDetail = z.infer<typeof EquipmentDetailSchema>;

/** Actions proposées sur la fiche, selon l'état et les droits. L'API vérifie de nouveau. */
export const ACTION_CODES = [
  'loan',
  'return',
  'inspect',
  'report_anomaly',
  'decide_anomaly',
  'approve_disposal',
  'move',
  'return_from_maintenance',
  /** Demande du 06/12 (H104) : « Étiquette manquante », avec label.print (Q93, H231). */
  'declare_label_missing',
  /** [PROPOSITION du 07/12, H126] « Proposer le rebut » d'un équipement en Fin de vie (P8). */
  'propose_disposal',
  /**
   * Demande du 07/12 : son type, un EPI, n'a pas de liste de contrôle ; avec equipment.write, en
   * choisir une parmi les existantes.
   */
  'choose_checklist',
  /**
   * Décision du 12/12 (« Panier ») : « Ajouter au panier », ou l'en retirer, pour qui a une action
   * groupée (`basketActions`, H197).
   */
  'add_to_basket',
  /** Décision du 16/12 : « Modifier l'équipement », avec equipment.write (INV-03). */
  'edit',
  /**
   * Décision du 16/12 ([HYPOTHÈSE H217]) : son type, un EPI créé sur téléphone, n'a aucune règle
   * de durée de vie ; avec equipment.write, lui en donner une.
   */
  'set_lifespan',
] as const;
export const ActionCodeSchema = z.enum(ACTION_CODES);
export type ActionCode = z.infer<typeof ActionCodeSchema>;

/**
 * GET /scan/{code} : la nature du prêt envisagé, si l'écran en prépare un. Le verdict est alors
 * celui d'evaluateVerdict pour cette nature ; sans elle, toute modalité empruntable suffit (H4).
 */
export const ScanQuerySchema = z.object({ loanKind: z.enum(LOAN_KINDS).optional() });
export type ScanQuery = z.infer<typeof ScanQuerySchema>;

/** GET /scan/{code} : l'équipement, son verdict et les actions permises (OPS-01). */
export const ScanResponseSchema = z.object({
  equipment: EquipmentDetailSchema,
  actions: z.array(ActionCodeSchema),
});
export type ScanResponse = z.infer<typeof ScanResponseSchema>;

/** Les filtres de l'inventaire, sans la pagination. */
export const EquipmentFiltersSchema = EquipmentListQuerySchema.omit({ cursor: true, limit: true });

/**
 * GET /equipment/{id}/neighbors : la série du glissement (OPS-02, décision du 04/12).
 *
 * - `type`, après un scan : même code de type, numéro voisin ; par défaut l'emplacement de
 *   l'équipement s'il en a un, sinon son site. Les options élargissent : autres emplacements,
 *   autres sites, rebutés.
 * - `list`, depuis l'inventaire : la liste que donnent les filtres de l'inventaire, dans son ordre,
 *   tous types confondus.
 */
export const NeighborsQuerySchema = EquipmentFiltersSchema.extend({
  series: z.enum(['type', 'list']).default('type'),
  /** Site d'où part la série ; celui de l'équipement par défaut. */
  originSiteId: IdSchema.optional(),
  /** Emplacement d'où part la série ; absent, le site entier. */
  originLocationId: IdSchema.optional(),
  includeOtherLocations: QueryBooleanSchema,
  includeOtherSites: QueryBooleanSchema,
  showDisposed: QueryBooleanSchema,
});
export type NeighborsQuery = z.infer<typeof NeighborsQuerySchema>;

const NeighborRefSchema = z.object({
  id: IdSchema,
  code: InternalCodeSchema,
  siteName: z.string(),
  locationName: z.string().optional(),
});

export const NeighborsResponseSchema = z.object({
  previous: NeighborRefSchema.optional(),
  next: NeighborRefSchema.optional(),
  /** Série `type` tenue à l'emplacement : il reste des unités ailleurs sur le site. */
  otherLocationsAvailable: z.boolean(),
  /** Série `type` sans les autres sites : il reste des unités ailleurs. */
  otherSitesAvailable: z.boolean(),
  /** Série `list` : la place de l'équipement (« 3 sur 12 »), absente s'il n'est plus dans la liste. */
  list: z
    .object({ position: z.number().int().min(1).optional(), total: z.number().int().min(0) })
    .optional(),
});
export type NeighborsResponse = z.infer<typeof NeighborsResponseSchema>;

/**
 * PATCH /equipment/{id} (phase D : « modifier les données descriptives ») : « Modifier
 * l'équipement » (décision du 16/12, INV-03), dont « Compléter la fiche » (H124) est un cas. Seuls
 * les champs envoyés changent ; la version lue est renvoyée (phase D, concurrence). Chaque date va
 * avec sa précision (RM-32) ; l'achat reste au jour ([HYPOTHÈSE H216]). Une date connue ne
 * redevient pas inconnue par cette route. Le site et l'emplacement passent par le mouvement
 * (OPS-10, POST /movements). [PROPOSITION du 07/12] La modalité de l'équipement : une modalité, ou
 * `null` pour « comme le modèle ». Le nom interne : un texte, ou `null` pour l'effacer.
 */
export const EquipmentUpdateSchema = z
  .object({
    version: z.number().int().positive(),
    internalName: z.string().trim().min(1).max(80).nullable().optional(),
    modelId: IdSchema.optional(),
    serialNumber: z.string().trim().min(1).max(80).optional(),
    /** RM-11 : sans n° de série, son motif. */
    serialMissingReason: z.enum(SERIAL_MISSING_REASONS).optional(),
    manufacturedOn: IsoDateSchema.optional(),
    manufacturedOnPrecision: z.enum(DATE_PRECISIONS).optional(),
    firstUsedOn: IsoDateSchema.optional(),
    firstUsedOnPrecision: z.enum(DATE_PRECISIONS).optional(),
    purchasedOn: IsoDateSchema.optional(),
    loanMode: z.enum(LOAN_MODES).nullable().optional(),
  })
  .refine((b) => Object.entries(b).some(([k, v]) => k !== 'version' && v !== undefined), {
    error: 'Au moins un champ à modifier',
    path: ['version'],
  })
  .refine((b) => b.serialNumber === undefined || b.serialMissingReason === undefined, {
    error: 'Un n° de série, ou le motif de son absence, mais pas les deux',
    path: ['serialMissingReason'],
  })
  .refine((b) => (b.manufacturedOn === undefined) === (b.manufacturedOnPrecision === undefined), {
    error: 'Une date de fabrication va avec sa précision',
    path: ['manufacturedOnPrecision'],
  })
  .refine((b) => (b.firstUsedOn === undefined) === (b.firstUsedOnPrecision === undefined), {
    error: 'Une date de mise en service va avec sa précision',
    path: ['firstUsedOnPrecision'],
  });
export type EquipmentUpdate = z.infer<typeof EquipmentUpdateSchema>;
