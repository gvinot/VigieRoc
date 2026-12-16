/**
 * Lectures de l'API utilisées par les écrans, avec leur cache TanStack Query (phase D).
 */
import {
  BasketAddedSchema,
  BasketSchema,
  MovementRecordedSchema,
  type MovementCreate,
  AlertsResponseSchema,
  AnomaliesSchema,
  AnomalyDecidedSchema,
  AnomalyDetailSchema,
  AnomalyReportedSchema,
  AvailabilitySchema,
  CategoryListSchema,
  BorrowerSearchResultSchema,
  DashboardSummarySchema,
  DemoProfileListSchema,
  DisposalDecidedSchema,
  DisposalDetailSchema,
  DisposalsSchema,
  EquipmentBatchCreatedSchema,
  EquipmentUpdatedSchema,
  TypeLifespanCreatedSchema,
  EquipmentCreatedSchema,
  EquipmentPageSchema,
  EquipmentTypeCreatedSchema,
  EquipmentTypeUpdatedSchema,
  EquipmentTypeListSchema,
  EventPageSchema,
  HandoverPreviewSchema,
  InspectionDetailSchema,
  InspectionPreviewSchema,
  InspectionRecordedSchema,
  InspectionTemplateListSchema,
  InspectionTemplateSchema,
  InspectionsDueSchema,
  LoanCreatedSchema,
  MaintenanceReturnedSchema,
  LabelMissingDeclaredSchema,
  LoanPreviewSchema,
  LabelPrintedSchema,
  LabelScannedSchema,
  MeSchema,
  ModelCreatedSchema,
  ModelListSchema,
  NeighborsResponseSchema,
  OfficialLoanCreatedSchema,
  OutingCreatedSchema,
  OutingSchema,
  OutingsSchema,
  PhotoUploadSchema,
  ReservationCreatedSchema,
  ReservedQuantitiesSchema,
  ROUTES,
  ReturnPreviewSchema,
  ReturnRecordedSchema,
  ScanResponseSchema,
  SiteListSchema,
  ClubSchema,
  InvitationAcceptedSchema,
  InvitationCreatedSchema,
  InvitationSchema,
  MembersSchema,
  MembershipPaymentRecordedSchema,
  MyAccountSchema,
  TaskCountsSchema,
  BorrowerLoansSchema,
  PersonalAvailabilitySchema,
  PersonalReservationCreatedSchema,
  PersonalReservationSchema,
  ReservationCancelledSchema,
  QualificationTypeListSchema,
  ReservationDecidedSchema,
  ReservationRequestsSchema,
  route,
  type InvitationAcceptance,
  type InvitationCreate,
  type MembershipPaymentCreate,
  type PersonalReservationCreate,
  type ReservationCancellation,
  type ReservationDecision,
  type AnomalyDecisionRequest,
  type AnomalyReport,
  type DisposalApproval,
  type DisposalCancellation,
  type DisposalProposal,
  type EquipmentBatchCreate,
  type EquipmentUpdate,
  type TypeLifespanCreate,
  type EquipmentCreate,
  type EquipmentListQuery,
  type EquipmentTypeCreate,
  type EquipmentTypeChecklist,
  type InspectionCreate,
  type InspectionPreviewRequest,
  type ModelCreate,
  type OfficialLoanCreate,
  type OutingApproval,
  type OutingCreate,
  type PersonalLoanCreate,
  type ReservationCreate,
  type ReturnCreate,
} from '@app/contracts';
import type { EventType, LoanKind } from '@app/domain';
import {
  QueryClient,
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useQuery,
} from '@tanstack/react-query';
import {
  ApiError,
  deleteJson,
  getJson,
  newIdempotencyKey,
  postForRead,
  patchJson,
  postJson,
  postNoContent,
  putJson,
} from './client';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Un code inconnu ou une permission manquante ne se corrige pas en réessayant.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status < 500) && failures < 2,
        staleTime: 30_000,
      },
    },
  });
}

/**
 * Résoudre un code (OPS-01) : l'équipement, son verdict et les actions permises. Sert aussi aux
 * fiches voisines (OPS-02) : c'est la seule lecture qui rend les actions, et le mode d'accès
 * (scan ou glissement) reste porté par l'écran, qui le joindra aux opérations (R22).
 */
export const scanQuery = (code: string) =>
  queryOptions({
    queryKey: ['scan', code],
    queryFn: () => getJson(ScanResponseSchema, route(ROUTES.scan, { code })),
  });

/**
 * Un équipement scanné pour un prêt (OPS-03) : le verdict et les actions sont ceux
 * d'evaluateVerdict pour cette nature de prêt. Toujours relu : l'état d'un équipement change.
 */
export const loanScanQuery = (code: string, loanKind: LoanKind) =>
  queryOptions({
    queryKey: ['scan', code, loanKind],
    queryFn: () => getJson(ScanResponseSchema, route(ROUTES.scan, { code }), { loanKind }),
    staleTime: 0,
  });

/** OPS-03, étape 2 : les adhérents qui correspondent, avec leur participation de l'exercice. */
export const useBorrowerSearch = (q: string) =>
  useQuery({
    queryKey: ['borrowers', q],
    queryFn: () => getJson(BorrowerSearchResultSchema, ROUTES.borrowers, { q }),
    placeholderData: keepPreviousData,
  });

/**
 * Un emprunteur, par son identifiant, comme la recherche le donne : celui d'une réservation perso
 * acceptée, prêtée depuis sa fiche (Q78).
 */
export const borrowerQuery = (id: string) =>
  queryOptions({
    queryKey: ['borrowers', 'id', id],
    queryFn: () => getJson(BorrowerSearchResultSchema, ROUTES.borrowers, { id }),
  });

/** POST /loans, emprunt perso (P5). */
export const createPersonalLoan = (body: PersonalLoanCreate, idempotencyKey: string) =>
  postJson(LoanCreatedSchema, ROUTES.loans, body, idempotencyKey);

/**
 * P3, P4 : les sorties à venir, officielles et perso (décision du 08/12), la plus proche d'abord.
 * Toujours relue.
 */
export const outingsQuery = () =>
  queryOptions({
    queryKey: ['outings'],
    queryFn: () => getJson(OutingsSchema, ROUTES.outings),
    staleTime: 0,
  });

/** Une sortie, sa réservation et sa remise. Toujours relue : la remise la change. */
export const outingQuery = (id: string) =>
  queryOptions({
    queryKey: ['outings', id],
    queryFn: () => getJson(OutingSchema, route(ROUTES.outing, { id })),
    staleTime: 0,
  });

/** P3, étape 2 : la disponibilité par type et par site sur la période (RM-16, RM-27). */
export const availabilityQuery = (startOn: string, endOn: string) =>
  queryOptions({
    queryKey: ['availability', startOn, endOn],
    queryFn: () => getJson(AvailabilitySchema, ROUTES.availability, { startOn, endOn }),
    staleTime: 0,
  });

/**
 * Le filtre « Emprunteur » de l'inventaire (demande du club du 05/12) : seulement ceux qui ont un
 * emprunt en cours. Demande borrower.read, comme l'annuaire. Toujours relu : un retour le change.
 */
export const onLoanBorrowersQuery = () =>
  queryOptions({
    queryKey: ['borrowers', 'on-loan'],
    queryFn: () =>
      getJson(BorrowerSearchResultSchema, ROUTES.borrowers, { onLoan: 'true', limit: '50' }),
    staleTime: 0,
  });

/** P3, étape 1 : les emprunteurs connus, pour choisir le responsable de sortie. */
export const leadersQuery = () =>
  queryOptions({
    queryKey: ['borrowers', 'leaders'],
    queryFn: () => getJson(BorrowerSearchResultSchema, ROUTES.borrowers, { limit: '50' }),
  });

/** POST /outings/{id}/approval (P3) : noter la validation par le président (RM-19). */
export const approveOuting = (id: string, body: OutingApproval, idempotencyKey: string) =>
  postJson(OutingCreatedSchema, route(ROUTES.outingApproval, { id }), body, idempotencyKey);

/** Validé le 07/12 : le président valide lui-même la sortie (`outing.approve`, H145). */
export const approveOutingAsPresident = (id: string, idempotencyKey: string) =>
  postJson(OutingCreatedSchema, route(ROUTES.outingPresidentApproval, { id }), {}, idempotencyKey);

/** POST /equipment/{id}/maintenance-return (section 4, [HYPOTHÈSE H46]). */
export const returnFromMaintenance = (id: string, idempotencyKey: string) =>
  postJson(
    MaintenanceReturnedSchema,
    route(ROUTES.equipmentMaintenanceReturn, { id }),
    {},
    idempotencyKey,
  );

/** INV-07, demande du 06/12 (H103) : la planche part à l'impression. */
export const printLabels = (codes: readonly string[], idempotencyKey: string, fromBasket = false) =>
  postJson(
    LabelPrintedSchema,
    ROUTES.labelPrints,
    { codes, ...(fromBasket ? { fromBasket: true } : {}) },
    idempotencyKey,
  );

/**
 * Demande du 06/12 (H103) : un code lu par la caméra. Lire deux fois le même QR ne confirme
 * qu'une fois : chaque lecture a sa clé.
 */
export const confirmLabelScan = (value: string) =>
  postJson(LabelScannedSchema, ROUTES.labelScans, { value }, newIdempotencyKey());

/** Demande du 06/12 (H104) : « Étiquette manquante », depuis la fiche. */
export const declareLabelMissing = (id: string, idempotencyKey: string) =>
  postJson(
    LabelMissingDeclaredSchema,
    route(ROUTES.equipmentLabelMissing, { id }),
    {},
    idempotencyKey,
  );

/**
 * Section 9, phase D : envoyer une photo. L'API autorise l'envoi et rend l'adresse du stockage ;
 * la photo y part directement. Rend sa clé, que l'opération joint ensuite.
 */
export async function sendPhoto(file: File): Promise<string> {
  const { storageKey, uploadUrl } = await postForRead(PhotoUploadSchema, ROUTES.photoUploads, {
    name: file.name || 'photo',
    mimeType: file.type,
    size: file.size,
  });
  const response = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  });
  if (!response.ok) throw new Error(`Stockage : ${String(response.status)}`);
  return storageKey;
}

/** POST /outings (P3, étape 1). */
export const createOuting = (body: OutingCreate, idempotencyKey: string) =>
  postJson(OutingCreatedSchema, ROUTES.outings, body, idempotencyKey);

/** POST /reservations (P3, étapes 2 à 4). */
export const reserve = (body: ReservationCreate, idempotencyKey: string) =>
  postJson(ReservationCreatedSchema, ROUTES.reservations, body, idempotencyKey);

/** P4 : le verdict de chaque code scanné pour la sortie, et l'avancement. Rien n'est écrit. */
export const handoverPreviewQuery = (outingId: string, codes: readonly string[]) =>
  queryOptions({
    queryKey: ['outings', outingId, 'handover', codes],
    queryFn: () =>
      postForRead(HandoverPreviewSchema, route(ROUTES.outingHandoverPreview, { id: outingId }), {
        codes,
      }),
    staleTime: 0,
  });

/** POST /loans, emprunt d'une sortie officielle (P4). */
export const createOfficialLoan = (body: OfficialLoanCreate, idempotencyKey: string) =>
  postJson(OfficialLoanCreatedSchema, ROUTES.loans, body, idempotencyKey);

/**
 * P5 ([PROPOSITION de Guillaume du 06/12], H112) : les réservations que le prêt perso entamerait,
 * pour cette date de retour. Toujours relu : une sortie peut avoir été réservée entre-temps.
 */
export const loanPreviewQuery = (
  equipmentIds: readonly string[],
  /** Vide : pas d'avertissement, seulement la comparaison au réservé (Q75). */
  dueOn: string | undefined,
  /** P11, étape 6 : la réservation perso que le prêt retire ne compte pas contre lui (H166). */
  reservationId?: string,
) =>
  queryOptions({
    queryKey: ['loans', 'preview', equipmentIds, dueOn, reservationId],
    queryFn: () =>
      postForRead(LoanPreviewSchema, ROUTES.loanPreview, {
        equipmentIds,
        ...(dueOn ? { dueOn } : {}),
        ...(reservationId ? { reservationId } : {}),
      }),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/**
 * P6, OPS-04 : les codes scannés rattachés à leurs emprunts, ce qui revient et ce qui manque.
 * Toujours relu : un autre bénévole peut avoir enregistré un retour entre-temps.
 */
export const returnPreviewQuery = (codes: readonly string[]) =>
  queryOptions({
    queryKey: ['returns', 'preview', codes],
    queryFn: () => postForRead(ReturnPreviewSchema, ROUTES.returnPreview, { codes }),
    staleTime: 0,
  });

/** POST /returns (P6). */
export const recordReturn = (body: ReturnCreate, idempotencyKey: string) =>
  postJson(ReturnRecordedSchema, ROUTES.returns, body, idempotencyKey);

/** L'utilisateur connecté, ses permissions et son habilitation EPI (D-11). */
export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => getJson(MeSchema, ROUTES.me) });

/**
 * Décision du 12/12 : les pastilles de nombre, ce qui attend une action de l'utilisateur. Toujours
 * relue : chaque écran qui montre la barre du bas ou les onglets d'Opérations la relit.
 */
export const tasksQuery = () =>
  queryOptions({
    queryKey: ['tasks'],
    queryFn: () => getJson(TaskCountsSchema, ROUTES.myTasks),
    staleTime: 0,
  });

/**
 * Décision du 12/12 (« Panier ») : le panier de l'utilisateur, gardé par l'API. Toujours relu :
 * une rafale, une fiche ou une action groupée le changent.
 */
export const basketQuery = () =>
  queryOptions({
    queryKey: ['basket'],
    queryFn: () => getJson(BasketSchema, ROUTES.myBasket),
    staleTime: 0,
  });

/** Ajouter au panier, depuis la sélection de l'Inventaire, la fiche ou une rafale. */
export const addToBasket = (codes: readonly string[], idempotencyKey: string) =>
  postJson(BasketAddedSchema, ROUTES.myBasketItems, { codes }, idempotencyKey);

/** Retirer un équipement du panier. */
export const removeFromBasket = (code: string) =>
  deleteJson(BasketSchema, route(ROUTES.myBasketItem, { code }));

/** « Tout vider ». */
export const clearBasket = () => deleteJson(BasketSchema, ROUTES.myBasket);

/** OPS-10 : le mouvement groupé, chacun déplacé ou refusé avec sa raison. */
export const recordMovements = (body: MovementCreate, idempotencyKey: string) =>
  postJson(MovementRecordedSchema, ROUTES.movements, body, idempotencyKey);

/** Démonstration seulement (phase B sections 9 et 11) : les profils, chacun avec ce qu'il permet. */
export const useDemoProfiles = () =>
  useQuery({
    queryKey: ['demo', 'profiles'],
    queryFn: () => getJson(DemoProfileListSchema, ROUTES.demoProfiles),
    staleTime: Infinity,
  });

/** La connexion simulée : l'API répond comme pour ce profil. */
export const chooseDemoProfile = (userId: string) =>
  putJson(MeSchema, ROUTES.demoProfile, { userId });

/** Le bouton de réinitialisation : le jeu fictif du jour, et le profil par défaut. */
export const resetDemo = () => postNoContent(ROUTES.demoReset);

/** P7, OPS-11 : les contrôles à faire. Toujours relue : un contrôle enregistré en sort. */
export const inspectionsDueQuery = () =>
  queryOptions({
    queryKey: ['inspections', 'due'],
    queryFn: () => getJson(InspectionsDueSchema, ROUTES.inspectionsDue),
    staleTime: 0,
  });

/**
 * P7, OPS-07 : la liste de points d'un équipement, ou le refus du contrôle avec sa raison (Q22,
 * H6, H20). Toujours relue : le statut d'un équipement change.
 */
export const inspectionTemplateQuery = (equipmentId: string, anomalyId?: string) =>
  queryOptions({
    queryKey: ['inspections', 'template', equipmentId, anomalyId],
    queryFn: () =>
      getJson(
        InspectionTemplateSchema,
        route(ROUTES.equipmentInspectionTemplate, { id: equipmentId }),
        anomalyId ? { anomalyId } : {},
      ),
    staleTime: 0,
  });

/** P7, OPS-07 : le résultat d'un contrôle avant de l'enregistrer, calculé par l'API. */
export const inspectionPreviewQuery = (body: InspectionPreviewRequest) =>
  queryOptions({
    queryKey: ['inspections', 'preview', body],
    queryFn: () => postForRead(InspectionPreviewSchema, ROUTES.inspectionPreview, body),
    staleTime: 0,
  });

/** POST /inspections (P7). */
export const recordInspection = (body: InspectionCreate, idempotencyKey: string) =>
  postJson(InspectionRecordedSchema, ROUTES.inspections, body, idempotencyKey);

/** P8, OPS-11 : les anomalies ouvertes, les plus graves d'abord. Toujours relue. */
export const anomaliesQuery = () =>
  queryOptions({
    queryKey: ['anomalies'],
    queryFn: () => getJson(AnomaliesSchema, ROUTES.anomalies),
    staleTime: 0,
  });

/** P8, OPS-09 : une anomalie, ce qui se contrôle et ce qu'on peut en décider. Toujours relue. */
export const anomalyQuery = (id: string) =>
  queryOptions({
    queryKey: ['anomalies', id],
    queryFn: () => getJson(AnomalyDetailSchema, route(ROUTES.anomaly, { id })),
    staleTime: 0,
  });

/** POST /anomalies : signaler une anomalie depuis la fiche (OPS-08, [HYPOTHÈSE H55]). */
export const reportAnomaly = (body: AnomalyReport, idempotencyKey: string) =>
  postJson(AnomalyReportedSchema, ROUTES.anomalies, body, idempotencyKey);

/** POST /anomalies/{id}/decision (P8). */
export const decideAnomaly = (id: string, body: AnomalyDecisionRequest, idempotencyKey: string) =>
  postJson(AnomalyDecidedSchema, route(ROUTES.anomalyDecision, { id }), body, idempotencyKey);

/** P8, OPS-11 : les rebuts proposés, en attente d'un administrateur (RM-06). Toujours relue. */
export const disposalsQuery = () =>
  queryOptions({
    queryKey: ['disposals'],
    queryFn: () => getJson(DisposalsSchema, ROUTES.disposals),
    staleTime: 0,
  });

export const disposalQuery = (id: string) =>
  queryOptions({
    queryKey: ['disposals', id],
    queryFn: () => getJson(DisposalDetailSchema, route(ROUTES.disposal, { id })),
    staleTime: 0,
  });

/** POST /disposals/{id}/approval : valider ou refuser (RM-06). */
export const approveDisposal = (id: string, body: DisposalApproval, idempotencyKey: string) =>
  postJson(DisposalDecidedSchema, route(ROUTES.disposalApproval, { id }), body, idempotencyKey);

/** POST /disposals/{id}/cancellation : annuler un rebut validé, avec motif (RM-06). */
export const cancelDisposal = (id: string, body: DisposalCancellation, idempotencyKey: string) =>
  postJson(DisposalDecidedSchema, route(ROUTES.disposalCancellation, { id }), body, idempotencyKey);

export const useScan = (code: string | undefined) =>
  useQuery({ ...scanQuery(code ?? ''), enabled: code !== undefined });

/** Options de la série (OPS-02) : elles valent jusqu'à la sortie de la série. */
/** La série d'une fiche scannée (OPS-02, décision du 04/12). */
export interface SeriesOptions {
  /** Site de l'équipement d'où part la série. */
  readonly originSiteId: string;
  /** Son emplacement : par défaut, la série s'y tient. Absent : le site entier. */
  readonly originLocationId?: string | undefined;
  readonly includeOtherLocations: boolean;
  readonly includeOtherSites: boolean;
  readonly showDisposed: boolean;
}

export const neighborsQuery = (equipmentId: string, options: SeriesOptions) =>
  queryOptions({
    queryKey: ['neighbors', equipmentId, options],
    queryFn: () =>
      getJson(NeighborsResponseSchema, route(ROUTES.equipmentNeighbors, { id: equipmentId }), {
        originSiteId: options.originSiteId,
        originLocationId: options.originLocationId,
        includeOtherLocations: options.includeOtherLocations,
        includeOtherSites: options.includeOtherSites,
        showDisposed: options.showDisposed,
      }),
  });

export const useNeighbors = (equipmentId: string | undefined, options: SeriesOptions) =>
  useQuery({ ...neighborsQuery(equipmentId ?? '', options), enabled: equipmentId !== undefined });

/**
 * OPS-02 depuis l'inventaire (décision du 04/12) : les voisins dans la liste filtrée et la place
 * de l'équipement, calculés par l'API. Toujours relus, comme la liste.
 */
export const useListNeighbors = (
  equipmentId: string | undefined,
  params: EquipmentListParams | undefined,
) =>
  useQuery({
    queryKey: ['neighbors', equipmentId, 'list', params],
    queryFn: () =>
      getJson(
        NeighborsResponseSchema,
        route(ROUTES.equipmentNeighbors, { id: equipmentId ?? '' }),
        {
          ...params,
          series: 'list',
        },
      ),
    enabled: equipmentId !== undefined && params !== undefined,
    staleTime: 0,
  });

/** Le nom du club, imprimé sur les étiquettes (Q58). */
export const useClub = () =>
  useQuery({
    queryKey: ['club'],
    queryFn: () => getJson(ClubSchema, ROUTES.club),
    staleTime: Infinity,
  });

export const useSites = () =>
  useQuery({
    queryKey: ['sites'],
    queryFn: () => getJson(SiteListSchema, ROUTES.sites),
    staleTime: Infinity,
  });

export const useEquipmentTypes = () =>
  useQuery({
    queryKey: ['equipment-types'],
    queryFn: () => getJson(EquipmentTypeListSchema, ROUTES.equipmentTypes),
    staleTime: Infinity,
  });

/** Le site et la catégorie choisis sur l'accueil, communs aux deux onglets (TDB-01). */
export interface DashboardScope {
  readonly siteId?: string | undefined;
  readonly categoryId?: string | undefined;
}

/** TDB-01 : les indicateurs. Toujours relus : chaque opération les change. */
export const dashboardSummaryQuery = (scope: DashboardScope) =>
  queryOptions({
    queryKey: ['dashboard', 'summary', scope],
    queryFn: () => getJson(DashboardSummarySchema, ROUTES.dashboardSummary, { ...scope }),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/**
 * Demande du 06/12 (H111) : les quantités réservées sur les 30 prochains jours, par sortie, type
 * et site, au-dessus de l'inventaire filtré sur « Réservé ». Toujours relues.
 */
export const reservedQuantitiesQuery = (scope: {
  readonly siteId?: readonly string[] | undefined;
  readonly categoryId?: string | undefined;
  readonly typeId?: readonly string[] | undefined;
}) =>
  queryOptions({
    queryKey: ['dashboard', 'reserved', scope],
    queryFn: () => getJson(ReservedQuantitiesSchema, ROUTES.reservedQuantities, { ...scope }),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/** TDB-01 : les alertes présentes, triées par gravité. Toujours relues. */
export const alertsQuery = (scope: DashboardScope) =>
  queryOptions({
    queryKey: ['dashboard', 'alerts', scope],
    queryFn: () => getJson(AlertsResponseSchema, ROUTES.alerts, { ...scope }),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/** Les filtres de l'inventaire, tels que l'API les reçoit. */
/** Les filtres de la liste ; les alertes peuvent être plusieurs. */
/** Les filtres d'une liste, en lecture seule ; plusieurs valeurs par filtre (H101). */
type ReadonlyLists<T> = {
  readonly [K in keyof T]: T[K] extends (infer U)[] | undefined ? readonly U[] : T[K];
};
export type EquipmentListParams = ReadonlyLists<Omit<EquipmentListQuery, 'cursor' | 'limit'>>;

/** [HYPOTHÈSE H28] 50 lignes par page, la valeur par défaut du contrat v0. */
const INVENTORY_PAGE_SIZE = 50;

/** INV-01 : l'inventaire filtré, page par page. Toujours relu : l'état d'un équipement change. */
export const equipmentListQuery = (params: EquipmentListParams) =>
  infiniteQueryOptions({
    queryKey: ['equipment', 'list', params],
    queryFn: ({ pageParam }) =>
      getJson(EquipmentPageSchema, ROUTES.equipmentList, {
        ...params,
        limit: String(INVENTORY_PAGE_SIZE),
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

const HISTORY_PAGE_SIZE = 50;

/**
 * OPS-12 et l'onglet Historique (H106) : le journal d'un équipement, le plus récent d'abord, page
 * par page ; `types` garde ceux d'une puce. Toujours relu : chaque opération y ajoute ses lignes.
 * Sous la clé de l'équipement, que chaque écriture relit.
 */
export const equipmentEventsQuery = (
  equipmentId: string,
  types: readonly EventType[] | undefined,
  pageSize = HISTORY_PAGE_SIZE,
) =>
  infiniteQueryOptions({
    queryKey: ['equipment', equipmentId, 'events', types ?? 'all', pageSize],
    queryFn: ({ pageParam }) =>
      getJson(EventPageSchema, route(ROUTES.equipmentEvents, { id: equipmentId }), {
        eventType: types,
        limit: String(pageSize),
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 0,
  });

/** Un contrôle enregistré, ouvert depuis l'historique (H107). */
export const inspectionQuery = (id: string) =>
  queryOptions({
    queryKey: ['inspections', id],
    queryFn: () => getJson(InspectionDetailSchema, route(ROUTES.inspection, { id })),
  });

/** Le nombre d'équipements que donneraient ces filtres, avant de les appliquer. */
export const equipmentCountQuery = (params: EquipmentListParams) =>
  queryOptions({
    queryKey: ['equipment', 'count', params],
    queryFn: () => getJson(EquipmentPageSchema, ROUTES.equipmentList, { ...params, limit: '1' }),
    select: (page) => page.total,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/** INV-03 : le catalogue des modèles. Il se complète sur téléphone (décision du club du 06/12). */
export const useModels = () =>
  useQuery({
    queryKey: ['models'],
    queryFn: () => getJson(ModelListSchema, ROUTES.models),
    staleTime: Infinity,
  });

/** POST /equipment (INV-03). */
export const createEquipment = (body: EquipmentCreate, idempotencyKey: string) =>
  postJson(EquipmentCreatedSchema, ROUTES.equipmentList, body, idempotencyKey);

/** POST /equipment/batch (décision du 12/12, « Quantité à la création ») : 2 à 50 unités. */
export const createEquipmentBatch = (body: EquipmentBatchCreate, idempotencyKey: string) =>
  postJson(EquipmentBatchCreatedSchema, ROUTES.equipmentBatch, body, idempotencyKey);

/** POST /models (INV-03, décision du club du 06/12) : un modèle absent du catalogue. */
export const createModel = (body: ModelCreate, idempotencyKey: string) =>
  postJson(ModelCreatedSchema, ROUTES.models, body, idempotencyKey);

/** POST /equipment-types (INV-03, décision du club du 06/12) : un type absent. */
export const createEquipmentType = (body: EquipmentTypeCreate, idempotencyKey: string) =>
  postJson(EquipmentTypeCreatedSchema, ROUTES.equipmentTypes, body, idempotencyKey);

/** PATCH /equipment-types/{id} (demande du 07/12) : une liste existante pour un type EPI. */
export const chooseTypeChecklist = (
  id: string,
  body: EquipmentTypeChecklist,
  idempotencyKey: string,
) =>
  patchJson(EquipmentTypeUpdatedSchema, route(ROUTES.equipmentType, { id }), body, idempotencyKey);

/** Les catégories, pour un type nouveau. */
export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => getJson(CategoryListSchema, ROUTES.categories),
    staleTime: Infinity,
  });

/** Les listes de contrôle existantes, pour un type nouveau. */
export const useInspectionTemplates = () =>
  useQuery({
    queryKey: ['inspection-templates'],
    queryFn: () => getJson(InspectionTemplateListSchema, ROUTES.inspectionTemplates),
    staleTime: Infinity,
  });

/** PATCH /equipment/{id} (demande du club du 06/12) : compléter une fiche « À compléter ». */
export const updateEquipment = (id: string, body: EquipmentUpdate, idempotencyKey: string) =>
  patchJson(EquipmentUpdatedSchema, route(ROUTES.equipment, { id }), body, idempotencyKey);

/**
 * POST /equipment-types/{id}/lifespan-rule (décision du 16/12, [HYPOTHÈSE H217]) : la durée de vie
 * d'un type EPI créé sur téléphone.
 */
export const setTypeLifespan = (id: string, body: TypeLifespanCreate, idempotencyKey: string) =>
  postJson(
    TypeLifespanCreatedSchema,
    route(ROUTES.equipmentTypeLifespan, { id }),
    body,
    idempotencyKey,
  );

/** POST /disposals ([PROPOSITION du 07/12]) : proposer le rebut d'un équipement en Fin de vie. */
export const proposeDisposal = (body: DisposalProposal, idempotencyKey: string) =>
  postJson(DisposalDecidedSchema, ROUTES.disposals, body, idempotencyKey);

// --- Section 11 : l'adhérent, l'inscription, la licence et la cotisation, P11 -------------------

/** « Mon compte » : ses réservations et leur état, ses emprunts en cours et passés. Toujours relu. */
export const myAccountQuery = () =>
  queryOptions({
    queryKey: ['me', 'account'],
    queryFn: () => getJson(MyAccountSchema, ROUTES.myAccount),
    staleTime: 0,
  });

/** P11, étape 3 : le réservable en perso sur un site qui prête et une période (RM-17, RM-27). */
export const personalAvailabilityQuery = (
  startOn: string,
  endOn: string,
  siteIds: readonly string[],
) =>
  queryOptions({
    queryKey: ['availability', 'personal', startOn, endOn, siteIds],
    queryFn: () =>
      getJson(PersonalAvailabilitySchema, ROUTES.personalAvailability, {
        startOn,
        endOn,
        siteIds,
      }),
    staleTime: 0,
  });

/** POST /personal-reservations (P11, étape 4). */
export const requestPersonalReservation = (body: PersonalReservationCreate, key: string) =>
  postJson(PersonalReservationCreatedSchema, ROUTES.personalReservations, body, key);

/** P11, étape 5 : les demandes à accepter (`reservation.approve`). Toujours relue. */
export const reservationRequestsQuery = () =>
  queryOptions({
    queryKey: ['personal-reservations'],
    queryFn: () => getJson(ReservationRequestsSchema, ROUTES.personalReservations),
    staleTime: 0,
  });

/** Q78 : la fiche d'une sortie perso, ouverte depuis l'onglet Sorties. Toujours relue. */
export const personalReservationQuery = (id: string) =>
  queryOptions({
    queryKey: ['personal-reservations', id],
    queryFn: () => getJson(PersonalReservationSchema, route(ROUTES.personalReservation, { id })),
    staleTime: 0,
  });

/** POST /personal-reservations/{id}/decision : accepter avec le lieu d'emprunt, ou refuser. */
export const decidePersonalReservation = (id: string, body: ReservationDecision, key: string) =>
  postJson(ReservationDecidedSchema, route(ROUTES.personalReservationDecision, { id }), body, key);

/** POST /personal-reservations/{id}/cancellation (Q73) : annuler, avec un motif s'il le faut. */
export const cancelPersonalReservation = (id: string, body: ReservationCancellation, key: string) =>
  postJson(
    ReservationCancelledSchema,
    route(ROUTES.personalReservationCancellation, { id }),
    body,
    key,
  );

/** Les adhérents et leur situation de l'exercice (`membership.write` ou `users.manage`). */
export const membersQuery = () =>
  queryOptions({
    queryKey: ['members'],
    queryFn: () => getJson(MembersSchema, ROUTES.members),
    staleTime: 0,
  });

/** Décision du 08/12 : l'historique d'emprunt d'un emprunteur (`borrower.read`, H172). */
export const borrowerLoansQuery = (borrowerId: string) =>
  queryOptions({
    queryKey: ['members', borrowerId, 'loans'],
    queryFn: () => getJson(BorrowerLoansSchema, route(ROUTES.borrowerLoans, { id: borrowerId })),
    staleTime: 0,
  });

/** POST /borrowers/{id}/membership-payments : la licence ou la cotisation payée (H160). */
export const recordMembershipPayment = (
  borrowerId: string,
  body: MembershipPaymentCreate,
  key: string,
) =>
  postJson(
    MembershipPaymentRecordedSchema,
    route(ROUTES.membershipPayments, { id: borrowerId }),
    body,
    key,
  );

/** POST /invitations (`users.manage`). */
export const inviteMember = (body: InvitationCreate, key: string) =>
  postJson(InvitationCreatedSchema, ROUTES.invitations, body, key);

/** L'invitation ouverte depuis son lien, sans compte. */
export const invitationQuery = (token: string) =>
  queryOptions({
    queryKey: ['invitations', token],
    queryFn: () => getJson(InvitationSchema, route(ROUTES.invitation, { token })),
    staleTime: 0,
  });

/** POST /invitations/{token}/acceptance : l'adhérent s'inscrit. */
export const acceptInvitation = (token: string, body: InvitationAcceptance, key: string) =>
  postJson(InvitationAcceptedSchema, route(ROUTES.invitationAcceptance, { token }), body, key);

/** La liste des diplômes du club ([HYPOTHÈSE H158] : un jeu fictif court). */
export const useQualificationTypes = () =>
  useQuery({
    queryKey: ['qualification-types'],
    queryFn: () => getJson(QualificationTypeListSchema, ROUTES.qualificationTypes),
    staleTime: Infinity,
  });
