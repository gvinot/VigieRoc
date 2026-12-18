/**
 * L'API simulée (D-01) : le jeu fictif en mémoire, lu à travers les règles de packages/domain.
 * Le frontend lui parle comme à la vraie API ; seul l'enregistrement est simulé.
 *
 * Les services de la vraie API (NestJS) suivront la même logique : ces fonctions sont la référence
 * de ce que chaque route renvoie. Une écriture vérifie tout avant d'écrire, puis change l'état
 * courant et ajoute ses événements au journal ensemble (D-09) : un refus n'écrit rien.
 */
import type {
  Basket,
  BasketAdd,
  BasketAdded,
  MovementCreate,
  MovementRecorded,
  MaintenanceReturned,
  Photo,
  PhotoMimeType,
  PhotoUpload,
  PhotoUploadRequest,
  PhotosAttach,
  ActionCode,
  AlertsResponse,
  Anomalies,
  AnomalyDecided,
  AnomalyReport,
  AnomalyReported,
  AnomalyDecisionRequest,
  AnomalyDetail,
  AnomalySummary,
  Availability,
  AvailabilityItem,
  AvailabilityQuery,
  BorrowerSearchQuery,
  BorrowerSearchResult,
  EmailPreview,
  DashboardSummary,
  Disposal,
  DisposalApproval,
  DisposalCancellation,
  DisposalDecided,
  DisposalDetail,
  Disposals,
  EquipmentBatchCreate,
  EquipmentBatchCreated,
  EquipmentUpdate,
  EquipmentUpdated,
  TypeLifespanCreate,
  TypeLifespanCreated,
  EquipmentCreate,
  EquipmentCreated,
  EquipmentDetail,
  EquipmentType,
  EquipmentTypeCreate,
  EquipmentTypeCreated,
  EquipmentTypeChecklist,
  EquipmentTypeUpdated,
  DisposalProposal,
  ModelCreate,
  ModelCreated,
  EquipmentListQuery,
  EquipmentSummary,
  EventDto,
  HandoverPreview,
  HandoverPreviewRequest,
  InspectionCreate,
  InspectionDetail,
  InspectionDueItem,
  InspectionPoint,
  InspectionPreview,
  InspectionPreviewRequest,
  InspectionRecorded,
  InspectionTemplate,
  InspectionTemplateItem,
  InspectionsDue,
  LoanCreated,
  Model,
  LoanRefusedProblem,
  LoanWarning,
  Me,
  NewBorrower,
  NeighborsQuery,
  NeighborsResponse,
  OfficialLoanCreate,
  OfficialLoanCreated,
  Outing,
  OutingApproval,
  OutingCreate,
  OutingHandover,
  Outings,
  ParticipationCreate,
  ParticipationDto,
  PersonalLoanCreate,
  LoanPreview,
  LoanPreviewRequest,
  Place,
  ReservationCreate,
  ReservationCreated,
  ReservedQuantities,
  ReservedQuantitiesQuery,
  ReservedQuantityLine,
  ReturnAnomaly,
  ReturnProblem,
  ReturnCreate,
  ReturnItem,
  ReturnLoan,
  ReturnPreview,
  ReturnPreviewRequest,
  ReturnRecorded,
  ReturnRefusal,
  ReturnWarning,
  LabelMissingDeclared,
  LabelPrinted,
  LabelPrintRequest,
  LabelScanned,
  LabelScanRequest,
  BorrowerSummary,
  Invitation,
  InvitationAccepted,
  InvitationAcceptance,
  InvitationCreate,
  InvitationCreated,
  Member,
  Members,
  Membership,
  MembershipPaymentCreate,
  MembershipPaymentRecorded,
  MyAccount,
  BorrowerLoan,
  BorrowerLoans,
  PersonalAvailability,
  PersonalAvailabilityQuery,
  PersonalReservation,
  PersonalReservationCreate,
  PersonalReservationCreated,
  QualificationType,
  ReservationCancellation,
  ReservationCancelled,
  ReservationDecided,
  ReservationDecision,
  ReservationRequest,
  ReservationRequests,
  TaskCountsDto,
} from '@app/contracts';
import {
  ALERT_SEVERITY,
  DECISION_OUTCOMES,
  DECISION_PERMISSION,
  DEFAULT_ALERT_HORIZONS,
  EVENT_TYPES,
  ROLE_PERMISSIONS,
  anomalyConditionRefusal,
  decisionConditionPrefill,
  anomalyImmobilizes,
  type ReportRefusal,
  addDays,
  availableQuantity,
  backFromMaintenance,
  checklistGaps,
  handoverProgress,
  isLoanModeCompatible,
  missingQuantity,
  outingRefusal,
  reservationsAtRisk,
  periodsOverlap,
  reservedQuantity,
  combineEndOfLife,
  compareDates,
  computeEndOfLife,
  creationDateRefusal,
  disposalTransition,
  dueOnRefusal,
  allowedPhysicalConditions,
  inspectionDateRefusal,
  obsolescenceGroup,
  sortInventory,
  maintenanceRefusal,
  replacementRefusal,
  returnToServiceRefusal,
  decisionRefusal,
  hasToApproveFilter,
  isToApprove,
  outingState,
  taskCounts,
  decidesAnomalies,
  basketActions,
  moveRefusal,
  remainingInBasket,
  type BasketAction,
  type MoveState,
  isLoanSort,
  type OutingLoan,
  isFirmReservation,
  pendingCoverage,
  proposedAllocation,
  acceptedLinesRefusal,
  allocationRefusal,
  declinedLines,
  matchesSearch,
  movesBeforeHandover,
  cancellationEmailRecipient,
  cancellationRefusal,
  type PendingCoverage,
  type PendingRequest,
  possibleDecisions,
  type DecisionRefusal,
  type DecisionState,
  setStatusAfterReplacement,
  statusAfterDisposalCancellation,
  firstUseOnCreation,
  initialSafetyStatus,
  modelOutingMarginDays,
  nextInternalCode,
  ppeChecklistMissing,
  effectiveSafetyStatus,
  END_OF_LIFE_LIFTED_REASON,
  safetyStatusAfterDateChange,
  serialDuplicate,
  typeCodeRefusal,
  effectiveLoanMode,
  effectivePermissions,
  inspectionDueStatus,
  equipmentAlerts,
  evaluateVerdict,
  findNeighbors,
  listNeighbors,
  appliedChecklist,
  componentStatusAfterInspection,
  inspectionKind,
  inspectionRefusal,
  inspectionResult,
  isQualifiedOn,
  loanAlerts,
  labelStateOf,
  labelTransition,
  matchesInventoryFilter,
  nextInspectionDue,
  normalizeTypedCode,
  participationFiscalYear,
  placeColor,
  planReturn,
  reportPermissions,
  reportRefusal,
  safetyStatusAfterAnomaly,
  safetyStatusAfterInspection,
  selectLifespanRules,
  creationQuantityRefusal,
  lifespanToChoose,
  modelChangeRefusal,
  referenceLifespan,
  noticeLifespanDurations,
  typeLifespanRefusal,
  typeLifespanRules,
  type ReferenceLifespan,
  sortAlerts,
  type AccessMode,
  type AlertSettings,
  type AlertType,
  type AnomalySeverity,
  type EndOfLife,
  type EquipmentState,
  type EventType,
  type InventoryFilter,
  type IsoDate,
  type LabelState,
  type LoanKind,
  type LoanMode,
  type OutingRefusal,
  type Period,
  type Permission,
  type ReservationClaim,
  type EffectiveSafetyStatus,
  type Verdict,
  seesDisposalQueue,
  seesInspectionQueue,
  hasMemberInterface,
  hasReserveEntry,
  contributionRefusal,
  personalLoanRefusal,
  isRequestExpired,
  personalOccupiedPeriod,
  personalRequestRefusal,
  requestExpiresOn,
  reservableVerdictDate,
  reservationEligibility,
  typeMarginDays,
  type ReservationEventType,
  type ReservationRefusal,
} from '@app/domain';
import {
  buildDemoDataset,
  uuidv7,
  type AnomalyRow,
  type BorrowerRow,
  type DemoDataset,
  type DisposalRow,
  type EquipmentRow,
  type EquipmentTypeRow,
  type EventRow,
  type InspectionRow,
  type InspectionTemplateRow,
  type LifespanRuleRow,
  type LicenceRow,
  type LoanRow,
  type ReservationEventRow,
  type ManufacturerRow,
  type ModelRow,
  type OutingRow,
  type ParticipationRow,
  type PhysicalIdentifierRow,
  type ReservationRow,
  type UserRow,
} from '@app/fixtures';
import { formatDate, placeLabel } from '../format';
import { eventSummary, type JournalContext } from './journal';

export class NotFoundError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class InvalidRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ForbiddenError extends Error {
  constructor(
    readonly permission: Permission,
    /** Code métier du refus : auth.forbidden, ou plus précis, comme inspection.not_qualified. */
    readonly code: string = 'auth.forbidden',
    message = `Permission requise : ${permission}`,
  ) {
    super(message);
  }
}

/** Une règle métier refuse l'opération (422), ou elle est déjà enregistrée (409). */
export class RefusedError extends Error {
  constructor(
    readonly status: 409 | 422,
    readonly code: string,
    message: string,
    /** Membres d'extension du problem+json, par exemple les lignes refusées d'un emprunt. */
    readonly extensions: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
  }
}

/** Les tables que les écritures complètent : des copies, propres à cette instance. */
type StoreData = Omit<
  DemoDataset,
  | 'borrowers'
  | 'participations'
  | 'loans'
  | 'inspections'
  | 'anomalies'
  | 'disposals'
  | 'events'
  | 'equipment'
  | 'outings'
  | 'reservations'
  | 'physicalIdentifiers'
  | 'types'
  | 'models'
  | 'manufacturers'
  | 'users'
  | 'licences'
  | 'lifespanRules'
> & {
  /** Décision du 16/12 ([HYPOTHÈSE H217]) : un type créé sur téléphone reçoit sa durée de vie. */
  lifespanRules: LifespanRuleRow[];
  /** Section 11 : un compte se crée sur invitation ; une licence se saisit. */
  users: UserRow[];
  licences: LicenceRow[];
  /** [HYPOTHÈSE H165] Le journal des réservations, sans équipement. */
  reservationEvents: ReservationEventRow[];
  /** Section 11 : les invitations (phase C, `users.invited_at`, `invited_by`, `activated_at`). */
  invitations: InvitationRow[];
  /** Décision du 12/12 : le panier de chaque utilisateur, gardé par l'API (H200). */
  baskets: BasketRow[];
  /** Décision du club du 06/12 : un type et un modèle se créent aussi sur téléphone. */
  types: EquipmentTypeRow[];
  models: ModelRow[];
  manufacturers: ManufacturerRow[];
  equipment: EquipmentRow[];
  physicalIdentifiers: PhysicalIdentifierRow[];
  borrowers: BorrowerRow[];
  participations: ParticipationRow[];
  loans: LoanRow[];
  inspections: InspectionRow[];
  anomalies: AnomalyRow[];
  disposals: DisposalRow[];
  events: EventRow[];
  outings: OutingRow[];
  reservations: ReservationRow[];
};

function storeData(today: IsoDate): StoreData {
  const d = buildDemoDataset(today);
  return {
    ...d,
    borrowers: [...d.borrowers],
    participations: [...d.participations],
    loans: [...d.loans],
    inspections: [...d.inspections],
    anomalies: [...d.anomalies],
    disposals: [...d.disposals],
    events: [...d.events],
    outings: [...d.outings],
    reservations: [...d.reservations],
    types: [...d.types],
    models: [...d.models],
    manufacturers: [...d.manufacturers],
    equipment: [...d.equipment],
    physicalIdentifiers: d.physicalIdentifiers.map((p) => ({ ...p })),
    users: [...d.users],
    licences: [...d.licences],
    lifespanRules: [...d.lifespanRules],
    reservationEvents: [],
    invitations: [],
    baskets: [],
  };
}

/**
 * Décision du 12/12 (« Panier ») : un équipement dans le panier d'un utilisateur, dans l'ordre où
 * il y est entré. [HYPOTHÈSE H200] Phase C, à ajouter : une table `basket_items` (`user_id`,
 * `equipment_id`, `added_at`), propre à chaque compte, qui se retrouve sur un autre téléphone.
 */
interface BasketRow {
  readonly userId: string;
  readonly equipmentId: string;
  readonly addedAt: string;
}

/**
 * Une invitation à créer son compte (section 11). Phase C : `users.invited_at`, `invited_by` et
 * `activated_at` ; le prototype la garde à part tant que le compte n'existe pas (H159).
 */
interface InvitationRow {
  readonly id: string;
  /** Le jeton du lien d'inscription. */
  readonly token: string;
  readonly email: string;
  readonly borrowerId?: string;
  readonly invitedBy: string;
  readonly invitedAt: string;
  readonly acceptedAt?: string;
  readonly userId?: string;
}

/**
 * Un email rangé dans la boîte d'envoi. Rien ne part : le prototype en montre l'aperçu (phase B,
 * section 9). Il sert au prêt (le matériel emprunté) et au retour (les manquants seulement).
 */
export interface OutboxMessage extends EmailPreview {
  readonly id: string;
  readonly queuedAt: string;
  /** Les emprunts dont parle le message : un au prêt, un ou plusieurs au retour. */
  readonly loanIds: readonly string[];
  /** La réservation perso dont parle le message (section 11). */
  readonly reservationId?: string;
}

/** Phase C, table `documents`, nature photo : rattachée à un emprunt ou à une anomalie (D-23). */
interface PhotoRow {
  readonly id: string;
  readonly storageKey: string;
  readonly name: string;
  readonly mimeType: PhotoMimeType;
  readonly size: number;
  /** D-23 : un seul objet de rattachement, l'emprunt, l'anomalie ou le contrôle. */
  readonly loanId?: string;
  readonly anomalyId?: string;
  readonly inspectionId?: string;
  /** Décision du 05/12 : la photo d'un point non conforme, jointe au contrôle avec les autres. */
  readonly inspectionPointOrder?: number;
  readonly createdBy: string;
  readonly createdAt: string;
}

/** Un objet du stockage simulé : autorisé par l'API, puis envoyé par le téléphone. */
interface StoredObject {
  readonly name: string;
  readonly mimeType: PhotoMimeType;
  readonly size: number;
  readonly authorizedFor: string;
  body?: ArrayBuffer;
}

/** L'adresse du stockage simulé, hors de l'API (phase D : stockage objet, adresses signées). */
export const STORAGE_PREFIX = '/stockage';

/** Une réponse d'écriture réussie, gardée sous sa clé d'idempotence. */
/** Un point de la liste appliquée, avec le composant qu'il vise (P7, étape 5). */
interface ChecklistPoint {
  readonly order: number;
  readonly label: string;
  readonly component?: EquipmentRow;
}

interface Reply {
  readonly operation: string;
  readonly fingerprint: string;
  readonly userId: string;
  readonly result: unknown;
}

/** L'état complet de la démonstration, gardé dans le navigateur (voir `MockStore.snapshot`). */
export interface StoreSnapshot {
  readonly data: StoreData;
  readonly currentUserId: string;
  readonly replies: readonly (readonly [string, Reply])[];
  readonly messages: OutboxMessage[];
  readonly photoRows: PhotoRow[];
  readonly storage: readonly (readonly [string, StoredObject])[];
}

/** Filtres communs au tableau de bord et aux alertes. */
interface ScopeFilter {
  siteId?: string | undefined;
  categoryId?: string | undefined;
}

export class MockStore {
  private data: StoreData;
  private currentUserId: string;
  private readonly replies = new Map<string, Reply>();
  private messages: OutboxMessage[] = [];
  /** Phase C, table `documents` : les photos enregistrées, chacune rattachée à un seul objet. */
  private photoRows: PhotoRow[] = [];
  /** Le stockage simulé (section 9) : ce que le téléphone y a envoyé, perdu à la réinitialisation. */
  private readonly storage = new Map<string, StoredObject>();

  /**
   * @param today date du jour passée aux règles du domaine.
   * @param clock instant d'enregistrement des événements ; fixé dans les tests.
   */
  constructor(
    private today: IsoDate,
    private readonly clock: () => Date = () => new Date(),
  ) {
    this.data = storeData(today);
    this.currentUserId = this.defaultUser().id;
  }

  /** Bouton de réinitialisation de la démonstration (phase B section 9). */
  reset(today: IsoDate = this.today): void {
    this.today = today;
    this.data = storeData(today);
    this.currentUserId = this.defaultUser().id;
    this.replies.clear();
    this.messages = [];
    this.photoRows = [];
    this.storage.clear();
  }

  /**
   * L'état de la démonstration, à garder dans le navigateur (section 9, Q57) : des objets simples,
   * que le clonage structuré d'IndexedDB copie tels quels, photos comprises. La date du jour n'en
   * fait pas partie : les règles lisent toujours le jour réel (H74).
   */
  snapshot(): StoreSnapshot {
    return {
      data: this.data,
      currentUserId: this.currentUserId,
      replies: [...this.replies],
      messages: this.messages,
      photoRows: this.photoRows,
      storage: [...this.storage],
    };
  }

  /** Reprend un état gardé. Tout est vérifié avant d'écrire : un état illisible ne change rien. */
  restore(snapshot: StoreSnapshot): void {
    const { data, currentUserId, replies, messages, photoRows, storage } = snapshot;
    const tables = [
      data.equipment,
      data.borrowers,
      data.participations,
      data.loans,
      data.inspections,
      data.anomalies,
      data.disposals,
      data.events,
      data.outings,
      data.reservations,
      data.users,
      data.types,
      data.models,
      data.manufacturers,
      data.licences,
      data.reservationEvents,
      data.invitations,
      data.baskets,
      data.lifespanRules,
    ];
    if (!tables.every(Array.isArray) || typeof currentUserId !== 'string') {
      throw new Error('État de la démonstration illisible');
    }
    const restoredReplies = new Map(replies);
    const restoredStorage = new Map(storage);
    if (![messages, photoRows].every(Array.isArray)) {
      throw new Error('État de la démonstration illisible');
    }
    this.data = data;
    this.currentUserId = currentUserId;
    this.replies.clear();
    for (const [key, reply] of restoredReplies) this.replies.set(key, reply);
    this.messages = messages;
    this.photoRows = photoRows;
    this.storage.clear();
    for (const [key, object] of restoredStorage) this.storage.set(key, object);
  }

  /** La boîte d'envoi de la démonstration, du plus ancien au plus récent. */
  get outbox(): readonly OutboxMessage[] {
    return this.messages;
  }

  get dataset(): DemoDataset {
    return this.data;
  }

  private defaultUser(): UserRow {
    const user = this.data.users[0];
    if (!user) throw new Error('Aucun utilisateur dans le jeu fictif');
    return user;
  }

  // --- Utilisateur et droits -------------------------------------------------------------

  get user(): UserRow {
    return this.data.users.find((u) => u.id === this.currentUserId) ?? this.defaultUser();
  }

  setUser(userId: string): void {
    if (!this.data.users.some((u) => u.id === userId)) {
      throw new NotFoundError('demo.unknown_profile', 'Profil de démonstration inconnu');
    }
    this.currentUserId = userId;
  }

  permissions(): Set<Permission> {
    return effectivePermissions(this.user.roles, this.user.qualifications, this.today);
  }

  can(permission: Permission): boolean {
    return this.permissions().has(permission);
  }

  me(): Me {
    const u = this.user;
    return {
      id: u.id,
      displayName: u.displayName,
      roles: [...u.roles],
      permissions: [...this.permissions()],
      ppeQualified: isQualifiedOn(u.qualifications, this.today),
      disposalQueue: seesDisposalQueue(this.permissions()),
      memberInterface: hasMemberInterface(u.roles),
      reserveEntry: hasReserveEntry(
        u.roles,
        this.borrowerOfUser(u.id)?.adultConfirmedOn !== undefined,
      ),
      inspectionQueue: seesInspectionQueue(u.roles, u.qualifications, this.today),
      basketActions: this.basketActionsOf(),
      ...this.linkedBorrowerOf(u),
    };
  }

  /** Décision du 12/12 : les actions groupées du panier, « Contrôler » avec l'habilitation. */
  private basketActionsOf(): BasketAction[] {
    return basketActions(
      [...this.permissions()],
      isQualifiedOn(this.user.qualifications, this.today),
    );
  }

  private linkedBorrowerOf(u: UserRow): { borrowerId?: string } {
    const b = this.borrowerOfUser(u.id);
    return b ? { borrowerId: b.id } : {};
  }

  profiles() {
    return this.data.users.map((u) => ({
      id: u.id,
      displayName: u.displayName,
      roles: [...u.roles],
      ppeQualified: isQualifiedOn(u.qualifications, this.today),
      description: u.demoDescription,
    }));
  }

  // --- Accès aux lignes ------------------------------------------------------------------

  private get alertSettings(): AlertSettings {
    const s = this.data.settings;
    return {
      ...DEFAULT_ALERT_HORIZONS,
      inspectionSoonDays: s.inspectionSoonDays,
      obsolescenceN1Months: s.obsolescenceN1Months,
      obsolescenceN2Months: s.obsolescenceN2Months,
      longLoanDays: s.longLoanDays,
    };
  }

  equipmentById(id: string): EquipmentRow {
    const eq = this.data.equipment.find((e) => e.id === id);
    if (!eq) throw new NotFoundError('equipment.not_found', `Aucun équipement ${id}`);
    return eq;
  }

  /**
   * RM-28, modifiée par la [PROPOSITION du 07/12, à valider] : la modalité de l'équipement, sinon
   * celle de son modèle, sinon celle de son type.
   */
  private loanModeOf(eq: EquipmentRow): LoanMode {
    return effectiveLoanMode(
      this.typeOf(eq).loanMode,
      this.modelOf(eq).loanModeOverride,
      eq.loanModeOverride,
    );
  }

  /** Ce que donne « comme le modèle » : la modalité du modèle, sinon celle du type. */
  private modelLoanModeOf(eq: EquipmentRow): LoanMode {
    return effectiveLoanMode(this.typeOf(eq).loanMode, this.modelOf(eq).loanModeOverride);
  }

  private modelOf(eq: EquipmentRow) {
    const model = this.data.models.find((m) => m.id === eq.modelId);
    if (!model) throw new Error(`Modèle inconnu : ${eq.internalCode}`);
    return model;
  }

  private typeOf(eq: EquipmentRow) {
    const typeId = this.modelOf(eq).typeId;
    const type = this.data.types.find((t) => t.id === typeId);
    if (!type) throw new Error(`Type inconnu : ${eq.internalCode}`);
    return type;
  }

  private siteName(siteId: string): string {
    return this.data.sites.find((s) => s.id === siteId)?.name ?? '';
  }

  /** La couleur d'un lieu (H39) : celle de l'emplacement, sinon celle du site. */
  private placeColorOf(siteId: string, locationId: string | undefined) {
    const color = placeColor({
      site: this.data.sites.find((s) => s.id === siteId),
      location: this.data.locations.find((l) => l.id === locationId),
    });
    return color ? { placeColor: color } : {};
  }

  private componentsOf(eq: EquipmentRow): EquipmentRow[] {
    return this.data.equipment.filter((c) => c.parentEquipmentId === eq.id);
  }

  private openLoanOf(eq: EquipmentRow) {
    return this.data.loans.find(
      (l) =>
        l.status === 'open' &&
        l.lines.some((x) => x.equipmentId === eq.id && x.returnedOn === undefined),
    );
  }

  /**
   * Une personne, telle qu'une trace la montre. Section 11 ([HYPOTHÈSE H157]) : sans
   * `borrower.read`, un adhérent ne voit aucune donnée d'un autre adhérent ; l'auteur qui n'a que
   * le rôle Adhérent s'affiche « Adhérent ». Les bénévoles gardent leur nom, comme avant.
   */
  private person(userId: string | undefined) {
    const u = this.data.users.find((x) => x.id === userId);
    if (!u) return undefined;
    const hidden =
      u.id !== this.currentUserId && hasMemberInterface(u.roles) && !this.can('borrower.read');
    return { id: u.id, displayName: hidden ? 'Adhérent' : u.displayName };
  }

  // --- Verdicts et alertes ---------------------------------------------------------------

  /** L'état d'un équipement tel que packages/domain l'attend. */
  stateOf(eq: EquipmentRow): EquipmentState {
    const type = this.typeOf(eq);
    const parent = eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : undefined;
    const components = this.componentsOf(eq);
    const site = this.data.sites.find((x) => x.id === eq.siteId);
    return {
      code: eq.internalCode,
      safety: {
        recordedStatus: eq.safetyStatus,
        inspectionRequired: type.inspectionTemplateId !== undefined,
        ...(eq.nextInspectionDueOn ? { nextInspectionDueOn: eq.nextInspectionDueOn } : {}),
      },
      endOfLife: eq.endOfLife,
      availability: eq.availability,
      loanEnabled: eq.isLoanable,
      loanMode: this.loanModeOf(eq),
      ...(parent ? { parentCode: parent.internalCode } : {}),
      ...(components.length > 0 ? { components: components.map((c) => this.stateOf(c)) } : {}),
      // Décision du club du 06/12 (RM-03 restreint, H119).
      ...(site?.lendsEquipment === false ? { siteLends: false } : {}),
      // [PROPOSITION du 06/12, H118] Un type EPI sans liste : à compléter.
      ...(this.checklistMissingOf(type) ? { checklistMissing: true } : {}),
    };
  }

  /**
   * [PROPOSITION du 06/12, H118] Le type est un EPI sans liste de contrôle, et aucune liste ne le
   * vise comme composant d'un ensemble (le mousqueton et la sangle de la dégaine, H27).
   */
  private checklistMissingOf(type: EquipmentTypeRow): boolean {
    return ppeChecklistMissing({
      isPpe: type.isPpe,
      hasChecklist: type.inspectionTemplateId !== undefined,
      checkedWithSet: this.data.inspectionTemplates.some((t) =>
        t.items.some((i) => i.componentTypeId === type.id),
      ),
    });
  }

  verdictOf(eq: EquipmentRow, loanKind?: LoanKind): Verdict {
    return evaluateVerdict(this.stateOf(eq), this.today, {
      settings: { nearEndOfLifeDays: this.data.settings.nearEndOfLifeDays },
      ...(loanKind ? { loanKind } : {}),
    });
  }

  /**
   * [VALIDÉ le 07/12] Le statut de sécurité effectif, jamais plus permissif que le verdict : celui
   * que montrent la fiche, l'inventaire et son filtre Statut. Il n'est jamais enregistré.
   */
  safetyStatusOf(eq: EquipmentRow): EffectiveSafetyStatus {
    return effectiveSafetyStatus(this.stateOf(eq), this.today, {
      settings: { nearEndOfLifeDays: this.data.settings.nearEndOfLifeDays },
    });
  }

  private hasOpenAnomaly(eq: EquipmentRow): boolean {
    const ids = new Set([eq.id, ...this.componentsOf(eq).map((c) => c.id)]);
    return this.data.anomalies.some((a) => a.status === 'open' && ids.has(a.equipmentId));
  }

  /** Alertes de la phase B portées par un équipement : les siennes, son emprunt, ses anomalies. */
  alertsOf(eq: EquipmentRow, verdict: Verdict = this.verdictOf(eq)): AlertType[] {
    if (eq.safetyStatus === 'disposed') return [];
    const type = this.typeOf(eq);
    const alerts = equipmentAlerts(
      this.stateOf(eq),
      verdict,
      { lengthUnknown: type.tracksLength && eq.lengthM === undefined },
      this.today,
      this.alertSettings,
    );
    const loan = this.openLoanOf(eq);
    if (loan) alerts.push(...loanAlerts(loan, this.today, this.alertSettings));
    if (this.hasOpenAnomaly(eq)) alerts.push('open_anomaly');
    return sortAlerts([...new Set(alerts)]);
  }

  // --- Étiquettes (demande du 06/12, H102 à H105) ------------------------------------------

  /** Phase C, `physical_identifiers` : le QR actif de l'équipement, s'il en a un (RM-12). */
  private activeQrOf(eq: EquipmentRow): PhysicalIdentifierRow | undefined {
    return this.data.physicalIdentifiers.find(
      (p) => p.equipmentId === eq.id && p.removedAt === undefined,
    );
  }

  private labelStateOf(eq: EquipmentRow): LabelState {
    return labelStateOf(this.activeQrOf(eq));
  }

  /**
   * INV-07 : la planche part à l'impression ; ses équipements passent à « imprimée » (H103). Une
   * étiquette déjà active est retirée, motif « réimprimée » : la nouvelle n'est pas encore lue.
   * Q93, réponse du club du 18/12 [VALIDÉ le 18/12] : avec `label.print`, au lieu de
   * `equipment.write` ; l'encadrant l'a par défaut.
   */
  printLabels(input: LabelPrintRequest, key: string): LabelPrinted {
    return this.idempotent(key, 'label-prints', input, () => {
      this.require('label.print');
      const rows = input.codes.map((code) => {
        const eq = this.data.equipment.find((e) => e.internalCode === code);
        if (!eq) throw new NotFoundError('equipment.not_found', `Aucun équipement ${code}`);
        return eq;
      });
      const at = this.clock().toISOString();
      for (const eq of new Set(rows)) {
        const active = this.activeQrOf(eq);
        const next = labelTransition(labelStateOf(active), 'print');
        if (!('state' in next)) continue;
        if (active) {
          active.removedAt = at;
          active.removalReason = 'reprinted';
        }
        this.data.physicalIdentifiers.push({
          id: this.newId(),
          equipmentId: eq.id,
          kind: 'qr',
          value: eq.internalCode,
          createdAt: at,
          printedAt: at,
          printedBy: this.user.id,
        });
      }
      if (input.fromBasket) this.dropFromBasket(rows);
      return {
        items: rows.map((eq) => ({ code: eq.internalCode, labelState: this.labelStateOf(eq) })),
      };
    });
  }

  /**
   * Un code lu par la caméra, sur n'importe quel écran de scan (H103) : le premier confirme
   * l'étiquette. Sans QR actif, l'étiquette lue en devient un, confirmé. Rien d'autre ne change.
   */
  scanLabel(input: LabelScanRequest): LabelScanned {
    this.require('equipment.read');
    const code = normalizeTypedCode(input.value);
    if (!code) {
      throw new InvalidRequestError(
        'scan.invalid_code',
        `« ${input.value} » n'est pas un identifiant du club`,
      );
    }
    const eq = this.data.equipment.find((e) => e.internalCode === code);
    if (!eq)
      throw new NotFoundError('scan.unknown_code', `Aucun équipement ${code} dans l'inventaire`);
    const active = this.activeQrOf(eq);
    const before = labelStateOf(active);
    const next = labelTransition(before, 'camera_scan');
    const confirmed = 'state' in next && next.state === 'confirmed' && before !== 'confirmed';
    if (confirmed) {
      const at = this.clock().toISOString();
      if (active) {
        active.confirmedAt = at;
        active.confirmedBy = this.user.id;
      } else {
        this.data.physicalIdentifiers.push({
          id: this.newId(),
          equipmentId: eq.id,
          kind: 'qr',
          value: eq.internalCode,
          createdAt: at,
          confirmedAt: at,
          confirmedBy: this.user.id,
        });
      }
    }
    return { code: eq.internalCode, labelState: this.labelStateOf(eq), confirmed };
  }

  /**
   * « Étiquette manquante », depuis la fiche (H104) : le QR actif est retiré, motif « étiquette
   * manquante », et l'équipement revient à étiqueter. Ce n'est pas une anomalie : ni statut ni
   * verdict ne changent. Le journal le note : « étiquette manquante », le type ajouté au journal le
   * 06/12 (phase C, révision 38), avec l'état d'avant et d'après.
   */
  declareLabelMissing(id: string, key: string): LabelMissingDeclared {
    return this.idempotent(key, 'label-missing', { id }, () => {
      // Q93 (18/12) : le droit de réimprimer ([HYPOTHÈSE H231]).
      this.require('label.print');
      const eq = this.equipmentById(id);
      const active = this.activeQrOf(eq);
      const next = labelTransition(labelStateOf(active), 'declare_missing');
      if ('refusal' in next) {
        throw new RefusedError(
          409,
          next.refusal,
          `${eq.internalCode} est déjà à étiqueter : aucune étiquette à déclarer manquante`,
        );
      }
      if (active) {
        active.removedAt = this.clock().toISOString();
        active.removalReason = 'label_missing';
      }
      eq.version += 1;
      const event = this.appendEvent(eq, 'label_missing', {
        payload: { from: labelStateOf(active), to: next.state },
      });
      return { equipment: this.detailOf(eq), events: [this.eventDto(event)] };
    });
  }

  // --- Vues ------------------------------------------------------------------------------

  summaryOf(eq: EquipmentRow): EquipmentSummary {
    const type = this.typeOf(eq);
    const verdict = this.verdictOf(eq);
    const location = this.data.locations.find((l) => l.id === eq.locationId);
    const loan = this.openLoanOf(eq);
    const loanDueOn = loan?.dueOn;
    // Demande du club du 06/12 : « P. Nom », avec borrower.read seulement (section 7, H121).
    const borrower = this.can('borrower.read')
      ? this.data.borrowers.find((b) => b.id === loan?.borrowerId)
      : undefined;
    return {
      id: eq.id,
      code: eq.internalCode,
      typeId: type.id,
      typeCode: type.code,
      typeName: type.name,
      modelName: this.modelOf(eq).name,
      ...(eq.internalName ? { internalName: eq.internalName } : {}),
      siteId: eq.siteId,
      siteName: this.siteName(eq.siteId),
      ...(location ? { locationId: location.id, locationName: location.name } : {}),
      ...this.placeColorOf(eq.siteId, eq.locationId),
      safetyStatus: this.safetyStatusOf(eq),
      availability: eq.availability,
      verdict: { title: verdict.title, usable: verdict.usable, loanable: verdict.loanable },
      ...(eq.endOfLife.kind === 'known' ? { endOfLifeOn: eq.endOfLife.date } : {}),
      ...(eq.nextInspectionDueOn ? { nextInspectionDueOn: eq.nextInspectionDueOn } : {}),
      ...(loanDueOn ? { loanDueOn } : {}),
      ...(borrower
        ? { loanBorrowerShortName: `${borrower.firstName.charAt(0)}. ${borrower.lastName}` }
        : {}),
      alerts: this.alertsOf(eq, verdict),
      labelState: this.labelStateOf(eq),
    };
  }

  /** La fiche ; avec une nature de prêt, le verdict est celui d'evaluateVerdict pour ce prêt. */
  detailOf(eq: EquipmentRow, loanKind?: LoanKind): EquipmentDetail {
    const summary = this.summaryOf(eq);
    const type = this.typeOf(eq);
    const model = this.modelOf(eq);
    const category = this.data.categories.find((c) => c.id === type.categoryId);
    const manufacturer = this.data.manufacturers.find((m) => m.id === model.manufacturerId);
    const verdict = this.verdictOf(eq, loanKind);
    const parent = eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : undefined;
    const loan = this.openLoanOf(eq) ?? (parent ? this.openLoanOf(parent) : undefined);
    const borrower = this.data.borrowers.find((b) => b.id === loan?.borrowerId);
    const outing = this.data.outings.find((o) => o.id === loan?.outingId);

    return {
      // Le verdict réduit de la ligne de liste est remplacé plus bas par le verdict complet.
      ...summary,
      categoryName: category?.name ?? '',
      isPpe: type.isPpe,
      manufacturerName: manufacturer?.name ?? '',
      modelId: model.id,
      modelReference: model.reference,
      ...(eq.serialNumber ? { serialNumber: eq.serialNumber } : {}),
      ...(eq.serialMissingReason ? { serialMissingReason: eq.serialMissingReason } : {}),
      ...(eq.lotNumber ? { lotNumber: eq.lotNumber } : {}),
      ...(eq.manufacturedOn ? { manufacturedOn: eq.manufacturedOn } : {}),
      manufacturedOnPrecision: eq.manufacturedOnPrecision,
      ...(eq.purchasedOn ? { purchasedOn: eq.purchasedOn } : {}),
      firstUseStatus: eq.firstUseStatus,
      ...(eq.firstUsedOn ? { firstUsedOn: eq.firstUsedOn } : {}),
      ...(eq.firstUsedOn && eq.firstUsedOnPrecision
        ? { firstUsedOnPrecision: eq.firstUsedOnPrecision }
        : {}),
      tracksLength: type.tracksLength,
      ...(eq.lengthM !== undefined ? { lengthM: eq.lengthM } : {}),
      physicalCondition: eq.physicalCondition,
      loanEnabled: eq.isLoanable,
      loanMode: this.loanModeOf(eq),
      ...(eq.loanModeOverride ? { loanModeOverride: eq.loanModeOverride } : {}),
      modelLoanMode: this.modelLoanModeOf(eq),
      endOfLife: eq.endOfLife,
      ...(parent ? { parent: { id: parent.id, code: parent.internalCode } } : {}),
      components: this.componentsOf(eq).map((c) => ({
        id: c.id,
        code: c.internalCode,
        typeName: this.typeOf(c).name,
        verdictTitle: this.verdictOf(c).title,
      })),
      ...(loan
        ? {
            currentLoan: {
              loanId: loan.id,
              kind: loan.kind,
              loanedOn: loan.loanedOn,
              ...(loan.dueOn ? { dueOn: loan.dueOn } : {}),
              // Phase B : sans borrower.read, la fiche montre seulement « emprunté jusqu'au … ».
              ...(borrower && this.can('borrower.read')
                ? { borrowerName: `${borrower.firstName} ${borrower.lastName}` }
                : {}),
              ...(outing ? { outingId: outing.id, outingTitle: outing.title } : {}),
              // OPS-03, 05/12 : le lieu de retour, s'il est renseigné (H90).
              ...(loan.returnPlace ? { returnPlace: this.placeOf(loan.returnPlace) } : {}),
            },
          }
        : {}),
      openAnomalies: this.data.anomalies
        .filter((a) => a.equipmentId === eq.id && a.status === 'open')
        .map((a) => {
          const reporter = this.person(a.reportedBy);
          if (!reporter) throw new Error(`Auteur inconnu : ${a.id}`);
          return {
            id: a.id,
            reportedOn: a.reportedOn,
            reportedBy: reporter,
            description: a.description,
            ...(a.severity ? { severity: a.severity } : {}),
          };
        }),
      ...this.pendingDisposalOf(eq),
      verdict,
      ...this.completionOf(eq),
      trace: this.traceOf(eq, verdict),
      ...(eq.notes ? { notes: eq.notes } : {}),
      ...(eq.purchasePriceCents && this.can('finance.read')
        ? { purchasePriceCents: eq.purchasePriceCents }
        : {}),
      version: eq.version,
    };
  }

  /** Demande du 07/12 : le rebut proposé qui attend un administrateur, s'il y en a un. */
  private pendingDisposalOf(eq: EquipmentRow): Pick<EquipmentDetail, 'pendingDisposal'> {
    const disposal = this.data.disposals.find(
      (d) => d.equipmentId === eq.id && d.status === 'proposed',
    );
    if (!disposal) return {};
    const proposedBy = this.person(disposal.proposedBy);
    if (!proposedBy) throw new Error(`Auteur inconnu : ${disposal.id}`);
    return {
      pendingDisposal: { id: disposal.id, proposedOn: disposal.proposedOn, proposedBy },
    };
  }

  /**
   * Demande du club du 06/12 (H124) : les dates qui laissent la date limite indéterminée (RM-08)
   * et qui se complètent sur la fiche, avec equipment.write. Une règle de durée de vie manquante
   * se règle dans le catalogue, pas sur la fiche.
   */
  private completionOf(eq: EquipmentRow): Pick<EquipmentDetail, 'completion'> {
    if (!this.can('equipment.write') || eq.safetyStatus === 'disposed') return {};
    const missing = eq.endOfLife.kind === 'undetermined' ? eq.endOfLife.missing : [];
    const fields = (['manufacture_date', 'first_use_date'] as const).filter((f) =>
      missing.includes(f),
    );
    return fields.length > 0 ? { completion: { fields: [...fields] } } : {};
  }

  /**
   * La trace du verdict (design system, composant Verdict) : les décisions humaines qui
   * l'expliquent, la plus récente d'abord, trois au plus. Les causes automatiques se lisent dans
   * le verdict lui-même.
   */
  private traceOf(eq: EquipmentRow, verdict: Verdict): EquipmentDetail['trace'] {
    // RM-07 : un événement annulé par une correction n'explique plus le verdict.
    const corrected = new Set(this.data.events.map((e) => e.correctsEventId));
    const events = this.data.events.filter(
      (e) => e.equipmentId === eq.id && e.actorUserId && !corrected.has(e.id),
    );
    const latest = (type: EventType, test: (e: EventRow) => boolean = () => true) =>
      events.filter((e) => e.eventType === type && test(e)).at(-1);
    const compliant = (e: EventRow) => e.payload['result'] === 'compliant';
    // H47 : le dernier mot d'un rebut, proposé, validé, refusé ou annulé.
    const lastDisposal = events
      .filter((e) =>
        ['disposal_proposed', 'disposal_approved', 'disposal_cancelled'].includes(e.eventType),
      )
      .at(-1);
    const disposalEnded =
      lastDisposal?.eventType === 'disposal_cancelled' ? lastDisposal : undefined;

    const picked: (EventRow | undefined)[] = [];
    switch (verdict.title) {
      case 'loanable':
      case 'end_of_life_near':
      case 'usable':
        picked.push(latest('inspected', compliant));
        if (eq.availability === 'on_loan') picked.push(latest('loaned'));
        if (eq.availability === 'in_maintenance') picked.push(latest('sent_to_maintenance'));
        if (eq.availability === 'missing') picked.push(latest('declared_missing'));
        break;
      case 'to_inspect':
        picked.push(
          verdict.restrictions[0]?.kind === 'to_inspect' &&
            verdict.restrictions[0].cause === 'recorded'
            ? // H46 : un EPI revenu de maintenance attend son contrôle.
              (latest('end_of_life_recalculated', (e) => e.reason === END_OF_LIFE_LIFTED_REASON) ??
                latest('back_from_maintenance', (e) => e.payload['to'] === 'to_inspect') ??
                latest('created'))
            : latest('inspected', compliant),
        );
        break;
      case 'to_complete':
        picked.push(latest('created'));
        break;
      case 'immobilized':
        picked.push(
          latest('immobilized'),
          latest('anomaly_reported'),
          disposalEnded ?? latest('disposal_proposed'),
        );
        break;
      case 'disposed':
        picked.push(latest('disposal_approved'));
        break;
      case 'end_of_life':
      case 'not_usable':
        break;
    }
    // Un rebut refusé ou annulé explique pourquoi l'équipement est encore là.
    if (disposalEnded && !picked.includes(disposalEnded)) picked.push(disposalEnded);

    return picked
      .filter((e): e is EventRow => e !== undefined)
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1))
      .slice(0, 3)
      .map((e) => {
        const actor = this.person(e.actorUserId);
        if (!actor) throw new Error(`Auteur inconnu : ${e.id}`);
        const description = e.payload['description'];
        // Décision du 05/12 : un contrôle dont les points ont été cochés d'un coup le dit.
        const bulk = e.payload['bulkCompliant'];
        const note =
          typeof description === 'string'
            ? description
            : e.eventType === 'inspected' && Array.isArray(bulk)
              ? `${String(bulk.length)} point${bulk.length > 1 ? 's' : ''} coché${bulk.length > 1 ? 's' : ''} d’un coup, « Tout conforme »`
              : e.reason;
        const outcome = e.payload['outcome'];
        return {
          eventId: e.id,
          eventType: e.eventType,
          actor,
          occurredAt: e.occurredAt,
          ...(note ? { note } : {}),
          ...(e.eventType === 'disposal_cancelled' &&
          (outcome === 'refused' || outcome === 'cancelled')
            ? { outcome }
            : {}),
        };
      });
  }

  /** Actions proposées selon l'état et les droits (phase B, fiche équipement). */
  actionsFor(eq: EquipmentRow, loanKind?: LoanKind): ActionCode[] {
    const verdict = this.verdictOf(eq, loanKind);
    const type = this.typeOf(eq);
    const active = eq.safetyStatus !== 'disposed';
    const component = eq.parentEquipmentId !== undefined;
    const actions: ActionCode[] = [];
    if (verdict.loanable && this.can('loan.write')) actions.push('loan');
    if (this.openLoanOf(eq) && this.can('loan.write')) actions.push('return');
    if (active && !component && type.inspectionTemplateId && this.can('inspection.record')) {
      actions.push('inspect');
    }
    if (!this.reportRefusalOf(eq) && this.can('anomaly.report')) actions.push('report_anomaly');
    const disposalPending = this.data.disposals.some(
      (d) => d.equipmentId === eq.id && d.status === 'proposed',
    );
    // Demande du 07/12 : un rebut en attente bloque toute décision sur l'anomalie (H69) ; la fiche
    // ne propose donc pas « Traiter l'anomalie », qui mènerait à une impasse.
    if (
      !disposalPending &&
      this.data.anomalies.some((a) => a.equipmentId === eq.id && a.status === 'open') &&
      (this.can('inspection.record') || this.can('disposal.propose'))
    ) {
      actions.push('decide_anomaly');
    }
    if (disposalPending && this.can('disposal.approve')) {
      actions.push('approve_disposal');
    }
    if (moveRefusal(this.moveStateOf(eq)) === undefined && this.can('movement.write')) {
      actions.push('move');
    }
    // Section 4 : le retour de maintenance revient à l'éditeur ([HYPOTHÈSE H46]).
    if (!component && eq.availability === 'in_maintenance' && this.can('equipment.write')) {
      actions.push('return_from_maintenance');
    }
    // Demande du 07/12 : un type EPI sans liste en reçoit une existante, avec equipment.write.
    if (this.checklistMissingOf(type) && this.can('equipment.write')) {
      actions.push('choose_checklist');
    }
    // Demande du 06/12 (H104) : l'étiquette manque. Q93 (18/12) : avec label.print, le droit de
    // réimprimer ([HYPOTHÈSE H231]).
    if (this.labelStateOf(eq) !== 'unlabeled' && this.can('label.print')) {
      actions.push('declare_label_missing');
    }
    // [PROPOSITION du 07/12, H126] Fin de vie : proposer le rebut, avec disposal.propose (P8).
    if (!this.disposalProposalRefusal(eq, verdict) && this.can('disposal.propose')) {
      actions.push('propose_disposal');
    }
    // Décision du 12/12 : « Ajouter au panier », pour qui a une action groupée (H197).
    if (this.basketActionsOf().length > 0) actions.push('add_to_basket');
    // Décision du 16/12 : « Modifier l'équipement », avec equipment.write ; un rebuté ne se
    // modifie plus, sa fiche reste consultable ([HYPOTHÈSE H216]).
    if (active && this.can('equipment.write')) actions.push('edit');
    // [HYPOTHÈSE H217] Un type EPI sans aucune règle reçoit une durée de vie.
    if (active && this.can('equipment.write') && this.lifespanToChooseOf(eq)) {
      actions.push('set_lifespan');
    }
    return actions;
  }

  /** Ce qu'un mouvement lit d'un équipement (OPS-10, `moveRefusal`). */
  private moveStateOf(eq: EquipmentRow): MoveState {
    return {
      safetyStatus: eq.safetyStatus,
      availability: eq.availability,
      attached: eq.parentEquipmentId !== undefined,
      siteId: eq.siteId,
      locationId: eq.locationId,
    };
  }

  // --- Routes ----------------------------------------------------------------------------

  /**
   * OPS-01 : le QR ne contient que le code ; la saisie manuelle est tolérante. Pour préparer un
   * prêt, l'écran donne sa nature : le verdict et les actions valent pour ce prêt (OPS-03).
   */
  scan(rawCode: string, loanKind?: LoanKind) {
    const code = normalizeTypedCode(rawCode);
    if (!code)
      throw new InvalidRequestError(
        'scan.invalid_code',
        `« ${rawCode} » n'est pas un identifiant du club`,
      );
    const eq = this.data.equipment.find((e) => e.internalCode === code);
    if (!eq)
      throw new NotFoundError('scan.unknown_code', `Aucun équipement ${code} dans l'inventaire`);
    return { equipment: this.detailOf(eq, loanKind), actions: this.actionsFor(eq, loanKind) };
  }

  /** Équipements de la navigation : les composants rattachés se consultent depuis leur ensemble. */
  private browsable(includeDisposed: boolean): EquipmentRow[] {
    return this.data.equipment.filter(
      (e) =>
        e.parentEquipmentId === undefined && (includeDisposed || e.safetyStatus !== 'disposed'),
    );
  }

  private inScope(eq: EquipmentRow, scope: ScopeFilter): boolean {
    if (scope.siteId && eq.siteId !== scope.siteId) return false;
    if (scope.categoryId && this.typeOf(eq).categoryId !== scope.categoryId) return false;
    return true;
  }

  /** L'inventaire filtré, dans son ordre : la liste de INV-01 et la série d'une fiche (OPS-02). */
  private filteredSummaries(query: Omit<EquipmentListQuery, 'cursor' | 'limit'>) {
    const text = query.q?.trim();
    const typed = query.q ? normalizeTypedCode(query.q) : undefined;
    // Demande du club du 05/12 : le filtre « Emprunteur » lit des données personnelles ; il demande
    // la permission de l'annuaire (section 7, minimisation de la phase D).
    if (query.borrowerId !== undefined) this.require('borrower.read');
    // Décision du 12/12 : le tri Emprunteur lit aussi des données personnelles.
    if (query.sort === 'borrower') this.require('borrower.read');
    const sort = query.sort ?? 'code';
    // Demande du 06/12 (H101) : plusieurs valeurs par filtre, qui s'additionnent ; les filtres se
    // cumulent. La règle est celle du domaine.
    const filter: InventoryFilter = {
      ...(query.typeId ? { typeIds: query.typeId } : {}),
      ...(query.categoryId ? { categoryIds: [query.categoryId] } : {}),
      ...(query.siteId ? { siteIds: query.siteId } : {}),
      ...(query.locationId ? { locationIds: query.locationId } : {}),
      ...(query.safetyStatus ? { safetyStatuses: query.safetyStatus } : {}),
      ...(query.availability ? { availabilities: query.availability } : {}),
      ...(query.borrowerId ? { borrowerIds: query.borrowerId } : {}),
      ...(query.label ? { labelStates: query.label } : {}),
      ...(query.alert ? { alerts: query.alert } : {}),
      ...(query.verdict ? { verdictTitles: [query.verdict] } : {}),
      verdictFilter: query.verdictFilter,
    };
    const rows = this.browsable(query.includeDisposed ?? false)
      .filter((eq) => {
        if (!text) return true;
        if (typed && eq.internalCode === typed) return true;
        // [VALIDÉ le 16/12, Q97] La recherche trouve aussi le nom interne. Q104 [VALIDÉ le 16/12] :
        // sans tenir compte des accents ni de la casse (`matchesSearch`).
        return matchesSearch(
          [
            eq.internalCode,
            eq.serialNumber,
            this.modelOf(eq).name,
            this.typeOf(eq).name,
            eq.internalName,
          ],
          text,
        );
      })
      .map((eq) => ({ eq, summary: this.summaryOf(eq) }))
      .filter(({ eq, summary }) =>
        matchesInventoryFilter(
          {
            ...summary,
            safetyStatus: summary.safetyStatus.status,
            categoryId: this.typeOf(eq).categoryId,
            borrowerId: this.openLoanOf(eq)?.borrowerId,
          },
          filter,
        ),
      )
      // Décision du 12/12 : avec les tris Sortie et Emprunteur, la section de chaque ligne.
      .map(({ eq, summary }) =>
        isLoanSort(sort) ? { ...summary, ...this.loanSectionOf(eq, sort) } : summary,
      );
    // Demande du club du 05/12 : identifiant par défaut, site, obsolescence ou nom du matériel.
    return sortInventory(rows, sort);
  }

  /**
   * Décision du 12/12 [VALIDÉ le 12/12] : la section d'un équipement emprunté, pour les tris
   * Sortie et Emprunteur ; rien pour un équipement qui ne l'est pas (« Non emprunté »). Par
   * emprunteur, son nom (`borrower.read`, vérifié avant). Par sortie, la sortie officielle, ou la
   * sortie perso de l'emprunt. [HYPOTHÈSE H192] Sans `borrower.read`, la sortie perso d'un autre
   * adhérent ne se nomme pas : ses équipements vont dans une seule section « Sortie perso ».
   */
  private loanSectionOf(
    eq: EquipmentRow,
    sort: 'outing' | 'borrower',
  ): Pick<EquipmentSummary, 'loanSection'> {
    const loan = this.openLoanOf(eq);
    if (!loan) return {};
    if (sort === 'borrower') {
      const b = this.borrowerById(loan.borrowerId);
      return { loanSection: { id: b.id, title: `${b.firstName} ${b.lastName}` } };
    }
    const outing = this.data.outings.find((o) => o.id === loan.outingId);
    if (outing) return { loanSection: { id: outing.id, title: outing.title } };
    const r = this.data.reservations.find((x) => x.id === loan.reservationId);
    return r && this.seesPersonalOuting(r)
      ? { loanSection: { id: r.id, title: this.personalOutingTitle(r) } }
      : { loanSection: { id: 'personal', title: 'Sortie perso' } };
  }

  listEquipment(query: EquipmentListQuery) {
    const sorted = this.filteredSummaries(query);
    // Demande du club du 05/12 : triée par obsolescence, chaque ligne donne son groupe (H93).
    const rows =
      query.sort === 'end_of_life'
        ? sorted.map((s) => ({ ...s, obsolescenceGroup: obsolescenceGroup(s.alerts) }))
        : sorted;
    const start = query.cursor ? Number(query.cursor) : 0;
    if (!Number.isInteger(start) || start < 0) {
      throw new InvalidRequestError('page.invalid_cursor', 'Curseur de page invalide');
    }
    const end = start + query.limit;
    return {
      items: rows.slice(start, end),
      ...(end < rows.length ? { nextCursor: String(end) } : {}),
      total: rows.length,
    };
  }

  /**
   * Le journal d'un équipement (OPS-12, H106) : du plus récent au plus ancien, par le moment réel
   * de l'événement (un contrôle antidaté prend sa place), puis par ordre de saisie. `eventType`
   * garde les types demandés (les puces de l'historique). Les corrections et les événements
   * qu'elles annulent y restent tous (RM-07).
   */
  equipmentEvents(
    eq: EquipmentRow,
    query: {
      cursor?: string | undefined;
      limit: number;
      eventType?: readonly EventType[] | undefined;
    },
  ) {
    const types = query.eventType ? new Set<EventType>(query.eventType) : undefined;
    const journal = this.data.events.filter((e) => e.equipmentId === eq.id);
    // H110 : les types présents dans tout le journal, pour ne proposer que leurs puces.
    const present = new Set(journal.map((e) => e.eventType));
    const rows = journal
      .filter((e) => !types || types.has(e.eventType))
      .reverse()
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : 0));
    const start = query.cursor ? Number(query.cursor) : 0;
    if (!Number.isInteger(start) || start < 0) {
      throw new InvalidRequestError('page.invalid_cursor', 'Curseur de page invalide');
    }
    const end = start + query.limit;
    return {
      items: rows.slice(start, end).map((e) => this.eventDto(e)),
      ...(end < rows.length ? { nextCursor: String(end) } : {}),
      total: rows.length,
      eventTypes: EVENT_TYPES.filter((t) => present.has(t)),
    };
  }

  /** Ce que lit la phrase d'un événement (journal.ts) : les opérations qu'il lie. */
  private readonly journalContext: JournalContext = {
    loan: (id) => {
      const loan = this.data.loans.find((l) => l.id === id);
      if (!loan) return undefined;
      const borrower = this.data.borrowers.find((b) => b.id === loan.borrowerId);
      const outing = this.data.outings.find((o) => o.id === loan.outingId);
      return {
        kind: loan.kind,
        ...(outing ? { outingTitle: outing.title } : {}),
        ...(loan.dueOn ? { dueOn: loan.dueOn } : {}),
        // Phase B, section 7 : le nom de l'emprunteur demande borrower.read.
        ...(borrower && this.can('borrower.read')
          ? { borrowerName: `${borrower.firstName} ${borrower.lastName}` }
          : {}),
      };
    },
    inspection: (id) => this.data.inspections.find((i) => i.id === id),
    place: (siteId, locationId) =>
      placeLabel({
        siteName: this.siteName(siteId),
        locationName: this.data.locations.find((l) => l.id === locationId)?.name,
      }),
    problemOnReturn: (loanId, equipmentId) =>
      this.data.events.some(
        (e) =>
          e.eventType === 'anomaly_reported' &&
          e.loanId === loanId &&
          e.equipmentId === equipmentId,
      ),
    event: (id) => this.data.events.find((e) => e.id === id),
  };

  private eventDto(e: EventRow): EventDto {
    const actor = this.person(e.actorUserId);
    const summary = eventSummary(e, this.journalContext);
    const correction = this.data.events.find((c) => c.correctsEventId === e.id);
    const outingId = this.data.loans.find((l) => l.id === e.loanId)?.outingId;
    const inspection =
      e.eventType === 'inspected' && e.inspectionId
        ? this.data.inspections.find((i) => i.id === e.inspectionId)
        : undefined;
    return {
      id: e.id,
      equipmentId: e.equipmentId,
      eventType: e.eventType,
      occurredAt: e.occurredAt,
      recordedAt: e.recordedAt,
      ...(actor ? { actor } : {}),
      ...(e.reason ? { reason: e.reason } : {}),
      ...(e.accessMode ? { accessMode: e.accessMode } : {}),
      payload: { ...e.payload },
      ...(e.loanId ? { loanId: e.loanId } : {}),
      ...(e.inspectionId ? { inspectionId: e.inspectionId } : {}),
      ...(e.anomalyId ? { anomalyId: e.anomalyId } : {}),
      ...(e.disposalId ? { disposalId: e.disposalId } : {}),
      ...(e.correctsEventId ? { correctsEventId: e.correctsEventId } : {}),
      ...(summary ? { summary } : {}),
      ...(correction ? { correctedByEventId: correction.id } : {}),
      ...(outingId ? { outingId } : {}),
      // H110 : le résultat et la prochaine échéance, tels que le contrôle les a enregistrés.
      ...(inspection
        ? {
            inspectionOutcome: {
              result: inspection.result,
              ...(inspection.result === 'compliant' && inspection.nextDueOn
                ? { nextDueOn: inspection.nextDueOn }
                : {}),
            },
          }
        : {}),
    };
  }

  /**
   * GET /inspections/{id} : un contrôle enregistré, en lecture seule, depuis l'historique
   * ([HYPOTHÈSE H107]). Ses points dans l'ordre de la liste appliquée, avec leur composant ; ses
   * photos ; et s'il a été annulé par une correction au journal (RM-07).
   */
  inspectionDetail(id: string): InspectionDetail {
    const row = this.data.inspections.find((i) => i.id === id);
    if (!row) throw new NotFoundError('inspection.not_found', 'Contrôle introuvable');
    const eq = this.equipmentById(row.equipmentId);
    const inspector = this.person(row.inspectorId);
    if (!inspector) throw new Error(`Contrôleur inconnu : ${row.id}`);
    const recorded = this.data.events.find(
      (e) => e.inspectionId === row.id && e.eventType === 'inspected',
    );
    const component = (componentId: string | undefined) => {
      const c = this.data.equipment.find((x) => x.id === componentId);
      if (!c) return undefined;
      return {
        code: c.internalCode,
        typeName: this.typeOf(c).name,
        modelName: this.modelOf(c).name,
      };
    };
    const anomalyId =
      row.anomalyId ??
      this.data.events.find((e) => e.inspectionId === row.id && e.eventType === 'anomaly_reported')
        ?.anomalyId;
    return {
      id: row.id,
      equipment: { id: eq.id, code: eq.internalCode, modelName: this.modelOf(eq).name },
      kind: row.kind,
      result: row.result,
      inspectedOn: row.inspectedOn,
      recordedAt: recorded?.recordedAt ?? `${row.inspectedOn}T12:00:00.000Z`,
      inspector,
      physicalCondition: row.physicalCondition,
      ...(row.notes ? { notes: row.notes } : {}),
      ...(row.nextDueOn ? { nextDueOn: row.nextDueOn } : {}),
      points: row.results.map((p, i) => {
        const c = component(p.componentId);
        return {
          order: i + 1,
          label: p.item,
          ...(c ? { component: c } : {}),
          result: p.result,
          ...(p.comment ? { comment: p.comment } : {}),
        };
      }),
      ...(row.bulkCompliant ? { bulkCompliant: [...row.bulkCompliant] } : {}),
      photos: this.photoRows.filter((r) => r.inspectionId === row.id).map((r) => this.photoDto(r)),
      ...(recorded?.accessMode ? { accessMode: recorded.accessMode } : {}),
      ...(anomalyId ? { anomalyId } : {}),
      corrected:
        recorded !== undefined && this.data.events.some((e) => e.correctsEventId === recorded.id),
    };
  }

  /**
   * OPS-02 : unités voisines (décision du 04/12). Depuis l'inventaire, la liste filtrée dans son
   * ordre (`listNeighbors`) ; après un scan, même code de type, par défaut à l'emplacement de
   * l'équipement, sinon sur son site, sans les rebutés (`findNeighbors`).
   */
  neighbors(eq: EquipmentRow, query: Partial<NeighborsQuery>): NeighborsResponse {
    const locationName = (id: string | undefined) =>
      this.data.locations.find((l) => l.id === id)?.name;
    const ref = (u: EquipmentRow | undefined) => {
      if (!u) return undefined;
      const location = locationName(u.locationId);
      return {
        id: u.id,
        code: u.internalCode,
        siteName: this.siteName(u.siteId),
        ...(location ? { locationName: location } : {}),
      };
    };
    const byCode = (code: string | undefined) =>
      code === undefined ? undefined : this.data.equipment.find((e) => e.internalCode === code);

    const {
      series,
      originSiteId: askedSite,
      originLocationId: askedLocation,
      includeOtherLocations,
      includeOtherSites,
      showDisposed,
      ...filters
    } = query;
    if (series === 'list') {
      const codes = this.filteredSummaries(filters).map((s) => s.code);
      const n = listNeighbors(codes, eq.internalCode);
      const previous = ref(byCode(n.previous));
      const next = ref(byCode(n.next));
      return {
        ...(previous ? { previous } : {}),
        ...(next ? { next } : {}),
        otherLocationsAvailable: false,
        otherSitesAvailable: false,
        list: { ...(n.position !== undefined ? { position: n.position } : {}), total: n.total },
      };
    }

    const unit = (e: EquipmentRow) => ({
      id: e.id,
      code: e.internalCode,
      siteId: e.siteId,
      locationId: e.locationId,
      disposed: e.safetyStatus === 'disposed',
    });
    // Sans origine donnée, la série part du lieu de l'équipement : son emplacement, sinon son site.
    const n = findNeighbors(unit(eq), this.browsable(true).map(unit), {
      originSiteId: askedSite ?? eq.siteId,
      originLocationId: askedSite === undefined ? eq.locationId : askedLocation,
      includeOtherLocations: includeOtherLocations ?? false,
      includeOtherSites: includeOtherSites ?? false,
      showDisposed: showDisposed ?? false,
      siteOrder: this.data.sites.map((s) => s.id),
    });
    const previous = ref(byCode(n.previous?.code));
    const next = ref(byCode(n.next?.code));
    return {
      ...(previous ? { previous } : {}),
      ...(next ? { next } : {}),
      otherLocationsAvailable: n.otherLocationsAvailable,
      otherSitesAvailable: n.otherSitesAvailable,
    };
  }

  /** TDB-01 : indicateurs de la phase B, rebutés exclus. */
  dashboardSummary(scope: ScopeFilter): DashboardSummary {
    const rows = this.browsable(false).filter((eq) => this.inScope(eq, scope));
    const views = rows.map((eq) => {
      const verdict = this.verdictOf(eq);
      return { eq, verdict, alerts: this.alertsOf(eq, verdict) };
    });
    const count = (test: (v: (typeof views)[number]) => boolean) => views.filter(test).length;
    const primary = (v: (typeof views)[number]) => v.verdict.restrictions[0];

    const reservedScope = {
      ...(scope.siteId ? { siteId: [scope.siteId] } : {}),
      ...(scope.categoryId ? { categoryId: scope.categoryId } : {}),
    };
    const reservedQuantity = (from: IsoDate, to: IsoDate) =>
      this.reservedLines(reservedScope, { startOn: from, endOn: to }).reduce(
        (sum, l) => sum + l.quantity,
        0,
      );

    const value = rows.reduce((sum, eq) => sum + (eq.purchasePriceCents ?? 0), 0);
    const scopedIds = new Set(
      rows.flatMap((eq) => [eq.id, ...this.componentsOf(eq).map((c) => c.id)]),
    );
    const open = this.data.anomalies.filter(
      (a) => a.status === 'open' && scopedIds.has(a.equipmentId),
    );
    const ofSeverity = (s: AnomalySeverity) => open.filter((a) => a.severity === s).length;
    const obsolescence = {
      n1: count((v) => v.alerts.includes('obsolescence_n1')),
      n2: count((v) => v.alerts.includes('obsolescence_n2')),
      passed: count((v) => v.alerts.includes('end_of_life_passed')),
    };

    return {
      asOf: this.today,
      inService: views.length,
      usable: count((v) => v.verdict.usable),
      notUsable: {
        total: count((v) => !v.verdict.usable),
        immobilized: count((v) => primary(v)?.kind === 'immobilized'),
        toInspect: count((v) => {
          const r = primary(v);
          return r?.kind === 'to_inspect' && r.cause !== 'inspection_overdue';
        }),
        inspectionOverdue: count((v) => {
          const r = primary(v);
          return r?.kind === 'to_inspect' && r.cause === 'inspection_overdue';
        }),
        endOfLifePassed: count((v) => primary(v)?.kind === 'end_of_life_passed'),
        endOfLifeUndetermined: count((v) => primary(v)?.kind === 'end_of_life_undetermined'),
        componentNotUsable: count((v) => primary(v)?.kind === 'component_not_usable'),
      },
      loanable: Math.max(
        0,
        count((v) => v.verdict.loanable) - reservedQuantity(this.today, this.today),
      ),
      onLoan: {
        total: count((v) => v.eq.availability === 'on_loan'),
        overdue: count((v) => v.alerts.includes('loan_overdue')),
        long: count((v) => v.alerts.includes('long_loan')),
      },
      reservedNext30Days: reservedQuantity(this.today, addDays(this.today, 30)),
      inspectionsSoon: count((v) => v.alerts.includes('inspection_soon')),
      inspectionSoonDays: this.alertSettings.inspectionSoonDays,
      obsolescence: {
        ...obsolescence,
        total: obsolescence.n1 + obsolescence.n2 + obsolescence.passed,
      },
      missing: count((v) => v.eq.availability === 'missing'),
      openAnomalies: open.length,
      openAnomaliesBySeverity: {
        critical: ofSeverity('critical'),
        major: ofSeverity('major'),
        minor: ofSeverity('minor'),
      },
      recordsIncomplete: count((v) => v.alerts.includes('record_incomplete')),
      ...(this.can('finance.read') && value > 0 ? { purchaseValueCents: value } : {}),
    };
  }

  /**
   * Les quantités réservées qui chevauchent une période, une ligne par sortie, type et site, au
   * site, à la catégorie et aux types demandés (RM-27 : un type, jamais un modèle). Le tableau de
   * bord (Prêtables, Réservés) et le bloc « Quantités réservées » les lisent tous deux (H111).
   */
  private reservedLines(
    scope: {
      readonly siteId?: readonly string[] | undefined;
      readonly categoryId?: string | undefined;
      readonly typeId?: readonly string[] | undefined;
    },
    period: Period,
  ): ReservedQuantityLine[] {
    const lines = new Map<string, ReservedQuantityLine>();
    for (const r of this.data.reservations) {
      // Section 11 : une réservation perso acceptée compte aussi (RM-27) ; servie, elle ne compte
      // plus (audit du 12/12). [HYPOTHÈSE H185] Une demande en attente occupe le stock (Q72), mais
      // n'est pas encore réservée : la tuile Réservés ne compte que les réservations fermes.
      if (!isFirmReservation(r.status)) continue;
      if (!periodsOverlap({ startOn: r.startOn, endOn: r.endOn }, period)) continue;
      const outing = this.data.outings.find((o) => o.id === r.outingId);
      // Décision du 12/12 : une réservation perso acceptée compte selon sa répartition par site.
      for (const l of this.reservationParts(r)) {
        if (scope.siteId && !scope.siteId.includes(l.siteId)) continue;
        if (scope.typeId && !scope.typeId.includes(l.typeId)) continue;
        const type = this.data.types.find((t) => t.id === l.typeId);
        if (!type || (scope.categoryId && type.categoryId !== scope.categoryId)) continue;
        const key = [r.outingId ?? r.id, l.siteId, l.typeId, r.startOn, r.endOn].join('|');
        const previous = lines.get(key);
        lines.set(key, {
          ...(outing ? { outingId: outing.id } : {}),
          // Section 11 : une sortie perso ne nomme pas son adhérent (minimisation).
          title: outing?.title ?? (r.kind === 'personal' ? 'Sortie perso' : 'Réservation'),
          startOn: r.startOn,
          endOn: r.endOn,
          typeId: type.id,
          typeName: type.name,
          siteId: l.siteId,
          siteName: this.siteName(l.siteId),
          quantity: (previous?.quantity ?? 0) + l.quantity,
        });
      }
    }
    const siteRank = (id: string) => this.data.sites.findIndex((x) => x.id === id);
    const typeRank = (id: string) => this.data.types.findIndex((x) => x.id === id);
    return [...lines.values()].sort(
      (a, b) =>
        compareDates(a.startOn, b.startOn) ||
        a.title.localeCompare(b.title, 'fr') ||
        siteRank(a.siteId) - siteRank(b.siteId) ||
        typeRank(a.typeId) - typeRank(b.typeId),
    );
  }

  /**
   * GET /reservations/upcoming : le bloc « Quantités réservées » de l'inventaire, derrière la tuile
   * Réservés (demande du 06/12, H111). Son total est celui de la tuile, au même site et à la même
   * catégorie : les 30 prochains jours, aujourd'hui compris.
   */
  reservedQuantities(query: ReservedQuantitiesQuery): ReservedQuantities {
    const period = { startOn: this.today, endOn: addDays(this.today, 30) };
    const items = this.reservedLines(query, period);
    return {
      fromOn: period.startOn,
      toOn: period.endOn,
      items,
      total: items.reduce((sum, l) => sum + l.quantity, 0),
    };
  }

  /** Alertes présentes, comptées en équipements, triées par gravité. */
  alerts(scope: ScopeFilter): AlertsResponse {
    const counts = new Map<AlertType, number>();
    for (const eq of this.browsable(false).filter((e) => this.inScope(e, scope))) {
      for (const a of this.alertsOf(eq)) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return {
      items: sortAlerts([...counts.keys()]).map((type) => ({
        type,
        severity: ALERT_SEVERITY[type],
        count: counts.get(type) ?? 0,
      })),
    };
  }

  /** Le nom du club, depuis ses paramètres : il s'imprime sur les étiquettes (Q58). */
  club() {
    return { name: this.data.settings.clubName };
  }

  sites() {
    return this.data.sites.map((s) => ({
      id: s.id,
      name: s.name,
      ...(s.color ? { color: s.color } : {}),
      lendsEquipment: s.lendsEquipment,
      locations: this.data.locations
        .filter((l) => l.siteId === s.id)
        .map((l) => {
          const color = placeColor({ site: s, location: l });
          return { id: l.id, name: l.name, ...(color ? { color } : {}) };
        }),
    }));
  }

  equipmentTypes(): EquipmentType[] {
    return this.data.types.map((t) => this.typeDto(t));
  }

  private typeDto(t: EquipmentTypeRow): EquipmentType {
    return {
      id: t.id,
      code: t.code,
      name: t.name,
      categoryId: t.categoryId,
      categoryName: this.data.categories.find((c) => c.id === t.categoryId)?.name ?? '',
      isPpe: t.isPpe,
      ...(t.loanMode ? { loanMode: t.loanMode } : {}),
      tracksLength: t.tracksLength,
      inspectionRequired: t.inspectionTemplateId !== undefined,
      ...(t.inspectionTemplateId ? { inspectionTemplateId: t.inspectionTemplateId } : {}),
      checklistMissing: this.checklistMissingOf(t),
      ...this.referenceLifespanOf(t),
    };
  }

  /** Les règles de durée de vie qui touchent un type, à toute portée ([HYPOTHÈSE H217]). */
  private lifespanRulesOfType(t: EquipmentTypeRow) {
    return typeLifespanRules(this.data.lifespanRules, {
      typeId: t.id,
      categoryId: t.categoryId,
      models: this.data.models
        .filter((m) => m.typeId === t.id)
        .map((m) => ({ modelId: m.id, manufacturerId: m.manufacturerId })),
    });
  }

  /** [HYPOTHÈSE H217] « Comme un type existant » : ce qu'un type EPI peut prêter. */
  private referenceOf(t: EquipmentTypeRow): ReferenceLifespan | undefined {
    if (!t.isPpe) return undefined;
    return referenceLifespan(
      this.lifespanRulesOfType(t),
      (r) =>
        compareDates(r.validFrom, this.today) <= 0 &&
        (r.validUntil === undefined || compareDates(this.today, r.validUntil) <= 0),
    );
  }

  private referenceLifespanOf(t: EquipmentTypeRow): Pick<EquipmentType, 'referenceLifespan'> {
    const reference = this.referenceOf(t);
    return reference ? { referenceLifespan: reference } : {};
  }

  /** [HYPOTHÈSE H217] La fiche propose « Donner une durée de vie » (`lifespanToChoose`). */
  private lifespanToChooseOf(eq: EquipmentRow): boolean {
    const type = this.typeOf(eq);
    return lifespanToChoose({
      isPpe: type.isPpe,
      typeHasRule: this.lifespanRulesOfType(type).length > 0,
      endOfLife: eq.endOfLife,
    });
  }

  /** Les catégories, dans leur ordre, pour un nouveau type (H117). */
  categories() {
    return this.data.categories
      .toSorted((a, b) => a.order - b.order)
      .map((c) => ({ id: c.id, name: c.name }));
  }

  /** Phase D, `/inspection-templates` : les listes de contrôle existantes (H117). */
  inspectionTemplates() {
    return this.data.inspectionTemplates.map((t) => ({
      id: t.id,
      name: t.name,
      version: t.version,
      itemCount: t.items.length,
    }));
  }

  /** INV-03 : le catalogue des modèles, avec leur fabricant et leur type. */
  models(): Model[] {
    return this.data.models.map((m) => this.modelDto(m));
  }

  private modelDto(m: ModelRow): Model {
    return {
      id: m.id,
      name: m.name,
      reference: m.reference,
      manufacturerId: m.manufacturerId,
      manufacturerName: this.data.manufacturers.find((f) => f.id === m.manufacturerId)?.name ?? '',
      typeId: m.typeId,
      typeName: this.data.types.find((t) => t.id === m.typeId)?.name ?? '',
      isSet: this.data.modelComponents.some((mc) => mc.setModelId === m.id),
      loanMode: effectiveLoanMode(
        this.data.types.find((t) => t.id === m.typeId)?.loanMode,
        m.loanModeOverride,
      ),
      ...(m.outingMarginDays !== undefined ? { outingMarginDays: m.outingMarginDays } : {}),
    };
  }

  // --- Écritures : INV-03, créer un modèle ou un type sur téléphone (décision du 06/12) ---------

  /**
   * POST /models : un modèle, à l'enregistrement d'un équipement. [HYPOTHÈSE H116] Le fabricant se
   * nomme : celui du même nom (casse et espaces ignorés) est repris, sinon il est créé. Le même
   * modèle (fabricant, référence) ne se crée pas deux fois. Ni règle de durée de vie, ni prix :
   * le modèle prend celles de son type et de sa catégorie (RM-09).
   */
  createModel(input: ModelCreate, key: string): ModelCreated {
    return this.idempotent(key, 'models', input, () => {
      this.require('equipment.write');
      const type = this.data.types.find((t) => t.id === input.typeId);
      if (!type) throw new NotFoundError('type.not_found', 'Ce type n’existe pas');
      const same = (a: string, b: string) =>
        a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');
      const known = this.data.manufacturers.find((m) => same(m.name, input.manufacturerName));
      if (
        known &&
        this.data.models.some(
          (m) => m.manufacturerId === known.id && same(m.reference, input.reference),
        )
      ) {
        throw new RefusedError(
          409,
          'model.duplicate',
          `${known.name} a déjà un modèle de référence ${input.reference.trim()}`,
        );
      }
      const manufacturer: ManufacturerRow = known ?? {
        id: this.newId(),
        name: input.manufacturerName.trim(),
        country: '',
      };
      if (!known) this.data.manufacturers.push(manufacturer);
      const row: ModelRow = {
        id: this.newId(),
        manufacturerId: manufacturer.id,
        typeId: type.id,
        reference: input.reference.trim(),
        name: input.name.trim(),
        ...(input.outingMarginDays !== undefined
          ? { outingMarginDays: input.outingMarginDays }
          : {}),
      };
      this.data.models.push(row);
      return { model: this.modelDto(row) };
    });
  }

  /**
   * POST /equipment-types : un type, quand il manque (décision du 06/12, H117). Le code de 3
   * lettres est choisi : majuscules, unique (`typeCodeRefusal`) ; aucune route ne le change
   * ensuite (D-24). Un EPI sans liste met ses équipements « à compléter » (H118).
   */
  /**
   * Demande du 07/12 : un type EPI sans liste de contrôle reçoit une liste existante, choisie sur
   * téléphone depuis un de ses équipements. Comme la création d'un type, avec equipment.write
   * (H117). Un type qui a déjà sa liste la garde : la changer reste sur ordinateur. Ses équipements,
   * restés « à contrôler » depuis leur création (RM-26, H118), attendent leur contrôle.
   */
  chooseTypeChecklist(
    typeId: string,
    input: EquipmentTypeChecklist,
    key: string,
  ): EquipmentTypeUpdated {
    return this.idempotent(key, 'equipment-type-checklist', { typeId, ...input }, () => {
      this.require('equipment.write');
      const type = this.data.types.find((t) => t.id === typeId);
      if (!type) throw new NotFoundError('type.not_found', 'Ce type n’existe pas');
      const template = this.data.inspectionTemplates.find(
        (t) => t.id === input.inspectionTemplateId,
      );
      if (!template) {
        throw new NotFoundError('template.not_found', 'Cette liste de contrôle n’existe pas');
      }
      if (type.inspectionTemplateId !== undefined) {
        throw new RefusedError(
          409,
          'type.checklist_present',
          `${type.name} a déjà sa liste de contrôle : la changer se fait sur ordinateur`,
        );
      }
      const row: EquipmentTypeRow = { ...type, inspectionTemplateId: template.id };
      this.data.types = this.data.types.map((t) => (t.id === type.id ? row : t));
      return { type: this.typeDto(row) };
    });
  }

  createEquipmentType(input: EquipmentTypeCreate, key: string): EquipmentTypeCreated {
    return this.idempotent(key, 'equipment-types', input, () => {
      this.require('equipment.write');
      if (!this.data.categories.some((c) => c.id === input.categoryId)) {
        throw new NotFoundError('category.not_found', 'Cette catégorie n’existe pas');
      }
      const code = input.code.trim();
      const refusal = typeCodeRefusal(
        code,
        this.data.types.map((t) => t.code),
      );
      if (refusal === 'invalid') {
        throw new RefusedError(
          422,
          'type.code_invalid',
          'Le code d’un type fait trois lettres majuscules, par exemple PIO',
        );
      }
      if (refusal === 'duplicate') {
        const holder = this.data.types.find((t) => t.code === code);
        throw new RefusedError(
          409,
          'type.code_duplicate',
          `Le code ${code} est déjà celui du type ${holder?.name ?? ''}`,
        );
      }
      if (
        input.inspectionTemplateId !== undefined &&
        !this.data.inspectionTemplates.some((t) => t.id === input.inspectionTemplateId)
      ) {
        throw new NotFoundError('inspection_template.not_found', 'Cette liste n’existe pas');
      }
      const row: EquipmentTypeRow = {
        id: this.newId(),
        categoryId: input.categoryId,
        code,
        name: input.name.trim(),
        isPpe: input.isPpe,
        unit: 'piece',
        ...(input.loanMode ? { loanMode: input.loanMode } : {}),
        tracksLength: false,
        ...(input.inspectionTemplateId ? { inspectionTemplateId: input.inspectionTemplateId } : {}),
      };
      // [VALIDÉ le 16/12, Q99] La durée de vie donnée à la création : vérifiée avant d'écrire, pour
      // qu'un refus ne laisse pas un type sans elle. Le type est neuf : aucun équipement à
      // recalculer.
      const rule = input.lifespan ? this.lifespanRuleOf(row, input.lifespan, false) : undefined;
      this.data.types.push(row);
      if (rule) {
        this.data.lifespanRules.push({
          ...rule,
          id: this.newId(),
          scope: { level: 'type', typeId: row.id },
          validFrom: this.today,
        });
      }
      return { type: this.typeDto(row) };
    });
  }

  // --- Écritures : « Modifier l'équipement » (décision du 16/12), compléter une fiche (H124) ---

  /**
   * PATCH /equipment/{id} : « Modifier l'équipement » (décision du 16/12, INV-03), dont « Compléter
   * la fiche » (H124) est un cas. Seuls les champs envoyés changent, avec la version lue (phase D).
   * Une date dans le futur est refusée (H31) ; un n° de série en double chez le même fabricant
   * aussi, comme à la création (RM-11) ; le modèle ne change que pour un autre du même type, hors
   * ensembles ([HYPOTHÈSE H216], `modelChangeRefusal`). La date limite est recalculée, celle de
   * l'ensemble aussi (RM-10). Le journal reçoit une « modification », chaque champ avant et après :
   * l'historique ne s'écrase pas. RM-34 suit, dans la même opération, pour l'équipement et son
   * ensemble (`liftedEndOfLife`) : jamais « autorisé » directement.
   */
  updateEquipment(id: string, input: EquipmentUpdate, key: string): EquipmentUpdated {
    return this.idempotent(key, 'equipment-update', { id, ...input }, () => {
      this.require('equipment.write');
      const eq = this.equipmentById(id);
      if (input.version !== eq.version) {
        throw new RefusedError(
          409,
          'equipment.version_conflict',
          `${eq.internalCode} a été modifié entre-temps : rechargez la fiche`,
        );
      }
      if (eq.safetyStatus === 'disposed') {
        throw new RefusedError(
          422,
          'equipment.disposed',
          `${eq.internalCode} est rebuté : sa fiche reste consultable, elle ne se modifie plus`,
        );
      }
      const refusal = creationDateRefusal(input, this.today);
      if (refusal) {
        const what = {
          manufactured_in_future: 'La date de fabrication',
          first_use_in_future: 'La date de mise en service',
          purchased_in_future: 'La date d’achat',
        }[refusal];
        throw new RefusedError(
          422,
          `equipment.${refusal}`,
          `${what} ne peut pas être dans le futur`,
        );
      }
      const model = this.modelOf(eq);
      const isSet = (modelId: string) =>
        this.data.modelComponents.some((mc) => mc.setModelId === modelId);
      let nextModel = model;
      if (input.modelId !== undefined && input.modelId !== model.id) {
        const found = this.data.models.find((m) => m.id === input.modelId);
        if (!found) throw new NotFoundError('model.not_found', 'Ce modèle n’est pas au catalogue');
        const modelRefusal = modelChangeRefusal(
          { typeId: model.typeId, isSet: isSet(model.id) },
          { typeId: found.typeId, isSet: isSet(found.id) },
        );
        if (modelRefusal === 'set') {
          throw new RefusedError(
            422,
            'equipment.model_is_set',
            `Un ensemble garde son modèle : sa composition se change sur ordinateur`,
          );
        }
        if (modelRefusal === 'other_type') {
          throw new RefusedError(
            422,
            'equipment.model_other_type',
            `${eq.internalCode} reste un ${this.typeOf(eq).name.toLocaleLowerCase('fr')} : choisissez un modèle du même type, son identifiant ne change pas`,
          );
        }
        nextModel = found;
      }
      const serialNumber = input.serialNumber?.trim();
      const keptSerial = input.serialMissingReason === undefined ? eq.serialNumber : undefined;
      const checkedSerial = serialNumber ?? keptSerial;
      if (
        checkedSerial !== undefined &&
        (serialNumber !== undefined || nextModel.manufacturerId !== model.manufacturerId)
      ) {
        const holders = this.data.equipment
          .filter((e) => e.id !== eq.id)
          .map((e) => ({
            code: e.internalCode,
            manufacturerId: e.manufacturerId,
            serialNumber: e.serialNumber,
          }));
        const duplicate = serialDuplicate(checkedSerial, nextModel.manufacturerId, holders);
        if (duplicate) {
          throw new RefusedError(
            409,
            'equipment.serial_duplicate',
            `Ce n° de série est déjà celui de ${duplicate.code}, chez le même fabricant`,
            { existingCode: duplicate.code },
          );
        }
      }

      // Tout est vérifié : on écrit, chaque champ avant et après.
      const changes: Record<string, unknown>[] = [];
      let row: EquipmentRow = { ...eq };
      const internalName = input.internalName === null ? undefined : input.internalName?.trim();
      if (input.internalName !== undefined && internalName !== eq.internalName) {
        if (internalName === undefined) delete row.internalName;
        else row.internalName = internalName;
        changes.push({
          field: 'internalName',
          ...(eq.internalName ? { from: eq.internalName } : {}),
          ...(internalName ? { to: internalName } : {}),
        });
      }
      if (nextModel.id !== model.id) {
        row = { ...row, modelId: nextModel.id, manufacturerId: nextModel.manufacturerId };
        changes.push({ field: 'model', from: model.name, to: nextModel.name });
      }
      if (
        (serialNumber !== undefined && serialNumber !== eq.serialNumber) ||
        (input.serialMissingReason !== undefined &&
          input.serialMissingReason !== eq.serialMissingReason)
      ) {
        // Le n° de série et la raison de son absence s'excluent : l'ancien des deux s'efface.
        const rest = Object.fromEntries(
          Object.entries(row).filter(([k]) => k !== 'serialNumber' && k !== 'serialMissingReason'),
        ) as Omit<EquipmentRow, 'serialNumber' | 'serialMissingReason'>;
        row =
          serialNumber !== undefined
            ? { ...rest, serialNumber }
            : { ...rest, serialMissingReason: input.serialMissingReason ?? 'to_enter' };
        changes.push({
          field: 'serialNumber',
          ...(eq.serialNumber ? { from: eq.serialNumber } : {}),
          ...(eq.serialMissingReason ? { fromMissing: eq.serialMissingReason } : {}),
          ...(serialNumber !== undefined
            ? { to: serialNumber }
            : { toMissing: input.serialMissingReason }),
        });
      }
      if (
        input.manufacturedOn !== undefined &&
        input.manufacturedOnPrecision !== undefined &&
        (input.manufacturedOn !== eq.manufacturedOn ||
          input.manufacturedOnPrecision !== eq.manufacturedOnPrecision)
      ) {
        row = {
          ...row,
          manufacturedOn: input.manufacturedOn,
          manufacturedOnPrecision: input.manufacturedOnPrecision,
        };
        changes.push({
          field: 'manufacturedOn',
          ...(eq.manufacturedOn
            ? { from: eq.manufacturedOn, fromPrecision: eq.manufacturedOnPrecision }
            : {}),
          to: input.manufacturedOn,
          precision: input.manufacturedOnPrecision,
        });
      }
      const putIntoService = input.firstUsedOn !== undefined && eq.firstUseStatus === 'never_used';
      if (
        input.firstUsedOn !== undefined &&
        input.firstUsedOnPrecision !== undefined &&
        (input.firstUsedOn !== eq.firstUsedOn ||
          input.firstUsedOnPrecision !== (eq.firstUsedOnPrecision ?? 'day'))
      ) {
        row.firstUseStatus = 'in_service';
        row.firstUsedOn = input.firstUsedOn;
        row.firstUsedOnPrecision = input.firstUsedOnPrecision;
        changes.push({
          field: 'firstUsedOn',
          ...(eq.firstUsedOn
            ? { from: eq.firstUsedOn, fromPrecision: eq.firstUsedOnPrecision ?? 'day' }
            : {}),
          to: input.firstUsedOn,
          precision: input.firstUsedOnPrecision,
        });
      }
      if (input.purchasedOn !== undefined && input.purchasedOn !== eq.purchasedOn) {
        row = { ...row, purchasedOn: input.purchasedOn };
        changes.push({
          field: 'purchasedOn',
          ...(eq.purchasedOn ? { from: eq.purchasedOn } : {}),
          to: input.purchasedOn,
        });
      }
      // [PROPOSITION du 07/12, à valider] La modalité de l'équipement, ou « comme le modèle »
      // (null) ; le journal garde la modalité effective avant et après.
      if (input.loanMode !== undefined && (input.loanMode ?? undefined) !== eq.loanModeOverride) {
        if (input.loanMode === null) delete row.loanModeOverride;
        else row.loanModeOverride = input.loanMode;
        changes.push({
          field: 'loanMode',
          from: this.loanModeOf(eq),
          to: this.loanModeOf(row),
          ...(input.loanMode === null ? { asModel: true } : {}),
        });
      }
      if (changes.length === 0) {
        throw new RefusedError(
          422,
          'equipment.no_change',
          `Rien n'a changé sur la fiche de ${eq.internalCode}`,
        );
      }
      // H124 : une fiche « À compléter » qui reçoit seulement les dates qui lui manquaient.
      const missing = this.completionOf(eq).completion?.fields ?? [];
      const completed =
        missing.length > 0 &&
        changes.every(
          (c) =>
            c['field'] === 'loanMode' ||
            (c['field'] === 'manufacturedOn' && missing.includes('manufacture_date')) ||
            (c['field'] === 'firstUsedOn' && missing.includes('first_use_date')),
        );
      const before = eq.endOfLife;
      row.version = eq.version + 1;
      row.endOfLife = this.endOfLifeOf(row);
      this.data.equipment = this.data.equipment.map((e) => (e.id === eq.id ? row : e));
      const events = [
        this.appendEvent(row, 'updated', {
          ...(completed ? { reason: 'Fiche complétée' } : {}),
          payload: { changes, endOfLife: { from: before, to: row.endOfLife } },
        }),
      ];
      // La mise en service déclarée d'un équipement qui n'avait jamais servi, comme à la création.
      if (putIntoService) events.push(this.appendEvent(row, 'put_into_service', { payload: {} }));
      const lifted = this.liftedEndOfLife(row, before);
      if (lifted) events.push(lifted);
      // RM-10 : la date limite d'un ensemble suit celle de ses composants.
      if (row.parentEquipmentId) {
        const set = this.equipmentById(row.parentEquipmentId);
        const setBefore = set.endOfLife;
        set.endOfLife = this.endOfLifeOf(set);
        const setLifted = this.liftedEndOfLife(set, setBefore);
        if (setLifted) {
          set.version += 1;
          events.push(setLifted);
        }
      }
      return { equipment: this.detailOf(row), events: events.map((e) => this.eventDto(e)) };
    });
  }

  // --- Écritures : la durée de vie d'un type créé sur téléphone (décision du 16/12, H217) ------

  /**
   * La règle demandée pour un type, sans l'écrire : comme un type existant (`referenceLifespan`),
   * ou d'après la notice du fabricant, depuis la fabrication, depuis la première utilisation, ou
   * les deux ([VALIDÉ le 16/12, Q99], `noticeLifespanDurations`). Les refus sont ceux du domaine
   * (`typeLifespanRefusal`).
   */
  private lifespanRuleOf(
    type: Pick<EquipmentTypeRow, 'id' | 'name' | 'isPpe'>,
    input: TypeLifespanCreate,
    typeHasRule: boolean,
  ): Omit<LifespanRuleRow, 'id' | 'scope' | 'validFrom'> {
    const refusal = typeLifespanRefusal({
      isPpe: type.isPpe,
      typeHasRule,
      notice: 'likeTypeId' in input ? undefined : input,
    });
    if (refusal === 'not_ppe') {
      throw new RefusedError(
        422,
        'type.not_ppe',
        `${type.name} n'est pas un EPI : sans règle, il n'a pas de date limite`,
      );
    }
    if (refusal === 'has_rule') {
      throw new RefusedError(
        409,
        'type.lifespan_present',
        `${type.name} a déjà une règle de durée de vie : la changer se fait sur ordinateur`,
      );
    }
    if (refusal === 'years_missing' || refusal === 'years_invalid') {
      throw new RefusedError(422, 'type.lifespan_years_invalid', 'Une durée de 1 à 50 ans');
    }
    if (!('likeTypeId' in input)) {
      return {
        source: 'manufacturer',
        sourceLabel: 'Notice du fabricant, saisie sur téléphone',
        durations: noticeLifespanDurations(input),
      };
    }
    const like = this.data.types.find((t) => t.id === input.likeTypeId);
    if (!like) throw new NotFoundError('type.not_found', 'Ce type n’existe pas');
    const reference = like.id === type.id ? undefined : this.referenceOf(like);
    if (!reference) {
      throw new RefusedError(
        422,
        'type.lifespan_reference_missing',
        `Le type ${like.name} n'a pas une durée de vie unique à reprendre`,
      );
    }
    return { ...reference, sourceLabel: `Comme le type ${like.name}` };
  }

  /**
   * POST /equipment-types/{id}/lifespan-rule : un type EPI qu'aucune règle ne touche (H117) en
   * reçoit une, à la portée « type » (RM-09), valide dès aujourd'hui : comme un type existant
   * (`referenceLifespan`), ou d'après la notice (`lifespanRuleOf`). La date
   * limite de ses équipements est recalculée, et celle de leurs ensembles (RM-10) ; chacun reçoit
   * une « date limite recalculée » au journal. RM-34 s'y applique comme à toute modification.
   */
  setTypeLifespan(typeId: string, input: TypeLifespanCreate, key: string): TypeLifespanCreated {
    return this.idempotent(key, 'equipment-type-lifespan', { typeId, ...input }, () => {
      this.require('equipment.write');
      const type = this.data.types.find((t) => t.id === typeId);
      if (!type) throw new NotFoundError('type.not_found', 'Ce type n’existe pas');
      const rule = this.lifespanRuleOf(type, input, this.lifespanRulesOfType(type).length > 0);
      this.data.lifespanRules.push({
        ...rule,
        id: this.newId(),
        scope: { level: 'type', typeId: type.id },
        validFrom: this.today,
      });
      const reason = `Durée de vie donnée au type ${type.name}`;
      const recalculate = (eq: EquipmentRow): boolean => {
        const before = eq.endOfLife;
        eq.endOfLife = this.endOfLifeOf(eq);
        if (JSON.stringify(before) === JSON.stringify(eq.endOfLife)) return false;
        eq.version += 1;
        if (!this.liftedEndOfLife(eq, before)) {
          this.appendEvent(eq, 'end_of_life_recalculated', {
            reason,
            payload: { from: before, to: eq.endOfLife },
          });
        }
        return true;
      };
      const units = this.data.equipment.filter((e) => this.typeOf(e).id === type.id);
      const recalculated = units.filter(recalculate).length;
      const sets = new Set(
        units.flatMap((e) => (e.parentEquipmentId ? [e.parentEquipmentId] : [])),
      );
      for (const setId of sets) recalculate(this.equipmentById(setId));
      return { type: this.typeDto(type), recalculated };
    });
  }

  /**
   * [VALIDÉ le 07/12] RM-34, après une modification de date, dans la même opération : si une fin
   * de vie disparaît, un équipement autorisé passe « à contrôler », avec son motif au journal
   * (`safetyStatusAfterDateChange`). Jamais « autorisé » directement. [HYPOTHÈSE H129] L'événement
   * est une « date limite recalculée », qui garde la date limite et le statut, avant et après.
   */
  private liftedEndOfLife(eq: EquipmentRow, before: EndOfLife): EventRow | undefined {
    const from = eq.safetyStatus;
    const to = safetyStatusAfterDateChange(from, before, eq.endOfLife, this.today);
    if (to === from) return undefined;
    eq.safetyStatus = to;
    return this.appendEvent(eq, 'end_of_life_recalculated', {
      reason: END_OF_LIFE_LIFTED_REASON,
      payload: { from: before, to: eq.endOfLife, safetyStatus: { from, to } },
    });
  }

  // --- Écritures : proposer le rebut d'un équipement en Fin de vie (07/12, H126) ---------------

  /**
   * [PROPOSITION du 07/12, H126] Un équipement en Fin de vie peut être proposé au rebut sans
   * anomalie : un composant rattaché se remplace avec son ensemble (P8), un rebut en cours ne se
   * propose pas deux fois.
   */
  private disposalProposalRefusal(eq: EquipmentRow, verdict: Verdict): string | undefined {
    if (verdict.title !== 'end_of_life') return 'disposal.not_end_of_life';
    if (eq.parentEquipmentId) return 'anomaly.attached_component';
    if (this.openDisposalOf(eq)) return 'disposal.already_open';
    return undefined;
  }

  /** POST /disposals : le rebut proposé attend un administrateur (RM-06), comme en P8. */
  proposeDisposalAtEndOfLife(input: DisposalProposal, key: string): DisposalDecided {
    return this.idempotent(key, 'disposals', input, () => {
      this.require('disposal.propose');
      const eq = this.equipmentById(input.equipmentId);
      const refusal = this.disposalProposalRefusal(eq, this.verdictOf(eq));
      if (refusal) {
        const messages: Readonly<Record<string, string>> = {
          'disposal.not_end_of_life': `${eq.internalCode} n'est pas en fin de vie : son rebut se propose depuis une anomalie`,
          'anomaly.attached_component': `${eq.internalCode} est un composant : il se remplace avec son ensemble`,
          'disposal.already_open': `${eq.internalCode} a déjà un rebut en cours`,
        };
        throw new RefusedError(
          refusal === 'disposal.already_open' ? 409 : 422,
          refusal,
          messages[refusal] ?? 'Rebut impossible',
        );
      }
      const { row, event } = this.writeDisposal(eq, input.reason.trim(), undefined);
      return {
        disposal: this.disposalDto(row),
        equipment: this.detailOf(eq),
        events: [this.eventDto(event)],
      };
    });
  }

  // --- Écritures : INV-03, créer un équipement ----------------------------------------------

  /**
   * INV-03 (sur téléphone depuis le 03/12) : un équipement à partir d'un modèle du catalogue.
   * L'identifiant suit D-24 ; un n° de série en double chez le même fabricant est refusé (RM-11) ;
   * la date de fabrication garde sa précision (RM-32) et, inconnue, laisse la date limite
   * indéterminée (RM-08). Le statut part de RM-26. L'événement « création » est écrit, puis
   * « mise en service » si sa date est donnée ; vide, elle se fixera au premier prêt.
   */
  createEquipment(input: EquipmentCreate, key: string): EquipmentCreated {
    return this.idempotent(key, 'equipment', input, () => {
      const { model, type } = this.checkCreation(input);
      if (input.serialNumber !== undefined) {
        const holders = this.data.equipment.map((e) => ({
          code: e.internalCode,
          manufacturerId: e.manufacturerId,
          serialNumber: e.serialNumber,
        }));
        const duplicate = serialDuplicate(input.serialNumber, model.manufacturerId, holders);
        if (duplicate) {
          throw new RefusedError(
            409,
            'equipment.serial_duplicate',
            `Ce n° de série est déjà celui de ${duplicate.code}, chez le même fabricant`,
            { existingCode: duplicate.code },
          );
        }
      }
      const { row, events } = this.writeEquipment(input, model, type);
      return { equipment: this.detailOf(row), events: events.map((e) => this.eventDto(e)) };
    });
  }

  /**
   * POST /equipment/batch : la quantité à la création sur téléphone (décision du 12/12), de 2 à
   * 50 unités. Mêmes vérifications qu'une création à l'unité ; chaque unité reçoit son code, à la
   * suite (D-24), et son événement « création ». Leurs n° de série sont « à saisir » (RM-11) : ils
   * se saisissent ensuite, unité par unité, dans « Modifier l'équipement ». Chaque unité est sans
   * étiquette : elles s'impriment ensemble (INV-07).
   */
  createEquipmentBatch(input: EquipmentBatchCreate, key: string): EquipmentBatchCreated {
    return this.idempotent(key, 'equipment-batch', input, () => {
      if (creationQuantityRefusal(input.quantity)) {
        throw new RefusedError(422, 'equipment.quantity_invalid', 'Une quantité de 1 à 50');
      }
      const { quantity, ...unit } = input;
      const { model, type } = this.checkCreation(unit);
      const written = Array.from({ length: quantity }, () =>
        this.writeEquipment({ ...unit, serialMissingReason: 'to_enter' }, model, type, 'batch'),
      );
      return {
        equipment: written.map(({ row }) => this.detailOf(row)),
        events: written.flatMap(({ events }) => events.map((e) => this.eventDto(e))),
      };
    });
  }

  /** INV-03 : ce qu'une création vérifie avant d'écrire, à l'unité comme en quantité. */
  private checkCreation(input: Omit<EquipmentCreate, 'serialNumber' | 'serialMissingReason'>): {
    model: ModelRow;
    type: EquipmentTypeRow;
  } {
    const model = this.data.models.find((m) => m.id === input.modelId);
    if (!model) throw new NotFoundError('model.not_found', 'Ce modèle n’est pas au catalogue');
    const type = this.data.types.find((t) => t.id === model.typeId);
    if (!type) throw new Error(`Type inconnu : ${model.name}`);
    // [HYPOTHÈSE H32] Un ensemble se crée avec ses composants : pas encore sur téléphone.
    if (this.data.modelComponents.some((mc) => mc.setModelId === model.id)) {
      throw new RefusedError(
        422,
        'equipment.model_is_set',
        `${model.name} est un ensemble : il se crée avec ses composants, sur ordinateur`,
      );
    }
    if (!this.data.sites.some((x) => x.id === input.siteId)) {
      throw new NotFoundError('site.not_found', 'Ce site n’existe pas');
    }
    if (input.locationId !== undefined) {
      const location = this.data.locations.find((l) => l.id === input.locationId);
      if (location?.siteId !== input.siteId) {
        throw new RefusedError(
          422,
          'equipment.location_not_in_site',
          'Cet emplacement n’est pas sur le site choisi',
        );
      }
    }
    const refusal = creationDateRefusal(input, this.today);
    if (refusal) {
      const what = {
        manufactured_in_future: 'La date de fabrication',
        first_use_in_future: 'La date de mise en service',
        purchased_in_future: 'La date d’achat',
      }[refusal];
      throw new RefusedError(422, `equipment.${refusal}`, `${what} ne peut pas être dans le futur`);
    }
    return { model, type };
  }

  /** INV-03 : écrit un équipement vérifié, et ses événements. */
  private writeEquipment(
    input: EquipmentCreate,
    model: ModelRow,
    type: EquipmentTypeRow,
    source: 'unit' | 'batch' = 'unit',
  ): { row: EquipmentRow; events: EventRow[] } {
    const firstUse = firstUseOnCreation(input.firstUsedOn, input.firstUsedOnPrecision);
    const lengthM = type.tracksLength ? model.lengthM : undefined;
    const row: EquipmentRow = {
      id: this.newId(),
      internalCode: nextInternalCode(
        type.code,
        this.data.equipment.map((e) => e.internalCode),
      ),
      modelId: model.id,
      manufacturerId: model.manufacturerId,
      ...(input.serialNumber !== undefined
        ? { serialNumber: input.serialNumber.trim() }
        : { serialMissingReason: input.serialMissingReason ?? 'not_provided' }),
      ...(input.manufacturedOn ? { manufacturedOn: input.manufacturedOn } : {}),
      manufacturedOnPrecision: input.manufacturedOnPrecision ?? 'day',
      ...(input.purchasedOn ? { purchasedOn: input.purchasedOn } : {}),
      ...firstUse,
      ...(lengthM !== undefined ? { lengthM } : {}),
      siteId: input.siteId,
      ...(input.locationId ? { locationId: input.locationId } : {}),
      // [HYPOTHÈSE H32] Un équipement saisi à sa création est neuf.
      physicalCondition: 'new',
      safetyStatus: initialSafetyStatus(
        type.inspectionTemplateId !== undefined,
        this.checklistMissingOf(type),
      ),
      availability: 'available',
      isLoanable: true,
      ...(input.loanMode ? { loanModeOverride: input.loanMode } : {}),
      endOfLife: { kind: 'undetermined', missing: [] },
      ...(input.purchasePriceCents ? { purchasePriceCents: input.purchasePriceCents } : {}),
      createdAt: this.clock().toISOString(),
      version: 1,
    };
    // La date limite en cache (D-22), par les règles du modèle (RM-08, RM-09, RM-32).
    row.endOfLife = this.endOfLifeOf(row);
    this.data.equipment.push(row);

    const events = [this.appendEvent(row, 'created', { payload: { source } })];
    if (firstUse.firstUseStatus === 'in_service') {
      events.push(this.appendEvent(row, 'put_into_service', { payload: {} }));
    }
    return { row, events };
  }

  // --- Écritures : P5, prêter pour une sortie perso ------------------------------------------

  /**
   * Phase D : un envoi répété avec la même clé rend la réponse déjà donnée, sans rien écrire.
   * La clé ne sert qu'une fois : pour une autre opération, un autre corps ou un autre
   * utilisateur, elle est refusée. Seules les réussites sont gardées : un refus n'a rien écrit,
   * et le renvoyer après correction le fait réexaminer.
   */
  private idempotent<T>(key: string, operation: string, input: unknown, run: () => T): T {
    const fingerprint = JSON.stringify(input);
    const known = this.replies.get(key);
    if (known) {
      if (
        known.operation !== operation ||
        known.fingerprint !== fingerprint ||
        known.userId !== this.user.id
      ) {
        throw new RefusedError(
          422,
          'idempotency.key_reused',
          'Cette clé d’idempotence a déjà servi pour une autre opération',
        );
      }
      return known.result as T;
    }
    const result = run();
    this.replies.set(key, { operation, fingerprint, userId: this.user.id, result });
    return result;
  }

  private require(permission: Permission): void {
    if (!this.can(permission)) throw new ForbiddenError(permission);
  }

  /**
   * RM-20 modifiée le 05/12 : un emprunt perso exige une date de retour ; aucune n'est dans le
   * passé ([VALIDÉ le 03/12] H9).
   */
  private checkDueOn(kind: LoanKind, dueOn: IsoDate | undefined): void {
    const refusal = dueOnRefusal(kind, dueOn, this.today);
    if (refusal === 'due_required') {
      throw new RefusedError(422, 'loan.due_required', 'Choisissez la date de retour de l’emprunt');
    }
    if (refusal === 'due_before_loan') {
      throw new RefusedError(
        422,
        'loan.due_before_loan',
        'La date de retour ne peut pas précéder le jour du prêt',
      );
    }
  }

  /**
   * Un lieu : un site, et un emplacement de ce site s'il est donné, avec la couleur qu'il donne
   * (H39). Un équipement donne le sien ; un lieu choisi est vérifié.
   */
  private placeOf(place: { siteId: string; locationId?: string | undefined }): Place {
    const site = this.data.sites.find((x) => x.id === place.siteId);
    if (!site) throw new NotFoundError('site.not_found', 'Ce site n’existe pas');
    const location =
      place.locationId === undefined
        ? undefined
        : this.data.locations.find((l) => l.id === place.locationId);
    if (place.locationId !== undefined && location?.siteId !== site.id) {
      throw new RefusedError(
        422,
        'place.location_not_in_site',
        'Cet emplacement n’est pas sur le site choisi',
      );
    }
    return {
      siteId: site.id,
      siteName: site.name,
      ...(location ? { locationId: location.id, locationName: location.name } : {}),
      ...this.placeColorOf(site.id, location?.id),
    };
  }

  /**
   * Le lieu de retour noté au prêt, facultatif (OPS-03, H90). Décision du club du 06/12 (H119) :
   * seulement sur un site qui prête du matériel, au prêt perso comme à la remise d'une sortie
   * officielle. L'API refuse elle-même : l'écran, qui ne propose que ces sites, n'est pas la garde.
   */
  private returnPlaceOf(
    choice: { siteId: string; locationId?: string | undefined } | undefined,
  ): Place | undefined {
    if (!choice) return undefined;
    const place = this.placeOf(choice);
    const site = this.data.sites.find((x) => x.id === place.siteId);
    if (site && !site.lendsEquipment) {
      throw new RefusedError(
        422,
        'loan.return_site_not_lending',
        `${site.name} ne prête pas de matériel\u00a0: choisissez un lieu de retour sur un site qui prête`,
      );
    }
    return place;
  }

  /** « Aplemont · Coffre », ou le site seul. */
  private placeText(place: Place): string {
    return place.locationName ? `${place.siteName} · ${place.locationName}` : place.siteName;
  }

  private borrowerById(id: string): BorrowerRow {
    const borrower = this.data.borrowers.find((b) => b.id === id);
    if (!borrower) throw new NotFoundError('borrower.not_found', `Aucun emprunteur ${id}`);
    return borrower;
  }

  /** RM-18 : l'exercice dont la participation est vérifiée pour un prêt perso aujourd'hui. */
  private get currentFiscalYear(): number {
    const year = participationFiscalYear(
      'personal',
      this.today,
      this.data.settings.fiscalYearStartMonth,
    );
    if (year === undefined) throw new Error('RM-18 : un prêt perso vérifie un exercice');
    return year;
  }

  private hasParticipation(borrowerId: string, fiscalYear: number): boolean {
    return this.data.participations.some(
      (p) => p.borrowerId === borrowerId && p.fiscalYear === fiscalYear,
    );
  }

  /**
   * Vérifie une participation à enregistrer ; rien n'est écrit. Décision du 08/12 (H171) : la
   * cotisation emprunt, c'est-à-dire la participation, d'un emprunteur sans majorité confirmée est
   * refusée. Un emprunteur créé au prêt (`undefined`) est majeur : le club le crée (H173).
   */
  private checkParticipation(borrower: BorrowerRow | undefined, input: ParticipationCreate): void {
    const year = this.currentFiscalYear;
    if (borrower && contributionRefusal(borrower.adultConfirmedOn !== undefined)) {
      throw new RefusedError(
        422,
        'participation.not_adult',
        `La majorité de ${borrower.firstName} ${borrower.lastName} n’est pas confirmée : sa cotisation emprunt ne peut pas être notée`,
      );
    }
    if (borrower && this.hasParticipation(borrower.id, year)) {
      throw new RefusedError(
        409,
        'participation.already_recorded',
        `${borrower.firstName} ${borrower.lastName} a déjà une participation enregistrée pour l'exercice ${fiscalYearLabel(year)}`,
      );
    }
    // [HYPOTHÈSE H9] Un paiement déclaré ne peut pas être postérieur à sa saisie.
    if (compareDates(input.paidOn, this.today) > 0) {
      throw new RefusedError(
        422,
        'participation.paid_in_future',
        'La date de paiement déclarée ne peut pas être dans le futur',
      );
    }
  }

  private writeParticipation(borrowerId: string, input: ParticipationCreate): ParticipationRow {
    const row: ParticipationRow = {
      id: this.newId(),
      borrowerId,
      fiscalYear: this.currentFiscalYear,
      paidOn: input.paidOn,
      // RM-18 : montant paramétrable ; sans montant déclaré, celui du club.
      amountCents: input.amountCents ?? this.data.settings.participationAmountCents,
      recordedBy: this.user.id,
    };
    this.data.participations.push(row);
    return row;
  }

  private participationDto(row: ParticipationRow): ParticipationDto {
    const recordedBy = this.person(row.recordedBy);
    if (!recordedBy) throw new Error(`Auteur inconnu : ${row.id}`);
    return {
      id: row.id,
      borrowerId: row.borrowerId,
      fiscalYear: row.fiscalYear,
      paidOn: row.paidOn,
      amountCents: row.amountCents,
      recordedBy,
    };
  }

  /**
   * GET /borrowers (OPS-03, étape 2) : par nom ou prénom, sans accents ni casse, triés par nom.
   * Chacun avec sa participation de l'exercice en cours (RM-18) : l'écran ne la calcule pas.
   */
  searchBorrowers(query: BorrowerSearchQuery): BorrowerSearchResult {
    const fold = (text: string) =>
      text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
    const q = query.q ? fold(query.q) : '';
    const year = this.currentFiscalYear;
    // Le filtre « Emprunteur » de l'inventaire ne propose que ceux qui ont un emprunt en cours.
    const onLoan = new Set(
      this.data.loans.filter((l) => l.status === 'open').map((l) => l.borrowerId),
    );
    const items = this.data.borrowers
      .filter((b) => query.id === undefined || b.id === query.id)
      .filter((b) => q === '' || fold(`${b.firstName} ${b.lastName}`).includes(q))
      .filter((b) => !query.onLoan || onLoan.has(b.id))
      .sort(
        (a, b) =>
          a.lastName.localeCompare(b.lastName, 'fr') ||
          a.firstName.localeCompare(b.firstName, 'fr'),
      )
      .slice(0, query.limit)
      .map((b) => ({
        id: b.id,
        firstName: b.firstName,
        lastName: b.lastName,
        kind: b.kind,
        participationRecorded: this.hasParticipation(b.id, year),
        ...personalLoanRefusalOf(b),
        acceptedReservations: this.acceptedReservationsOf(b.id),
      }));
    return {
      fiscalYear: year,
      participationAmountCents: this.data.settings.participationAmountCents,
      items,
    };
  }

  /** POST /borrowers/{id}/participations (RM-18, OPS-13). */
  recordParticipation(
    borrowerId: string,
    input: ParticipationCreate,
    key: string,
  ): ParticipationDto {
    return this.idempotent(key, `participations:${borrowerId}`, input, () => {
      const b = this.borrowerById(borrowerId);
      this.checkParticipation(b, input);
      return this.participationDto(this.writeParticipation(b.id, input));
    });
  }

  /**
   * POST /loans/preview ([PROPOSITION de Guillaume du 06/12], H112) : les réservations que ce prêt
   * perso entamerait, sans rien écrire. La période va d'aujourd'hui au retour prévu, plus la marge
   * du club (H113) ; les unités prêtables se comptent comme la disponibilité d'une sortie
   * (RM-16, RM-27). Un avertissement, jamais un refus : la règle est `reservationsAtRisk`.
   */
  previewLoan(input: LoanPreviewRequest): LoanPreview {
    this.require('loan.write');
    const marginDays = this.data.settings.outingMarginDays;
    const units = input.equipmentIds.map((id) => this.equipmentById(id));
    // Q75 (réponse du club du 12/12) [VALIDÉ le 12/12] : au retrait, le prêté comparé au réservé,
    // type par type, sans bloquer ; on peut prêter plus que réservé.
    const reservation = this.data.reservations.find(
      (r) => r.id === input.reservationId && r.kind === 'personal',
    );
    const progress = reservation
      ? {
          reservationProgress: handoverProgress(
            reservation.lines,
            units.map((eq) => this.typeOf(eq).id),
          ).map((p) => ({ ...p, typeName: this.typeName(p.typeId) })),
        }
      : {};
    // Sans date, ou une date déjà refusée par le prêt (RM-20, H9) : aucun avertissement.
    if (input.dueOn === undefined || dueOnRefusal('personal', input.dueOn, this.today)) {
      return { marginDays, reservationWarnings: [], ...progress };
    }
    const dueOn = input.dueOn;
    const pairs = new Map<string, { siteId: string; typeId: string }>();
    for (const eq of units) {
      const typeId = this.typeOf(eq).id;
      pairs.set(`${eq.siteId}|${typeId}`, { siteId: eq.siteId, typeId });
    }
    const loanable = [...pairs.values()].map((p) => ({
      ...p,
      count: this.officialLoanableUnits(p.siteId, p.typeId).length,
    }));
    const risks = reservationsAtRisk({
      loanedOn: this.today,
      dueOn,
      marginDays,
      // Décision du 06/12 : la marge du modèle, sinon celle du club (H120).
      units: units.map((eq) => ({
        siteId: eq.siteId,
        typeId: this.typeOf(eq).id,
        marginDays: modelOutingMarginDays(this.modelOf(eq).outingMarginDays, marginDays),
      })),
      loanable,
      // P11, étape 6 : la réservation que ce prêt retire ne s'avertit pas d'elle-même (H166).
      claims: this.reservationClaims().filter(
        (c) => input.reservationId === undefined || c.reservationId !== input.reservationId,
      ),
    });
    return {
      marginDays,
      ...progress,
      reservationWarnings: risks.map((r) => ({
        siteId: r.siteId,
        siteName: this.siteName(r.siteId),
        typeId: r.typeId,
        typeName: this.typeName(r.typeId),
        reserved: r.reserved,
        loanableAfter: r.loanableAfter,
        outings: r.claims.map((c) => {
          const outing = this.data.outings.find((o) => o.id === c.outingId);
          return {
            ...(outing ? { outingId: outing.id } : {}),
            title:
              outing?.title ??
              (c.reservationId &&
              this.data.reservations.find((r) => r.id === c.reservationId)?.kind === 'personal'
                ? 'Sortie perso'
                : 'Réservation'),
            startOn: c.period.startOn,
            endOn: c.period.endOn,
          };
        }),
      })),
    };
  }

  /**
   * POST /loans, sortie perso (P5). Dans l'ordre : l'emprunteur (majeur, Q76), le verdict de chaque équipement
   * (evaluateVerdict pour un prêt perso, rien d'autre : RM-03, RM-17, H4), la date de retour, la
   * participation saisie sur place. Tout est vérifié avant la première écriture.
   *
   * RM-18 modifiée le 03/12 : sans participation pour l'exercice, le prêt est enregistré avec un
   * avertissement, noté aussi dans l'événement « emprunt » de chaque équipement (H12).
   * Enfin, si l'adresse de l'emprunteur est connue, l'email du matériel emprunté est rangé dans
   * la boîte d'envoi (phase B, section 8).
   */
  recordPersonalLoan(input: PersonalLoanCreate, key: string): LoanCreated {
    return this.idempotent(key, 'loans', input, () => {
      const choice = input.borrower;
      if (choice.mode === 'new' || input.participation) this.require('borrower.write');
      // L'emprunteur choisi, ou celui à créer sur place.
      const who = choice.mode === 'existing' ? this.borrowerById(choice.id) : choice;
      const existing = 'id' in who ? who : undefined;
      // Décision du 08/12 (Q76) : un mineur n'emprunte pas pour une sortie perso. Un emprunteur
      // créé au prêt est majeur : le club le crée (H173).
      if (existing && personalLoanRefusal(existing.adultConfirmedOn !== undefined)) {
        throw new RefusedError(
          422,
          'loan.borrower_not_adult',
          `La majorité de ${existing.firstName} ${existing.lastName} n’est pas confirmée : un mineur n’emprunte pas pour une sortie perso`,
        );
      }

      const lines = input.lines.map((l) => {
        const eq = this.equipmentById(l.equipmentId);
        return { eq, accessMode: l.accessMode, verdict: this.verdictOf(eq, 'personal') };
      });
      const refused: LoanRefusedProblem['lines'] = lines
        .filter((l) => !l.verdict.loanable)
        .map((l) => ({ equipmentId: l.eq.id, code: l.eq.internalCode, verdict: l.verdict }));
      if (refused.length > 0) {
        throw new RefusedError(
          422,
          'loan.not_loanable',
          `Non prêtable pour une sortie perso : ${refused.map((r) => r.code).join(', ')}`,
          { lines: refused },
        );
      }

      // RM-20 modifiée le 05/12 : une date de retour, jamais dans le passé (H9).
      this.checkDueOn('personal', input.dueOn);
      const returnPlace = this.returnPlaceOf(input.returnPlace);
      // P11, étape 6 : la réservation acceptée que ce retrait solde (H166).
      const reservation = this.attachableReservation(input.reservationId, existing?.id);

      const year = this.currentFiscalYear;
      if (input.participation) {
        this.checkParticipation(existing, input.participation);
      }
      const participationMissing =
        !input.participation && (!existing || !this.hasParticipation(existing.id, year));
      this.checkPhotos(input.photos);
      const warnings: LoanWarning[] = participationMissing
        ? [{ code: 'participation_missing', fiscalYear: year }]
        : [];

      // Tout est vérifié : on écrit.
      const borrower = 'id' in who ? who : this.writeBorrower(who);
      const participation = input.participation
        ? this.writeParticipation(borrower.id, input.participation)
        : undefined;
      // Décision du 12/12 : tout prêt perso est une sortie perso (P5). Sans réservation, le prêt
      // crée la sienne, retirée, aux dates du prêt, sans champ de plus au formulaire.
      const outingId = reservation?.id ?? this.newId();
      const loan: LoanRow = {
        id: this.newId(),
        kind: 'personal',
        borrowerId: borrower.id,
        reservationId: outingId,
        handedOverBy: this.user.id,
        loanedOn: this.today,
        dueOn: input.dueOn,
        ...(returnPlace
          ? {
              returnPlace: {
                siteId: returnPlace.siteId,
                ...(returnPlace.locationId ? { locationId: returnPlace.locationId } : {}),
              },
            }
          : {}),
        status: 'open',
        lines: lines.map((l) => ({ equipmentId: l.eq.id })),
      };
      // OPS-03, 05/12 : le lieu d'emprunt est celui de chaque équipement au moment du prêt.
      const loanPlaces = [...new Set(lines.map((l) => this.placeText(this.placeOf(l.eq))))];
      this.data.loans.push(loan);
      if (reservation)
        this.replaceReservation({ ...reservation, status: 'fulfilled', loanId: loan.id });
      else
        this.data.reservations.push(
          this.outingOfLoan(
            outingId,
            loan,
            lines.map((l) => l.eq),
          ),
        );
      const photos = this.attachPhotos(input.photos, { loanId: loan.id });
      const events = lines.flatMap((l) =>
        this.lend(l.eq, loan, l.accessMode, participationMissing ? year : undefined),
      );
      const email = borrower.email
        ? this.queueEmail([loan.id], {
            to: borrower.email,
            subject: `${this.data.settings.clubName} : matériel emprunté le ${formatDate(loan.loanedOn)}`,
            greeting: `Bonjour ${borrower.firstName},`,
            intro: `Voici le matériel que vous avez emprunté le ${formatDate(loan.loanedOn)} :`,
            items: lines.map((l) => ({
              code: l.eq.internalCode,
              designation: this.typeOf(l.eq).name,
            })),
            // Validé le 03/12 : la date de retour, obligatoire depuis le 05/12 (RM-20). Puis le lieu
            // d'emprunt et le lieu de retour s'il est renseigné (OPS-03, 05/12).
            outro: [
              `Date de retour prévue : ${formatDate(input.dueOn)}.`,
              `${loanPlaces.length > 1 ? "Lieux d'emprunt" : "Lieu d'emprunt"} : ${loanPlaces.join(', ')}.`,
              ...(returnPlace ? [`Lieu de retour : ${this.placeText(returnPlace)}.`] : []),
            ].join('\n'),
          })
        : null;

      if (input.fromBasket) this.dropFromBasket(lines.map((l) => l.eq));
      const handedOverBy = this.person(loan.handedOverBy);
      if (!handedOverBy) throw new Error(`Auteur inconnu : ${loan.id}`);
      return {
        loan: {
          id: loan.id,
          kind: 'personal',
          borrowerId: borrower.id,
          reservationId: outingId,
          handedOverBy,
          loanedOn: loan.loanedOn,
          dueOn: input.dueOn,
          ...(returnPlace ? { returnPlace } : {}),
          lines: lines.map((l) => ({ equipmentId: l.eq.id, code: l.eq.internalCode })),
          photos,
        },
        ...(participation ? { participation: this.participationDto(participation) } : {}),
        warnings,
        events: events.map((e) => this.eventDto(e)),
        email,
      };
    });
  }

  /**
   * Décision du 12/12 [VALIDÉ le 12/12] : la sortie perso d'un prêt sans réservation, « Sortie
   * perso de P. Nom », retirée dès sa création, du jour du prêt à sa date de retour, sans lieu de
   * la sortie (le formulaire du prêt n'en a pas). [HYPOTHÈSE H191] Son lieu d'emprunt est le site
   * du premier équipement prêté ; son matériel, les équipements prêtés, comptés par type.
   */
  private outingOfLoan(id: string, loan: LoanRow, items: readonly EquipmentRow[]): ReservationRow {
    const [first] = items;
    if (!first) throw new Error(`Emprunt vide : ${loan.id}`);
    const counts = new Map<string, number>();
    for (const eq of items) {
      const typeId = this.typeOf(eq).id;
      counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
    }
    return {
      id,
      kind: 'personal',
      borrowerId: loan.borrowerId,
      siteId: first.siteId,
      requestedSiteIds: [first.siteId],
      startOn: loan.loanedOn,
      endOn: loan.dueOn ?? loan.loanedOn,
      status: 'fulfilled',
      createdBy: loan.handedOverBy,
      createdAt: this.clock().toISOString(),
      createdByLoan: true,
      loanId: loan.id,
      lines: [...counts].map(([typeId, quantity]) => ({ typeId, quantity })),
    };
  }

  // --- Écritures : P6, enregistrer un retour -------------------------------------------------

  private equipmentByCode(code: string): EquipmentRow {
    const eq = this.data.equipment.find((e) => e.internalCode === code);
    if (!eq) {
      throw new NotFoundError('equipment.not_found', `Aucun équipement ${code} dans l'inventaire`);
    }
    return eq;
  }

  /**
   * P6 : les codes rattachés à leurs emprunts en cours (planReturn), et ceux qui ne peuvent pas
   * être rendus. Un composant rattaché n'est sur aucune ligne : il suit son ensemble (RM-29).
   */
  private returnPlanOf(codes: readonly string[]) {
    for (const code of codes) this.equipmentByCode(code);
    const openLoans = this.data.loans.filter((l) => l.status === 'open');
    const openLines = openLoans.flatMap((loan) =>
      loan.lines
        .filter((line) => line.returnedOn === undefined)
        .map((line) => ({
          loanId: loan.id,
          code: this.equipmentById(line.equipmentId).internalCode,
        })),
    );
    const plan = planReturn(codes, openLines);
    const refused: ReturnRefusal[] = plan.notOnLoan.map((code) => {
      const eq = this.equipmentByCode(code);
      const set = eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : undefined;
      return set
        ? { code, reason: 'attached_to_set', setCode: set.internalCode }
        : { code, reason: 'not_on_loan' };
    });
    const loans = plan.loans.map((p) => {
      const loan = openLoans.find((l) => l.id === p.loanId);
      if (!loan) throw new Error(`Emprunt inconnu : ${p.loanId}`);
      return {
        loan,
        returned: p.returned.map((c) => this.equipmentByCode(c)),
        missing: p.missing.map((c) => this.equipmentByCode(c)),
      };
    });
    return { loans, refused };
  }

  private returnItem(eq: EquipmentRow): ReturnItem {
    return {
      equipmentId: eq.id,
      code: eq.internalCode,
      typeName: this.typeOf(eq).name,
      modelName: this.modelOf(eq).name,
      // Q104 [VALIDÉ le 16/12] : le nom interne, sous le modèle, sur les écrans d'opération.
      ...(eq.internalName ? { internalName: eq.internalName } : {}),
    };
  }

  private returnLoanDto(
    loan: LoanRow,
    returned: readonly EquipmentRow[],
    missing: readonly EquipmentRow[],
  ): ReturnLoan {
    const borrower = this.borrowerById(loan.borrowerId);
    const outing = this.data.outings.find((o) => o.id === loan.outingId);
    return {
      loanId: loan.id,
      kind: loan.kind,
      loanedOn: loan.loanedOn,
      ...(loan.dueOn ? { dueOn: loan.dueOn } : {}),
      borrowerId: borrower.id,
      // Phase B, section 7 : le nom de l'emprunteur seulement avec borrower.read.
      ...(this.can('borrower.read')
        ? { borrowerName: `${borrower.firstName} ${borrower.lastName}` }
        : {}),
      ...(outing
        ? { outing: { id: outing.id, title: outing.title, startOn: outing.startOn } }
        : {}),
      ...(loan.returnPlace ? { returnPlace: this.placeOf(loan.returnPlace) } : {}),
      returned: returned.map((eq) => this.returnItem(eq)),
      missing: missing.map((eq) => this.returnItem(eq)),
    };
  }

  /** POST /returns/preview (OPS-04) : ce qui revient, ce qui manque ; rien n'est écrit. */
  previewReturn(input: ReturnPreviewRequest): ReturnPreview {
    const { loans, refused } = this.returnPlanOf(input.codes);
    return {
      loans: loans.map((l) => this.returnLoanDto(l.loan, l.returned, l.missing)),
      refused,
    };
  }

  /**
   * POST /returns (P6, RM-21). Les codes sont rattachés à leurs emprunts ; tout est vérifié avant
   * la première écriture, et un seul code qui n'est pas en cours d'emprunt refuse le retour entier.
   *
   * Puis, ensemble (D-09) : les rendus redeviennent disponibles avec leurs composants (section 4,
   * RM-29) et chacun reçoit son événement « retour » ; les manquants restent empruntés ; un
   * emprunt sans manquant est clos. Un problème signalé ouvre une anomalie liée à son emprunt,
   * qui immobilise selon Q39 et la section 4. Pour chaque emprunteur touché : l'email de ses
   * manquants s'il en a et si son adresse est connue (aucun email sans manquant), et l'alerte
   * d'une participation toujours absente pour un prêt perso (RM-18).
   */
  /**
   * OPS-08 : l'anomalie d'un problème signalé, au retour ou depuis la fiche. Q39 fixe
   * l'immobilisation ; la section 4 fait passer Autorisé ou À contrôler à Immobilisé, et rien ne
   * change sinon (RM-04, H15). Les photos sont jointes à l'anomalie (D-23). Ajoute au journal
   * « anomalie signalée », puis « immobilisation » si le statut change.
   */
  private openAnomaly(
    eq: EquipmentRow,
    problem: ReturnProblem,
    origin: { loanId?: string; accessMode: AccessMode },
    events: EventRow[],
  ): Omit<ReturnAnomaly, 'loanId'> {
    const immobilizing = anomalyImmobilizes(problem.severity, problem.immobilize);
    const anomaly: AnomalyRow = {
      id: this.newId(),
      equipmentId: eq.id,
      reportedBy: this.user.id,
      reportedOn: this.today,
      description: problem.description,
      severity: problem.severity,
      nature: problem.nature,
      ...(problem.physicalCondition
        ? { declaredCondition: problem.physicalCondition, declaredBy: this.user.id }
        : {}),
      immobilizing,
      ...(origin.loanId ? { loanId: origin.loanId } : {}),
      status: 'open',
    };
    this.data.anomalies.push(anomaly);
    const photos = this.attachPhotos(problem.photos, { anomalyId: anomaly.id });
    // [VALIDÉ le 07/12] Un dégât constaté : l'état physique déclaré devient celui de
    // l'équipement, un constat sans effet sur le verdict (RM-01) ; l'événement garde l'avant et
    // l'après, et la nature. Un événement subi ou autre ne change pas l'état.
    const condition = problem.physicalCondition;
    const conditionChange =
      condition === undefined ? undefined : { from: eq.physicalCondition, to: condition };
    if (condition !== undefined && condition !== eq.physicalCondition) {
      eq.physicalCondition = condition;
      eq.version += 1;
    }
    events.push(
      this.appendEvent(eq, 'anomaly_reported', {
        ...origin,
        anomalyId: anomaly.id,
        payload: {
          description: problem.description,
          nature: problem.nature,
          severity: problem.severity,
          ...(conditionChange ? { physicalCondition: conditionChange } : {}),
        },
      }),
    );
    const after = safetyStatusAfterAnomaly(eq.safetyStatus, immobilizing);
    if (after !== eq.safetyStatus) {
      eq.safetyStatus = after;
      eq.version += 1;
      events.push(
        this.appendEvent(eq, 'immobilized', {
          ...origin,
          anomalyId: anomaly.id,
          reason: problem.description,
          payload: {},
        }),
      );
    }
    return {
      id: anomaly.id,
      equipmentId: eq.id,
      code: eq.internalCode,
      typeName: this.typeOf(eq).name,
      description: anomaly.description,
      nature: problem.nature,
      severity: problem.severity,
      immobilizing,
      photos,
    };
  }

  /**
   * [VALIDÉ le 07/12, remplace la règle de la PR #45] L'état physique d'un signalement, au
   * retour ou depuis la fiche : demandé pour un dégât constaté, parmi Usé, Endommagé et Hors
   * d'usage ; absent pour un événement subi ou autre, qui ne change pas l'état.
   */
  private checkProblemCondition(code: string, problem: ReturnProblem): void {
    const refusal = anomalyConditionRefusal(problem.nature, problem.physicalCondition);
    if (!refusal) return;
    const messages = {
      physical_condition_required: `${code} : un dégât constaté demande l'état physique constaté`,
      physical_condition_not_allowed: `${code} : un dégât constaté note Usé, Endommagé ou Hors d'usage`,
      physical_condition_unexpected: `${code} : un événement subi ou une autre nature ne change pas l'état physique`,
    } as const;
    throw new RefusedError(422, `anomaly.${refusal}`, messages[refusal]);
  }

  /** OPS-08 depuis la fiche : ce qui empêche le signalement ([HYPOTHÈSE H55]). */
  private reportRefusalOf(eq: EquipmentRow): ReportRefusal | undefined {
    const parent = eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : undefined;
    return reportRefusal({
      // RM-29 : un composant rattaché suit la disponibilité de son ensemble.
      availability: (parent ?? eq).availability,
      safetyStatus: eq.safetyStatus,
    });
  }

  /**
   * POST /anomalies : signaler une anomalie depuis la fiche (OPS-08). Section 7 : `anomaly.report`,
   * lecteur compris. [VALIDÉ H56, 04/12] L'immobilisation imposée par Q39 est une règle ; immobiliser
   * une anomalie mineure est l'action « Immobiliser », qui demande `safety.restrict`. L'événement
   * nomme la personne qui signale.
   */
  reportAnomaly(input: AnomalyReport, key: string): AnomalyReported {
    return this.idempotent(key, 'anomalies', input, () => {
      for (const permission of reportPermissions(
        input.problem.severity,
        input.problem.immobilize,
      )) {
        this.require(permission);
      }
      const eq = this.equipmentById(input.equipmentId);
      const refusal = this.reportRefusalOf(eq);
      if (refusal) {
        const messages: Readonly<Record<ReportRefusal, string>> = {
          disposed: `${eq.internalCode} est rebuté : il n'y a plus rien à signaler`,
          in_maintenance: `${eq.internalCode} est en maintenance : ce qui revient se constate au retour de maintenance`,
        };
        throw new RefusedError(409, `anomaly.${refusal}`, messages[refusal]);
      }
      this.checkProblemCondition(eq.internalCode, input.problem);
      this.checkPhotos(input.problem.photos);

      // Tout est vérifié : on écrit.
      const events: EventRow[] = [];
      const anomaly = this.openAnomaly(eq, input.problem, { accessMode: input.accessMode }, events);
      return {
        anomaly,
        equipment: this.detailOf(eq),
        events: events.map((e) => this.eventDto(e)),
      };
    });
  }

  recordReturn(input: ReturnCreate, key: string): ReturnRecorded {
    return this.idempotent(key, 'returns', input, () => {
      const { loans, refused } = this.returnPlanOf(input.lines.map((l) => l.code));
      if (refused.length > 0) {
        throw new RefusedError(
          422,
          'return.not_on_loan',
          `Pas en cours d'emprunt : ${refused.map((r) => r.code).join(', ')}`,
          { lines: refused },
        );
      }
      const problems = input.lines.flatMap((l) =>
        l.problem ? [{ ...l, problem: l.problem }] : [],
      );
      if (problems.length > 0) this.require('anomaly.report');
      for (const p of problems) this.checkProblemCondition(p.code, p.problem);
      if (problems.some((p) => anomalyImmobilizes(p.problem.severity, p.problem.immobilize))) {
        this.require('safety.restrict');
      }
      this.checkPhotos(problems.flatMap((p) => p.problem.photos ?? []));

      // Tout est vérifié : on écrit.
      const events: EventRow[] = [];
      for (const { loan, returned } of loans) {
        for (const eq of returned) {
          const line = loan.lines.find(
            (l) => l.equipmentId === eq.id && l.returnedOn === undefined,
          );
          if (!line) throw new Error(`Ligne introuvable : ${eq.internalCode}`);
          line.returnedOn = this.today;
          line.receivedBy = this.user.id;
          for (const row of [eq, ...this.componentsOf(eq)]) {
            row.availability = 'available';
            row.version += 1;
          }
          // RM-21 : par scan ; un code saisi à la main compte comme un scan (H7).
          events.push(
            this.appendEvent(eq, 'returned', { loanId: loan.id, accessMode: 'scan', payload: {} }),
          );
        }
        if (loan.lines.every((l) => l.returnedOn !== undefined)) loan.status = 'closed';
      }

      const anomalies: ReturnAnomaly[] = problems.map(({ code, problem }) => {
        const eq = this.equipmentByCode(code);
        const loanId = loans.find((l) => l.returned.includes(eq))?.loan.id;
        if (!loanId) throw new Error(`Emprunt introuvable : ${code}`);
        // RM-21 : par scan ; un code saisi à la main compte comme un scan (H7).
        return { ...this.openAnomaly(eq, problem, { loanId, accessMode: 'scan' }, events), loanId };
      });

      // Pour chaque emprunteur touché, dans l'ordre des scans.
      const borrowerIds = [...new Set(loans.map((l) => l.loan.borrowerId))];
      const warnings: ReturnWarning[] = [];
      const emails: ReturnRecorded['emails'] = [];
      for (const borrowerId of borrowerIds) {
        const borrower = this.borrowerById(borrowerId);
        const own = loans.filter((l) => l.loan.borrowerId === borrowerId);
        const name = this.can('borrower.read')
          ? { borrowerName: `${borrower.firstName} ${borrower.lastName}` }
          : {};
        // RM-18 : l'alerte au retour rappelle la participation de l'exercice du prêt perso.
        const years = new Set(
          own.flatMap(({ loan }) => {
            const year = participationFiscalYear(
              loan.kind,
              loan.loanedOn,
              this.data.settings.fiscalYearStartMonth,
            );
            return year === undefined || this.hasParticipation(borrowerId, year) ? [] : [year];
          }),
        );
        for (const fiscalYear of years) {
          warnings.push({ code: 'participation_missing', borrowerId, ...name, fiscalYear });
        }
        // Phase B, section 8 : la liste des manquants ; aucun email sans manquant.
        const missing = own.flatMap((l) => l.missing);
        if (missing.length > 0 && borrower.email) {
          const email = this.queueEmail(
            own.map((l) => l.loan.id),
            {
              to: borrower.email,
              subject: `${this.data.settings.clubName} : matériel non rendu le ${formatDate(this.today)}`,
              greeting: `Bonjour ${borrower.firstName},`,
              intro: `Votre retour du ${formatDate(this.today)} est enregistré. Ce matériel n'a pas été rendu et reste emprunté à votre nom :`,
              items: missing.map((eq) => ({
                code: eq.internalCode,
                designation: this.typeOf(eq).name,
              })),
            },
          );
          emails.push({ borrowerId, email });
        }
      }

      if (input.fromBasket) {
        this.dropFromBasket(input.lines.map((l) => this.equipmentByCode(l.code)));
      }
      const receivedBy = this.person(this.user.id);
      if (!receivedBy) throw new Error('Utilisateur inconnu');
      return {
        returnedOn: this.today,
        recordedAt: this.clock().toISOString(),
        receivedBy,
        loans: loans.map((l) => ({
          ...this.returnLoanDto(l.loan, l.returned, l.missing),
          closed: l.loan.status === 'closed',
        })),
        anomalies,
        warnings,
        emails,
        events: events.map((e) => this.eventDto(e)),
      };
    });
  }

  // --- Écritures : P7, contrôler un équipement -----------------------------------------------

  /**
   * D-11 : enregistrer un contrôle demande la permission inspection.record d'un rôle, et une
   * habilitation EPI valide le jour du contrôle (isQualifiedOn). Le refus dit ce qui manque.
   */
  private requireQualified(
    message = 'Enregistrer un contrôle demande une habilitation EPI valide à la date du contrôle',
  ): void {
    const user = this.user;
    if (!user.roles.some((r) => ROLE_PERMISSIONS[r].includes('inspection.record'))) {
      throw new ForbiddenError('inspection.record');
    }
    if (!isQualifiedOn(user.qualifications, this.today)) {
      throw new ForbiddenError('inspection.record', 'inspection.not_qualified', message);
    }
  }

  private templateRowOf(eq: EquipmentRow): InspectionTemplateRow | undefined {
    const id = this.typeOf(eq).inspectionTemplateId;
    return id === undefined ? undefined : this.data.inspectionTemplates.find((t) => t.id === id);
  }

  /**
   * La liste appliquée à l'équipement (P7, étape 5) : ses points, puis ceux de chaque composant
   * rattaché, dans l'ordre des codes ([HYPOTHÈSE H27], appliedChecklist).
   */
  private checklistOf(eq: EquipmentRow): ChecklistPoint[] {
    const template = this.templateRowOf(eq);
    if (!template) return [];
    const components = [...this.componentsOf(eq)].sort((a, b) =>
      a.internalCode < b.internalCode ? -1 : 1,
    );
    const byId = new Map(components.map((c) => [c.id, c]));
    const targets = components.map((c) => ({ id: c.id, typeId: this.typeOf(c).id }));
    return appliedChecklist(template.items, targets).map((p) => {
      const component = p.componentId ? byId.get(p.componentId) : undefined;
      return { order: p.order, label: p.label, ...(component ? { component } : {}) };
    });
  }

  /** Un point de la liste, tel que le contrat le décrit. */
  private checklistItemDto(item: ChecklistPoint): InspectionTemplateItem {
    const c = item.component;
    return {
      order: item.order,
      label: item.label,
      ...(c
        ? {
            component: {
              code: c.internalCode,
              typeName: this.typeOf(c).name,
              modelName: this.modelOf(c).name,
            },
          }
        : {}),
    };
  }

  /**
   * P7 : la liste de points à appliquer, ou le refus du contrôle avec sa raison. Q22 : un type
   * sans liste de points est refusé ; l'API n'invente aucun critère.
   */
  private inspectableTemplate(
    eq: EquipmentRow,
    anomaly?: AnomalyRow,
  ): {
    template: InspectionTemplateRow;
    checklist: ChecklistPoint[];
  } {
    const template = this.templateRowOf(eq);
    const checklist = this.checklistOf(eq);
    const refusal = inspectionRefusal({
      hasTemplate: template !== undefined,
      checklistSize: checklist.length,
      isComponent: eq.parentEquipmentId !== undefined,
      recordedStatus: eq.safetyStatus,
      // [HYPOTHÈSE H43] Lié à une anomalie, le contrôle porte sur l'équipement qu'elle vise, ou
      // sur l'ensemble du composant qu'elle vise (P7, RM-29).
      openAnomaly: anomaly
        ? anomaly.status === 'open' && this.targetOf(anomaly).id === eq.id
        : this.hasOpenAnomaly(eq),
      forAnomaly: anomaly !== undefined,
      disposalProposed: this.openDisposalOf(eq)?.status === 'proposed',
    });
    const code = eq.internalCode;
    const typeName = this.typeOf(eq).name;
    switch (refusal) {
      case undefined:
        if (!template) throw new Error(`Modèle de contrôle absent : ${code}`);
        return { template, checklist };
      case 'disposed':
        throw new RefusedError(
          422,
          'inspection.disposed',
          `${code} est rebuté : il ne se contrôle plus`,
        );
      case 'component': {
        const set = this.equipmentById(eq.parentEquipmentId ?? '');
        throw new RefusedError(
          422,
          'inspection.component',
          `${code} est un composant de ${set.internalCode} : il se contrôle avec son ensemble (P7)`,
          { setCode: set.internalCode },
        );
      }
      case 'no_template':
        throw new RefusedError(
          422,
          'inspection.no_template',
          `Le type ${typeName} n'a pas de modèle de contrôle : ${code} ne se contrôle pas dans l'application`,
        );
      case 'no_checklist':
        throw new RefusedError(
          422,
          'inspection.no_checklist',
          `La liste de points du type ${typeName} n'est pas encore fournie : le contrôle de ${code} ne peut pas être enregistré. La grille FFME est attendue et l'application n'invente aucun critère`,
        );
      case 'immobilized':
        throw new RefusedError(
          422,
          'inspection.immobilized',
          `${code} est immobilisé : sa remise en service passe par le traitement de l'anomalie (P8)`,
        );
      case 'disposal_proposed':
        throw new RefusedError(
          422,
          'inspection.disposal_proposed',
          `Le rebut de ${code} est proposé : il attend la décision d'un administrateur`,
        );
      case 'anomaly_not_open':
        throw new RefusedError(
          409,
          'inspection.anomaly_not_open',
          `Cette anomalie n'est plus ouverte sur ${code} : le contrôle ne peut pas lui être lié`,
        );
    }
  }

  private anomalyById(id: string): AnomalyRow {
    const anomaly = this.data.anomalies.find((a) => a.id === id);
    if (!anomaly) throw new NotFoundError('anomaly.not_found', `Aucune anomalie ${id}`);
    return anomaly;
  }

  /**
   * GET /equipment/{id}/inspection-template (OPS-07) : la liste de points, ou le refus. Avec une
   * anomalie, celle du contrôle d'une remise en service (P8, [HYPOTHÈSE H43]).
   */
  inspectionTemplateFor(eq: EquipmentRow, anomalyId?: string): InspectionTemplate {
    this.requireQualified();
    const anomaly = anomalyId === undefined ? undefined : this.anomalyById(anomalyId);
    const { template: t, checklist } = this.inspectableTemplate(eq, anomaly);
    return {
      id: t.id,
      name: t.name,
      version: t.version,
      periodMonths: t.periodMonths,
      sourceLabel: t.sourceLabel,
      items: checklist.map((i) => this.checklistItemDto(i)),
    };
  }

  /**
   * Ce que donnerait le contrôle, sans rien écrire : P7, une réponse par point de la liste, tous
   * obligatoires ; Q40 pour le résultat ; section 4 et RM-10 pour le statut ; RM-30 pour la
   * prochaine échéance, comptée depuis la date du contrôle (décision du 05/12 : aujourd'hui par
   * défaut, modifiable vers le passé) ; les états physiques que le contrôle peut noter.
   */
  private evaluateInspection(input: InspectionPreviewRequest) {
    this.requireQualified();
    const eq = this.equipmentById(input.equipmentId);
    const anomaly = input.anomalyId === undefined ? undefined : this.anomalyById(input.anomalyId);
    const { template, checklist } = this.inspectableTemplate(eq, anomaly);
    const typeName = this.typeOf(eq).name;
    if (template.id !== input.templateId) {
      throw new RefusedError(
        409,
        'inspection.template_changed',
        `La liste de points du type ${typeName} a changé depuis l'ouverture du contrôle : rouvrez-le`,
      );
    }
    const gaps = checklistGaps(
      checklist.map((i) => i.order),
      input.answers.map((a) => a.order),
    );
    if (gaps.missing.length > 0 || gaps.unknown.length > 0) {
      const missing = checklist
        .filter((i) => gaps.missing.includes(i.order))
        .map((i) => this.checklistItemDto(i));
      throw new RefusedError(
        422,
        'inspection.answers_incomplete',
        missing.length > 0
          ? `Répondez à chaque point de la liste : ${missing.map((m) => m.label).join(', ')}`
          : `Ces points ne sont pas dans la liste du type ${typeName} : ${gaps.unknown.join(', ')}`,
        { missing, unknown: gaps.unknown },
      );
    }

    const points: InspectionPoint[] = checklist.map((item) => {
      const answer = input.answers.find((a) => a.order === item.order);
      if (!answer) throw new Error(`Réponse absente : ${item.label}`);
      return {
        ...this.checklistItemDto(item),
        result: answer.result,
        ...(answer.comment ? { comment: answer.comment } : {}),
      };
    });
    const result = inspectionResult(points.map((p) => p.result));
    // P7, étape 5 : chaque composant suit ses propres points ; l'ensemble, RM-10 ([HYPOTHÈSE H27]).
    const components = this.componentsOf(eq).map((component) => ({
      component,
      after: componentStatusAfterInspection(
        component.safetyStatus,
        points.filter((p) => p.component?.code === component.internalCode).map((p) => p.result),
      ),
    }));
    const kind = inspectionKind({
      nextInspectionDueOn: eq.nextInspectionDueOn,
      recordedStatus: eq.safetyStatus,
      forAnomaly: anomaly !== undefined,
    });
    // Décision du 05/12 : la date du contrôle, jamais dans le futur, ni avant la mise en service ni
    // avant le dernier contrôle ([HYPOTHÈSE H84]).
    const inspectedOn = input.inspectedOn ?? this.today;
    const lastInspectedOn = this.data.inspections
      .filter((i) => i.equipmentId === eq.id)
      .map((i) => i.inspectedOn)
      .reduce<IsoDate | undefined>(
        (last, d) => (last === undefined || compareDates(d, last) > 0 ? d : last),
        undefined,
      );
    const dateRefusal = inspectionDateRefusal({
      inspectedOn,
      today: this.today,
      kind,
      manufacturedOn: eq.manufacturedOn,
      manufacturedOnPrecision: eq.manufacturedOnPrecision,
      firstUsedOn: eq.firstUsedOn,
      firstUsedOnPrecision: eq.firstUsedOnPrecision,
      lastInspectedOn,
    });
    if (dateRefusal === 'in_future') {
      throw new RefusedError(
        422,
        'inspection.date_in_future',
        'La date du contrôle ne peut pas être dans le futur',
      );
    }
    // Q60, répondue le 05/12 : jamais avant la date de fabrication connue ([HYPOTHÈSE H91]).
    if (dateRefusal === 'before_manufacture' && eq.manufacturedOn) {
      const made =
        eq.manufacturedOnPrecision === 'year'
          ? `en ${eq.manufacturedOn.slice(0, 4)}`
          : eq.manufacturedOnPrecision === 'month'
            ? `en ${formatDate(eq.manufacturedOn).slice(3)}`
            : `le ${formatDate(eq.manufacturedOn)}`;
      throw new RefusedError(
        422,
        'inspection.date_before_manufacture',
        `La date du contrôle ne peut pas précéder la fabrication de ${eq.internalCode}, ${made}`,
      );
    }
    if (dateRefusal === 'before_first_use' && eq.firstUsedOn) {
      const firstUse =
        eq.firstUsedOnPrecision === 'month'
          ? formatDate(eq.firstUsedOn).slice(3)
          : formatDate(eq.firstUsedOn);
      throw new RefusedError(
        422,
        'inspection.date_before_first_use',
        `La date du contrôle ne peut pas précéder la mise en service de ${eq.internalCode}, le ${firstUse}`,
      );
    }
    if (dateRefusal === 'before_last_inspection' && lastInspectedOn) {
      throw new RefusedError(
        422,
        'inspection.date_before_last_inspection',
        `La date du contrôle ne peut pas précéder le dernier contrôle de ${eq.internalCode}, le ${formatDate(lastInspectedOn)}`,
      );
    }
    const nextDueOn =
      result === 'compliant' ? nextInspectionDue(inspectedOn, template.periodMonths) : undefined;
    const after = safetyStatusAfterInspection(
      result,
      components.map((c) => c.after),
    );
    const preview: InspectionPreview = {
      kind,
      inspectedOn,
      // Q69, répondue le 07/12 : non conforme, l'état suit la nature de l'anomalie à ouvrir ; un
      // dégât constaté jamais « Bon ». « Neuf » à la mise en service seulement, quelle que soit la
      // nature (05/12, H154).
      physicalConditions: allowedPhysicalConditions(
        result,
        kind,
        anomaly ? undefined : input.nature,
      ),
      result,
      safetyStatusBefore: eq.safetyStatus,
      // [HYPOTHÈSE H43] Lié à une anomalie, un contrôle conforme ne lève rien : c'est la décision
      // motivée de remise en service qui le fait (RM-04, RM-05). Non conforme, il restreint.
      safetyStatusAfter: anomaly && result === 'compliant' ? eq.safetyStatus : after,
      ...(nextDueOn ? { nextDueOn } : {}),
      watch: points.filter((p) => p.result === 'watch'),
      nonCompliant: points.filter((p) => p.result === 'non_compliant'),
      restrictingComponents: components
        .filter((c) => c.after !== 'authorized')
        .map(({ component, after }) => ({
          code: component.internalCode,
          typeName: this.typeOf(component).name,
          safetyStatus: after,
        })),
    };
    return { eq, anomaly, template, checklist, points, components, preview };
  }

  /** POST /inspections/preview (OPS-07) : le résultat avant l'enregistrement ; rien n'est écrit. */
  previewInspection(input: InspectionPreviewRequest): InspectionPreview {
    return this.evaluateInspection(input).preview;
  }

  /**
   * POST /inspections (P7). Tout est vérifié avant la première écriture : l'habilitation (D-11),
   * la liste de points (Q22), une réponse par point. Puis, ensemble (D-09) : le contrôle avec la
   * version de la liste appliquée, l'état physique constaté (section 4), l'échéance d'un contrôle
   * conforme (RM-30) et l'événement « contrôle ». Non conforme : une anomalie de la gravité
   * choisie (Q39), puis l'immobilisation (section 4). RM-10 : un ensemble prend le statut le plus
   * restrictif de ses composants.
   */
  recordInspection(input: InspectionCreate, key: string): InspectionRecorded {
    return this.idempotent(key, 'inspections', input, () => {
      const {
        eq,
        anomaly: linked,
        template,
        checklist,
        points,
        components,
        preview,
      } = this.evaluateInspection(input);
      const nonCompliant = preview.result === 'non_compliant';
      if (nonCompliant) {
        if (!linked) this.require('anomaly.report');
        this.require('safety.restrict');
      }
      const severity = input.severity;
      // [HYPOTHÈSE H43] Lié à une anomalie, un contrôle non conforme n'en ouvre pas d'autre.
      if (nonCompliant && !linked && severity === undefined) {
        throw new Error('Q39 : le contrat exige une gravité pour un contrôle non conforme');
      }
      // L'état physique que ce contrôle peut noter (05/12 ; Q69, répondue le 07/12).
      if (!preview.physicalConditions.includes(input.physicalCondition)) {
        throw new RefusedError(
          422,
          'inspection.condition_not_allowed',
          preview.result === 'compliant'
            ? 'Un contrôle conforme note l’état Neuf, Bon ou Usé : Endommagé ou Hors d’usage impose un contrôle non conforme'
            : input.nature !== 'damage'
              ? 'Un contrôle non conforme note l’état Neuf seulement à la mise en service'
              : preview.kind === 'commissioning'
                ? 'Un contrôle de mise en service qui constate un dégât note l’état Neuf, Usé, Endommagé ou Hors d’usage'
                : 'Un contrôle non conforme qui constate un dégât note l’état Usé, Endommagé ou Hors d’usage',
        );
      }
      // Décision du 05/12 : les photos des points non conformes vont avec celles du contrôle.
      const pointPhotos = input.answers.flatMap((a) =>
        (a.photos ?? []).map((photo) => ({ order: a.order, photo })),
      );
      this.checkPhotos([...(input.photos ?? []), ...pointPhotos.map((p) => p.photo)]);

      // Tout est vérifié : on écrit.
      const row: InspectionRow = {
        id: this.newId(),
        equipmentId: eq.id,
        templateId: template.id,
        kind: preview.kind,
        inspectorId: this.user.id,
        inspectedOn: preview.inspectedOn,
        result: preview.result,
        physicalCondition: input.physicalCondition,
        ...(input.notes ? { notes: input.notes } : {}),
        ...(preview.nextDueOn ? { nextDueOn: preview.nextDueOn } : {}),
        ...(linked ? { anomalyId: linked.id } : {}),
        ...(input.bulkCompliant ? { bulkCompliant: input.bulkCompliant } : {}),
        results: points.map((p, i) => {
          const component = checklist[i]?.component;
          return {
            item: p.label,
            ...(component ? { componentId: component.id } : {}),
            result: p.result,
            ...(p.comment ? { comment: p.comment } : {}),
          };
        }),
      };
      this.data.inspections.push(row);
      // P7, étape 3 : les photos sont jointes au contrôle (D-23, `inspection_id`), celles des
      // points non conformes ensuite, avec leur point (décision du 05/12).
      const photos = [
        ...this.attachPhotos(input.photos, { inspectionId: row.id }),
        ...pointPhotos.flatMap(({ order, photo }) =>
          this.attachPhotos([photo], { inspectionId: row.id, inspectionPointOrder: order }),
        ),
      ];
      eq.physicalCondition = input.physicalCondition;
      if (preview.nextDueOn) eq.nextInspectionDueOn = preview.nextDueOn;
      eq.version += 1;

      const noted = (list: readonly InspectionPoint[]) =>
        list.map((p) => ({
          order: p.order,
          label: p.label,
          ...(p.comment ? { comment: p.comment } : {}),
        }));
      const access = {
        inspectionId: row.id,
        accessMode: input.accessMode,
        ...(linked ? { anomalyId: linked.id } : {}),
      };
      // Décision du 05/12 : un contrôle antidaté a lieu le jour du contrôle ; le moment réel de la
      // saisie reste dans l'événement (recorded_at).
      const backdated = compareDates(preview.inspectedOn, this.today) < 0;
      const events: EventRow[] = [
        this.appendEvent(eq, 'inspected', {
          ...access,
          ...(backdated ? { occurredAt: `${preview.inspectedOn}T12:00:00.000Z` } : {}),
          payload: {
            result: preview.result,
            kind: preview.kind,
            inspectedOn: preview.inspectedOn,
            // Décision du 05/12 : « Tout conforme » se lit au journal ([RISQUE] H85).
            ...(input.bulkCompliant ? { bulkCompliant: input.bulkCompliant } : {}),
            templateVersion: template.version,
            physicalCondition: input.physicalCondition,
            ...(preview.nextDueOn ? { nextDueOn: preview.nextDueOn } : {}),
            // Q40 : les points « à surveiller » sont notés dans l'historique.
            ...(preview.watch.length > 0 ? { watch: noted(preview.watch) } : {}),
            ...(nonCompliant ? { nonCompliant: noted(preview.nonCompliant) } : {}),
          },
        }),
      ];

      let anomaly: AnomalyRow | undefined;
      if (nonCompliant && !linked && severity) {
        anomaly = {
          id: this.newId(),
          equipmentId: eq.id,
          reportedBy: this.user.id,
          reportedOn: this.today,
          description: anomalyDescription(preview.nonCompliant, input.notes),
          severity,
          // [VALIDÉ le 07/12, H147] La nature choisie. Pour un dégât constaté, l'état noté par le
          // contrôle est l'état déclaré, par la personne habilitée ; un événement subi ou autre
          // n'en déclare pas, comme au signalement ([HYPOTHÈSE H154]).
          ...(input.nature ? { nature: input.nature } : {}),
          ...(input.nature === 'damage'
            ? { declaredCondition: input.physicalCondition, declaredBy: this.user.id }
            : {}),
          // P7 : un contrôle non conforme immobilise ; Q39 l'impose pour majeure et critique.
          immobilizing: true,
          status: 'open',
        };
        this.data.anomalies.push(anomaly);
        events.push(
          this.appendEvent(eq, 'anomaly_reported', {
            ...access,
            anomalyId: anomaly.id,
            payload: {
              description: anomaly.description,
              ...(input.nature ? { nature: input.nature } : {}),
              severity,
            },
          }),
        );
      }

      // P7, étape 5 : un composant dont un point est non conforme est immobilisé, comme son
      // ensemble ([HYPOTHÈSE H27]).
      for (const { component, after } of components) {
        if (after === component.safetyStatus) continue;
        component.safetyStatus = after;
        component.version += 1;
        events.push(
          this.appendEvent(component, 'immobilized', {
            ...access,
            ...(anomaly ? { anomalyId: anomaly.id } : {}),
            reason:
              anomaly?.description ??
              linked?.description ??
              `Contrôle de ${eq.internalCode} non conforme`,
            payload: { setCode: eq.internalCode },
          }),
        );
      }

      // Section 4 et RM-10. Le passage d'À contrôler à Autorisé est l'acte nominatif et motivé du
      // contrôle conforme lui-même (RM-04, RM-05) : seule une restriction s'écrit en événement, et
      // la remise en service d'un immobilisé après réparation ([HYPOTHÈSE H44]).
      if (preview.safetyStatusAfter !== eq.safetyStatus) {
        const before = eq.safetyStatus;
        eq.safetyStatus = preview.safetyStatusAfter;
        if (preview.safetyStatusAfter === 'immobilized') {
          events.push(
            this.appendEvent(eq, 'immobilized', {
              ...access,
              ...(anomaly ? { anomalyId: anomaly.id } : {}),
              reason: anomaly
                ? anomaly.description
                : linked
                  ? `Contrôle de remise en service non conforme : ${linked.description}`
                  : `L'ensemble suit son composant ${preview.restrictingComponents.map((c) => c.code).join(', ')}`,
              payload: {},
            }),
          );
        } else if (before === 'immobilized') {
          events.push(
            this.appendEvent(eq, 'returned_to_service', {
              ...access,
              reason: 'Contrôle conforme après réparation ou remplacement de composant (section 4)',
              payload: { from: before, kind: preview.kind },
            }),
          );
        }
      }

      if (input.fromBasket) this.dropFromBasket([eq]);
      const inspector = this.person(this.user.id);
      if (!inspector) throw new Error('Utilisateur inconnu');
      return {
        ...preview,
        inspection: {
          id: row.id,
          equipmentId: eq.id,
          code: eq.internalCode,
          templateId: template.id,
          templateVersion: template.version,
          inspectedOn: row.inspectedOn,
          recordedAt: this.clock().toISOString(),
          inspector,
          physicalCondition: row.physicalCondition,
          ...(row.notes ? { notes: row.notes } : {}),
          points,
          photos,
          ...(row.bulkCompliant ? { bulkCompliant: [...row.bulkCompliant] } : {}),
        },
        ...(anomaly && severity
          ? {
              anomaly: {
                id: anomaly.id,
                description: anomaly.description,
                severity,
                immobilizing: true as const,
              },
            }
          : {}),
        equipment: this.detailOf(eq),
        events: events.map((e) => this.eventDto(e)),
      };
    });
  }

  /**
   * GET /inspections/due (OPS-11) : les équipements dont le statut effectif est « à contrôler »
   * (phase C), les plus anciennes échéances d'abord, puis ceux qui n'en ont pas, par code. Les
   * rebutés, les immobilisés (file des anomalies) et les composants n'y sont pas. Section 4 et
   * [HYPOTHÈSE H44] : un immobilisé sans anomalie ouverte ni rebut en cours, présent au club,
   * attend son contrôle après réparation.
   */
  inspectionsDue(): InspectionsDue {
    // Correction du 08/12 : comme l'onglet Contrôles (H170), la liste demande une habilitation EPI
    // valide à la date du jour.
    this.requireQualified(
      'La liste des contrôles à faire demande une habilitation EPI valide ce jour',
    );
    const items = this.browsable(false).flatMap((eq): InspectionDueItem[] => {
      const item = (cause: InspectionDueItem['cause'], dueOn?: IsoDate): InspectionDueItem => ({
        equipmentId: eq.id,
        code: eq.internalCode,
        typeName: this.typeOf(eq).name,
        modelName: this.modelOf(eq).name,
        // Q104 [VALIDÉ le 16/12] : le nom interne, sous le modèle, dans la file des contrôles.
        ...(eq.internalName ? { internalName: eq.internalName } : {}),
        siteName: this.siteName(eq.siteId),
        cause,
        ...(dueOn ? { dueOn } : {}),
        checklistAvailable: this.checklistOf(eq).length > 0,
        disposalProposed: this.openDisposalOf(eq)?.status === 'proposed',
      });
      if (this.awaitsRepairInspection(eq)) return [item('after_repair')];
      const status = inspectionDueStatus(this.stateOf(eq).safety, this.today);
      if (status.status !== 'to_inspect') return [];
      // [HYPOTHÈSE H22] Jamais contrôlé conforme : le contrôle de mise en service.
      const cause =
        status.cause === 'recorded' && eq.nextInspectionDueOn === undefined
          ? 'commissioning'
          : status.cause;
      return [item(cause, status.dueOn)];
    });
    items.sort((a, b) => {
      if (a.dueOn && b.dueOn && a.dueOn !== b.dueOn) return compareDates(a.dueOn, b.dueOn);
      if (a.dueOn && !b.dueOn) return -1;
      if (!a.dueOn && b.dueOn) return 1;
      return a.code < b.code ? -1 : 1;
    });
    return { items };
  }

  // --- P8 · Décider après une anomalie (OPS-11, OPS-09) --------------------------------------

  /**
   * Ce qui se contrôle pour la remise en service et ce qui part en maintenance : l'équipement de
   * l'anomalie, ou l'ensemble d'un composant rattaché (P7, RM-29).
   */
  private targetOf(anomaly: AnomalyRow): EquipmentRow {
    const eq = this.equipmentById(anomaly.equipmentId);
    return eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : eq;
  }

  /** Ce que les suites d'une anomalie lisent de l'équipement qu'elle touche (`decisionRefusal`). */
  private decisionStateOf(anomaly: AnomalyRow): DecisionState {
    const eq = this.equipmentById(anomaly.equipmentId);
    const target = this.targetOf(anomaly);
    return {
      immobilized: [eq, target].some((e) => e.safetyStatus === 'immobilized'),
      isSet: this.componentsOf(target).length > 0,
      attachedComponent: eq.parentEquipmentId !== undefined,
    };
  }

  /** Le refus d'une suite sans objet, avec sa raison. */
  private decisionRefused(anomaly: AnomalyRow, refusal: DecisionRefusal): RefusedError {
    const eq = this.equipmentById(anomaly.equipmentId);
    const target = this.targetOf(anomaly);
    switch (refusal) {
      case 'not_immobilized':
        return new RefusedError(
          422,
          'anomaly.not_immobilized',
          `${eq.internalCode} n'est pas immobilisé : il n'y a rien à remettre en service`,
        );
      case 'immobilized':
        return new RefusedError(
          422,
          'anomaly.immobilized',
          `${eq.internalCode} est immobilisé : il ne revient en service qu'après un contrôle conforme (RM-05)`,
        );
      case 'not_a_set':
        return new RefusedError(
          422,
          'anomaly.not_a_set',
          `${target.internalCode} n'a pas de composants : il n'y a rien à remplacer`,
        );
      case 'attached_component':
        return new RefusedError(
          422,
          'anomaly.attached_component',
          `${eq.internalCode} est un composant de ${target.internalCode} : remplacez-le, en le rebutant`,
          { setCode: target.internalCode },
        );
    }
  }

  /** Le rebut en cours d'un équipement : proposé ou validé (RM-06). */
  private openDisposalOf(eq: EquipmentRow): DisposalRow | undefined {
    return this.data.disposals.find(
      (d) => d.equipmentId === eq.id && (d.status === 'proposed' || d.status === 'approved'),
    );
  }

  /**
   * [HYPOTHÈSE H55] Le rebut proposé qui bloque toute décision sur une anomalie ouverte : celui de
   * l'équipement, ou de l'ensemble d'un composant rattaché.
   */
  private awaitingDisposalOf(anomaly: AnomalyRow): DisposalRow | undefined {
    if (anomaly.status !== 'open') return undefined;
    const disposal = this.openDisposalOf(this.targetOf(anomaly));
    return disposal?.status === 'proposed' ? disposal : undefined;
  }

  /** L'immobilisé qui attend son contrôle après réparation (section 4, [HYPOTHÈSE H44]). */
  private awaitsRepairInspection(eq: EquipmentRow): boolean {
    return (
      eq.safetyStatus === 'immobilized' &&
      eq.availability !== 'in_maintenance' &&
      this.typeOf(eq).inspectionTemplateId !== undefined &&
      !this.hasOpenAnomaly(eq) &&
      this.openDisposalOf(eq) === undefined
    );
  }

  private anomalySummary(a: AnomalyRow): AnomalySummary {
    const eq = this.equipmentById(a.equipmentId);
    const target = this.targetOf(a);
    const reporter = this.person(a.reportedBy);
    if (!reporter) throw new Error(`Auteur inconnu : ${a.id}`);
    return {
      id: a.id,
      equipmentId: eq.id,
      code: eq.internalCode,
      typeName: this.typeOf(eq).name,
      modelName: this.modelOf(eq).name,
      description: a.description,
      ...(a.severity ? { severity: a.severity } : {}),
      reportedOn: a.reportedOn,
      reportedBy: reporter,
      immobilized: eq.safetyStatus === 'immobilized' || target.safetyStatus === 'immobilized',
      ...(target !== eq ? { setCode: target.internalCode } : {}),
      awaitingDisposal: this.awaitingDisposalOf(a) !== undefined,
    };
  }

  /**
   * GET /anomalies (OPS-11) : les anomalies ouvertes, les plus graves d'abord (Q39), puis les plus
   * anciennes. Une anomalie d'avant les gravités se range avec les mineures.
   */
  listAnomalies(): Anomalies {
    const rank = { critical: 0, major: 1, minor: 2 } as const;
    const items = this.data.anomalies
      .filter((a) => a.status === 'open')
      .filter((a) => this.equipmentById(a.equipmentId).safetyStatus !== 'disposed')
      .map((a) => this.anomalySummary(a));
    items.sort(
      (a, b) =>
        rank[a.severity ?? 'minor'] - rank[b.severity ?? 'minor'] ||
        compareDates(a.reportedOn, b.reportedOn) ||
        (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
    );
    return { items };
  }

  /**
   * Les composants libres qui peuvent remplacer `removed` dans `set` (RM-15, [HYPOTHÈSE H44]) :
   * même type, sans ensemble, autorisés, disponibles, sans rebut ni anomalie en cours.
   */
  private replacementCandidates(set: EquipmentRow, removed: EquipmentRow): EquipmentRow[] {
    const typeId = this.typeOf(removed).id;
    return this.data.equipment
      .filter((c) => c.id !== removed.id && this.typeOf(c).id === typeId)
      .filter(
        (c) =>
          replacementRefusal({ typeId, parentId: set.id }, set.id, this.candidateOf(c)) ===
          undefined,
      )
      .sort((a, b) => (a.internalCode < b.internalCode ? -1 : 1));
  }

  private candidateOf(c: EquipmentRow) {
    return {
      typeId: this.typeOf(c).id,
      ...(c.parentEquipmentId ? { parentId: c.parentEquipmentId } : {}),
      safetyStatus: c.safetyStatus,
      availability: c.availability,
      disposalOpen: this.openDisposalOf(c) !== undefined,
      openAnomaly: this.hasOpenAnomaly(c),
    };
  }

  /** GET /anomalies/{id} (OPS-09) : l'anomalie, ce qui se contrôle, l'ensemble et le rebut. */
  /**
   * P8, étape 1 : les photos du signalement. Pour une anomalie ouverte par un contrôle non
   * conforme, ce sont celles du contrôle, qui restent rattachées à lui seul (D-23, [HYPOTHÈSE H57]).
   */
  private anomalyPhotos(a: AnomalyRow): PhotoRow[] {
    const opened = this.data.events.find(
      (e) => e.anomalyId === a.id && e.eventType === 'anomaly_reported',
    )?.inspectionId;
    return this.photoRows.filter(
      (r) => r.anomalyId === a.id || (opened !== undefined && r.inspectionId === opened),
    );
  }

  anomalyDetail(id: string): AnomalyDetail {
    const a = this.anomalyById(id);
    const eq = this.equipmentById(a.equipmentId);
    const target = this.targetOf(a);
    const reporter = this.person(a.reportedBy);
    if (!reporter) throw new Error(`Auteur inconnu : ${a.id}`);
    const decider = this.person(a.decidedBy);
    const declarer = this.person(a.declaredBy);
    const components = [...this.componentsOf(target)].sort((x, y) =>
      x.internalCode < y.internalCode ? -1 : 1,
    );
    const disposal =
      this.data.disposals.filter((d) => d.anomalyId === a.id).at(-1) ?? this.openDisposalOf(eq);
    const awaiting = this.awaitingDisposalOf(a);
    const proposer = this.person(awaiting?.proposedBy);
    return {
      id: a.id,
      status: a.status,
      description: a.description,
      ...(a.severity ? { severity: a.severity } : {}),
      ...(a.nature ? { nature: a.nature } : {}),
      ...(a.declaredCondition && declarer
        ? { declaredCondition: { condition: a.declaredCondition, declaredBy: declarer } }
        : {}),
      decisionCondition: decisionConditionPrefill(a.declaredCondition, eq.physicalCondition),
      ...(a.decidedCondition ? { decidedCondition: a.decidedCondition } : {}),
      reportedOn: a.reportedOn,
      reportedBy: reporter,
      duringReturn: a.loanId !== undefined,
      photos: this.anomalyPhotos(a).map((r) => this.photoDto(r)),
      ...(a.decision ? { decision: a.decision } : {}),
      ...(decider ? { decidedBy: decider } : {}),
      ...(a.decidedOn ? { decidedOn: a.decidedOn } : {}),
      ...(a.note ? { note: a.note } : {}),
      equipment: this.detailOf(eq),
      target: { id: target.id, code: target.internalCode, modelName: this.modelOf(target).name },
      possibleDecisions: possibleDecisions(this.decisionStateOf(a)),
      inspections: this.data.inspections
        .filter((i) => i.anomalyId === a.id)
        .reverse()
        .map((i) => {
          const inspector = this.person(i.inspectorId);
          if (!inspector) throw new Error(`Contrôleur inconnu : ${i.id}`);
          const recorded = this.data.events.find(
            (e) => e.inspectionId === i.id && e.eventType === 'inspected',
          );
          return {
            id: i.id,
            result: i.result,
            inspectedOn: i.inspectedOn,
            recordedAt: recorded?.recordedAt ?? `${i.inspectedOn}T00:00:00.000Z`,
            inspector,
          };
        }),
      ...(components.length > 0
        ? {
            set: {
              code: target.internalCode,
              modelName: this.modelOf(target).name,
              typeName: this.typeOf(target).name,
              components: components.map((c) => ({
                code: c.internalCode,
                typeName: this.typeOf(c).name,
                modelName: this.modelOf(c).name,
                safetyStatus: c.safetyStatus,
                inCause: c.id === a.equipmentId,
                candidates: this.replacementCandidates(target, c).map((x) => ({
                  code: x.internalCode,
                  modelName: this.modelOf(x).name,
                  siteName: this.siteName(x.siteId),
                })),
              })),
            },
          }
        : {}),
      ...(disposal ? { disposal: { id: disposal.id, status: disposal.status } } : {}),
      ...(awaiting && proposer
        ? {
            awaitingDisposal: {
              id: awaiting.id,
              code: this.equipmentById(awaiting.equipmentId).internalCode,
              proposedBy: proposer,
              proposedOn: awaiting.proposedOn,
              reason: awaiting.reason,
            },
          }
        : {}),
    };
  }

  /**
   * POST /anomalies/{id}/decision (P8). Tout est vérifié avant la première écriture : la
   * permission de la décision ([HYPOTHÈSE H45]), l'anomalie ouverte, puis la règle de chaque suite.
   * L'anomalie est close avec la décision, son auteur et sa date (phase C).
   */
  decideAnomaly(id: string, input: AnomalyDecisionRequest, key: string): AnomalyDecided {
    return this.idempotent(key, 'anomaly-decision', { id, ...input }, () => {
      const anomaly = this.anomalyById(id);
      if (DECISION_PERMISSION[input.decision] === 'inspection.record') this.requireQualified();
      else this.require(DECISION_PERMISSION[input.decision]);
      if (anomaly.status !== 'open') {
        throw new RefusedError(409, 'anomaly.not_open', 'Cette anomalie est déjà décidée');
      }
      // [HYPOTHÈSE H55] Un rebut proposé se décide d'abord : l'administrateur tranche (RM-06).
      const awaiting = this.awaitingDisposalOf(anomaly);
      if (awaiting) {
        throw new RefusedError(
          409,
          'anomaly.disposal_proposed',
          `Le rebut de ${this.equipmentById(awaiting.equipmentId).internalCode} est proposé : un administrateur le valide ou le refuse d'abord`,
        );
      }
      // Audit du club du 12/12 : une suite sans objet selon l'état est refusée (RM-05, RM-15, H47).
      const refusal = decisionRefusal(input.decision, this.decisionStateOf(anomaly));
      if (refusal) throw this.decisionRefused(anomaly, refusal);
      const done = (() => {
        switch (input.decision) {
          case 'return_to_service':
            return this.returnToService(anomaly, input.inspectionId, input.reason);
          case 'replace_component':
            return this.replaceComponent(anomaly, input);
          case 'send_to_maintenance':
            return this.sendToMaintenance(anomaly, input.reason);
          case 'propose_disposal':
            return this.proposeDisposal(anomaly, input.reason);
          case 'close_in_service':
            return this.closeInService(anomaly, input.reason);
        }
      })();
      // [VALIDÉ le 07/12] L'état physique confirmé ou corrigé par la personne habilitée
      // devient celui de l'équipement de l'anomalie ; le premier événement de la décision le note.
      const eq = this.equipmentById(anomaly.equipmentId);
      const decidedCondition = { from: eq.physicalCondition, to: input.physicalCondition };
      if (input.physicalCondition !== eq.physicalCondition) {
        eq.physicalCondition = input.physicalCondition;
        eq.version += 1;
      }
      const [first, ...others] = done.events;
      const events = first
        ? [
            this.withPayload(first, {
              decidedCondition,
              ...(first.equipmentId === eq.id ? {} : { conditionCode: eq.internalCode }),
            }),
            ...others,
          ]
        : done.events;
      anomaly.status = 'decided';
      anomaly.decision = DECISION_OUTCOMES[input.decision];
      anomaly.decidedBy = this.user.id;
      anomaly.decidedOn = this.today;
      anomaly.decidedCondition = input.physicalCondition;
      anomaly.note = done.note;
      return {
        anomaly: this.anomalyDetail(anomaly.id),
        equipment: this.detailOf(done.equipment),
        events: events.map((e) => this.eventDto(e)),
      };
    });
  }

  /**
   * RM-05 : le dernier contrôle lié à l'anomalie est conforme ([HYPOTHÈSE H43]). RM-04 : la levée
   * est nominative et motivée, un événement par équipement remis en service : celui contrôlé, ses
   * composants restreints et celui de l'anomalie.
   */
  private returnToService(anomaly: AnomalyRow, inspectionId: string, reason: string) {
    const linked = this.data.inspections.filter((i) => i.anomalyId === anomaly.id);
    const latest = linked.some((i) => i.id === inspectionId) ? linked.at(-1) : undefined;
    const refusal = returnToServiceRefusal(latest?.result);
    if (refusal === 'inspection_missing' || !latest) {
      throw new RefusedError(
        422,
        'anomaly.inspection_missing',
        'La remise en service demande un contrôle conforme lié à cette anomalie',
      );
    }
    if (refusal === 'inspection_non_compliant') {
      throw new RefusedError(
        422,
        'anomaly.inspection_non_compliant',
        'Le dernier contrôle lié à cette anomalie est non conforme : elle reste ouverte',
      );
    }
    const inspected = this.equipmentById(latest.equipmentId);
    const anomalyEq = this.equipmentById(anomaly.equipmentId);
    const scope = [...new Set([inspected, ...this.componentsOf(inspected), anomalyEq])];
    const others = this.data.anomalies.filter(
      (a) =>
        a.status === 'open' && a.id !== anomaly.id && scope.some((e) => e.id === a.equipmentId),
    );
    if (others.length > 0) {
      const codes = others.map((a) => this.equipmentById(a.equipmentId).internalCode);
      throw new RefusedError(
        422,
        'anomaly.other_open',
        `Une autre anomalie est ouverte sur ${codes.join(', ')} : décidez-la d'abord`,
      );
    }

    const events: EventRow[] = [];
    for (const row of scope) {
      const from = row.safetyStatus;
      const lifted = from === 'immobilized' || from === 'to_inspect';
      if (lifted) {
        row.safetyStatus = 'authorized';
        row.version += 1;
      }
      if (lifted || row === anomalyEq) {
        events.push(
          this.appendEvent(row, 'returned_to_service', {
            anomalyId: anomaly.id,
            inspectionId: latest.id,
            reason,
            payload: { from },
          }),
        );
      }
    }
    return { equipment: inspected, events, note: reason };
  }

  /**
   * RM-15 : l'ensemble garde son identité ; le composant retiré est rebuté (rebut proposé, RM-06)
   * ou réaffecté ; le nouveau vient des composants libres du même type. D-22 : la date limite de
   * l'ensemble est recalculée. Section 4 et [HYPOTHÈSE H44] : l'ensemble attend son contrôle.
   */
  private replaceComponent(
    anomaly: AnomalyRow,
    input: Extract<AnomalyDecisionRequest, { decision: 'replace_component' }>,
  ) {
    const set = this.targetOf(anomaly);
    const removed = this.equipmentByCode(input.removedCode);
    const added = this.equipmentByCode(input.addedCode);
    const refusal = replacementRefusal(
      {
        typeId: this.typeOf(removed).id,
        ...(removed.parentEquipmentId ? { parentId: removed.parentEquipmentId } : {}),
      },
      set.id,
      this.candidateOf(added),
    );
    if (refusal === 'not_attached') {
      throw new RefusedError(
        422,
        'anomaly.component_not_attached',
        `${removed.internalCode} n'est pas un composant de ${set.internalCode}`,
      );
    }
    if (refusal) {
      const why = {
        other_type: `n'est pas un ${this.typeOf(removed).name.toLowerCase()}`,
        attached: 'est rattaché à un autre ensemble',
        not_authorized: 'n’est pas autorisé',
        not_available: 'n’est pas disponible',
        disposal_open: 'a un rebut en cours',
        open_anomaly: 'a une anomalie ouverte',
      }[refusal];
      throw new RefusedError(
        422,
        'anomaly.replacement_unsuitable',
        `${added.internalCode} ${why} : il ne peut pas entrer dans ${set.internalCode}`,
        { reason: refusal },
      );
    }
    if (input.removedOutcome === 'disposal') {
      this.require('disposal.propose');
      if (this.openDisposalOf(removed)) {
        throw new RefusedError(
          409,
          'disposal.already_open',
          `${removed.internalCode} a déjà un rebut en cours`,
        );
      }
    }

    // Tout est vérifié : on écrit.
    const codes = { setCode: set.internalCode };
    delete removed.parentEquipmentId;
    removed.version += 1;
    added.parentEquipmentId = set.id;
    added.siteId = set.siteId;
    if (set.locationId) added.locationId = set.locationId;
    else delete added.locationId;
    added.availability = set.availability;
    added.version += 1;
    set.version += 1;
    const ids = { anomalyId: anomaly.id };
    const events: EventRow[] = [
      this.appendEvent(set, 'component_replaced', {
        ...ids,
        payload: {
          removedCode: removed.internalCode,
          addedCode: added.internalCode,
          removedOutcome: input.removedOutcome,
        },
      }),
      this.appendEvent(removed, 'component_detached', { ...ids, payload: codes }),
      this.appendEvent(added, 'component_attached', { ...ids, payload: codes }),
    ];
    if (input.removedOutcome === 'disposal') {
      const disposal = this.writeDisposal(
        removed,
        `Retiré de ${set.internalCode} : ${anomaly.description}`,
        anomaly,
      );
      events.push(disposal.event);
    }
    const from = set.endOfLife;
    set.endOfLife = this.endOfLifeOf(set);
    events.push(
      this.appendEvent(set, 'end_of_life_recalculated', {
        ...ids,
        payload: { from, to: set.endOfLife },
      }),
    );
    const status = setStatusAfterReplacement(set.safetyStatus);
    if (status !== set.safetyStatus) {
      set.safetyStatus = status;
      events.push(
        this.appendEvent(set, 'immobilized', {
          ...ids,
          reason: `${removed.internalCode} remplacé par ${added.internalCode} : contrôle conforme attendu avant la remise en service (section 4)`,
          payload: {},
        }),
      );
    }
    return {
      equipment: set,
      events,
      note: `${removed.internalCode} remplacé par ${added.internalCode}`,
    };
  }

  /**
   * [PROPOSITION du 15/12] Q80 · Clore, reste en service : seulement un équipement non immobilisé
   * (`decisionRefusal`). Rien n'est levé (RM-04) : le statut de sécurité ne change pas. L'anomalie
   * est close ; le journal de l'équipement note qui et pourquoi ([HYPOTHÈSE H184], « anomalie
   * close »).
   */
  private closeInService(anomaly: AnomalyRow, reason: string) {
    const eq = this.equipmentById(anomaly.equipmentId);
    const events = [
      this.appendEvent(eq, 'anomaly_closed', {
        anomalyId: anomaly.id,
        reason,
        payload: { status: eq.safetyStatus },
      }),
    ];
    return { equipment: eq, events, note: reason };
  }

  /** Section 4 : « Disponible → En maintenance », avec l'ensemble d'un composant (RM-29). */
  private sendToMaintenance(anomaly: AnomalyRow, reason: string) {
    const target = this.targetOf(anomaly);
    if (maintenanceRefusal(target.availability)) {
      throw new RefusedError(
        409,
        'anomaly.not_available',
        `${target.internalCode} n'est pas disponible au club : il ne peut pas partir en maintenance`,
      );
    }
    for (const row of [target, ...this.componentsOf(target)]) {
      row.availability = 'in_maintenance';
      row.version += 1;
    }
    const events = [
      this.appendEvent(target, 'sent_to_maintenance', {
        anomalyId: anomaly.id,
        reason,
        payload: {},
      }),
    ];
    return { equipment: target, events, note: reason };
  }

  /**
   * Section 4 : « En maintenance → Disponible ; contrôle requis si EPI » ([HYPOTHÈSE H46]). Rien ne
   * se lève (RM-04) : immobilisé, l'équipement le reste, et l'anomalie qui l'a envoyé en
   * maintenance est rouverte pour sa décision en P8 (RM-05) ; autorisé, un EPI qui se contrôle
   * passe « à contrôler ». L'ensemble revient avec ses composants (RM-29).
   */
  returnFromMaintenance(id: string, key: string): MaintenanceReturned {
    return this.idempotent(key, 'maintenance-return', { id }, () => {
      this.require('equipment.write');
      const eq = this.equipmentById(id);
      const type = this.typeOf(eq);
      // L'anomalie qui l'a envoyé en maintenance, si elle en est toujours la décision.
      const sent = this.data.events.findLast(
        (e) => e.equipmentId === eq.id && e.eventType === 'sent_to_maintenance',
      );
      const sentFor = this.data.anomalies.find(
        (a) => a.id === sent?.anomalyId && a.decision === 'sent_to_maintenance',
      );
      const component =
        sentFor && sentFor.equipmentId !== eq.id ? this.equipmentById(sentFor.equipmentId) : null;
      const back = backFromMaintenance({
        availability: eq.availability,
        safetyStatus: eq.safetyStatus,
        inspectedPpe: type.isPpe && type.inspectionTemplateId !== undefined,
        ...(component ? { componentStatus: component.safetyStatus } : {}),
      });
      if ('refusal' in back) {
        throw new RefusedError(
          409,
          'equipment.not_in_maintenance',
          `${eq.internalCode} n'est pas en maintenance`,
        );
      }
      const anomaly = back.reopenAnomaly ? sentFor : undefined;

      // Tout est vérifié : on écrit.
      for (const row of [eq, ...this.componentsOf(eq)]) {
        row.availability = back.availability;
        row.version += 1;
      }
      const restricted = back.safetyStatus !== eq.safetyStatus;
      const event = this.appendEvent(eq, 'back_from_maintenance', {
        ...(anomaly ? { anomalyId: anomaly.id } : {}),
        ...(restricted ? { reason: 'Contrôle requis pour un EPI (section 4)' } : {}),
        payload: restricted ? { from: eq.safetyStatus, to: back.safetyStatus } : {},
      });
      eq.safetyStatus = back.safetyStatus;
      if (anomaly) {
        anomaly.status = 'open';
        delete anomaly.decision;
        delete anomaly.decidedBy;
        delete anomaly.decidedOn;
        delete anomaly.note;
      }
      return {
        equipment: this.detailOf(eq),
        ...(anomaly ? { reopenedAnomalyId: anomaly.id } : {}),
        events: [this.eventDto(event)],
      };
    });
  }

  /**
   * RM-06 : le rebut proposé attend un administrateur ; la fiche reste consultable. [HYPOTHÈSE
   * H47] Un composant rattaché ne se rebute pas seul : on le remplace.
   */
  private proposeDisposal(anomaly: AnomalyRow, reason: string) {
    const eq = this.equipmentById(anomaly.equipmentId);
    if (this.openDisposalOf(eq)) {
      throw new RefusedError(
        409,
        'disposal.already_open',
        `${eq.internalCode} a déjà un rebut en cours`,
      );
    }
    const { event } = this.writeDisposal(eq, reason, anomaly);
    return { equipment: eq, events: [event], note: reason };
  }

  private writeDisposal(eq: EquipmentRow, reason: string, anomaly: AnomalyRow | undefined) {
    const row: DisposalRow = {
      id: this.newId(),
      equipmentId: eq.id,
      ...(anomaly ? { anomalyId: anomaly.id } : {}),
      proposedBy: this.user.id,
      proposedOn: this.today,
      reason,
      status: 'proposed',
    };
    this.data.disposals.push(row);
    const event = this.appendEvent(eq, 'disposal_proposed', {
      ...(anomaly ? { anomalyId: anomaly.id } : {}),
      disposalId: row.id,
      reason,
      payload: {},
    });
    return { row, event };
  }

  private disposalById(id: string): DisposalRow {
    const d = this.data.disposals.find((x) => x.id === id);
    if (!d) throw new NotFoundError('disposal.not_found', `Aucun rebut ${id}`);
    return d;
  }

  private disposalDto(d: DisposalRow): Disposal {
    const eq = this.equipmentById(d.equipmentId);
    const anomaly = this.data.anomalies.find((a) => a.id === d.anomalyId);
    const proposer = this.person(d.proposedBy);
    if (!proposer) throw new Error(`Auteur inconnu : ${d.id}`);
    const by = (userId: string | undefined, key: string) => {
      const p = this.person(userId);
      return p ? { [key]: p } : {};
    };
    return {
      id: d.id,
      status: d.status,
      equipmentId: eq.id,
      code: eq.internalCode,
      typeName: this.typeOf(eq).name,
      modelName: this.modelOf(eq).name,
      proposedBy: proposer,
      proposedOn: d.proposedOn,
      reason: d.reason,
      ...(anomaly
        ? {
            anomaly: {
              id: anomaly.id,
              ...(anomaly.severity ? { severity: anomaly.severity } : {}),
              reportedOn: anomaly.reportedOn,
            },
          }
        : {}),
      ...by(d.approvedBy, 'approvedBy'),
      ...(d.approvedOn ? { approvedOn: d.approvedOn } : {}),
      ...by(d.refusedBy, 'refusedBy'),
      ...(d.refusedOn ? { refusedOn: d.refusedOn } : {}),
      ...(d.refusalReason ? { refusalReason: d.refusalReason } : {}),
      ...by(d.cancelledBy, 'cancelledBy'),
      ...(d.cancelledOn ? { cancelledOn: d.cancelledOn } : {}),
      ...(d.cancellationReason ? { cancellationReason: d.cancellationReason } : {}),
    };
  }

  /** GET /disposals (OPS-11) : les rebuts proposés, les plus anciens d'abord. */
  listDisposals(): Disposals {
    const items = this.data.disposals
      .filter((d) => d.status === 'proposed')
      .map((d) => this.disposalDto(d))
      .sort((a, b) => compareDates(a.proposedOn, b.proposedOn) || (a.code < b.code ? -1 : 1));
    return { items };
  }

  /** GET /disposals/{id} : la proposition, et la fiche avec son verdict. */
  disposalDetail(id: string): DisposalDetail {
    const d = this.disposalById(id);
    return { ...this.disposalDto(d), equipment: this.detailOf(this.equipmentById(d.equipmentId)) };
  }

  /**
   * POST /disposals/{id}/approval (RM-06, administrateur). Validé, l'équipement est rebuté ; le
   * statut d'avant est noté pour une annulation. [HYPOTHÈSE H47] Refusé, avec un motif : l'anomalie
   * dont vient la proposition est rouverte, à décider de nouveau.
   */
  approveDisposal(id: string, input: DisposalApproval, key: string): DisposalDecided {
    return this.idempotent(key, 'disposal-approval', { id, ...input }, () => {
      this.require('disposal.approve');
      const d = this.disposalById(id);
      const next = disposalTransition(d.status, input.decision);
      if (!next) {
        throw new RefusedError(
          409,
          'disposal.not_proposed',
          'Ce rebut n’est plus proposé : il a déjà été validé, refusé ou annulé',
        );
      }
      const eq = this.equipmentById(d.equipmentId);
      const ids = { disposalId: d.id, ...(d.anomalyId ? { anomalyId: d.anomalyId } : {}) };
      let event: EventRow;
      if (input.decision === 'approve') {
        d.previousSafetyStatus = eq.safetyStatus;
        d.approvedBy = this.user.id;
        d.approvedOn = this.today;
        eq.safetyStatus = 'disposed';
        event = this.appendEvent(eq, 'disposal_approved', {
          ...ids,
          payload: { from: d.previousSafetyStatus },
        });
        // [HYPOTHÈSE H55] Les anomalies signalées pendant le rebut proposé le suivent : closes.
        for (const other of this.data.anomalies) {
          if (other.status !== 'open' || this.targetOf(other).id !== eq.id) continue;
          other.status = 'decided';
          other.decision = 'disposal_proposed';
          other.decidedBy = this.user.id;
          other.decidedOn = this.today;
          other.note = `Close à la validation du rebut de ${eq.internalCode}`;
        }
      } else {
        d.refusedBy = this.user.id;
        d.refusedOn = this.today;
        d.refusalReason = input.reason;
        const anomaly = this.data.anomalies.find((a) => a.id === d.anomalyId);
        if (anomaly?.decision === 'disposal_proposed') {
          anomaly.status = 'open';
          delete anomaly.decision;
          delete anomaly.decidedBy;
          delete anomaly.decidedOn;
          delete anomaly.note;
        }
        event = this.appendEvent(eq, 'disposal_cancelled', {
          ...ids,
          reason: input.reason,
          payload: { outcome: 'refused' },
        });
      }
      d.status = next;
      eq.version += 1;
      return {
        disposal: this.disposalDto(d),
        equipment: this.detailOf(eq),
        events: [this.eventDto(event)],
      };
    });
  }

  /**
   * POST /disposals/{id}/cancellation : RM-06, seul un administrateur annule un rebut validé, avec
   * motif. Section 4 : « Rebuté → statut précédent » ([HYPOTHÈSE H47]).
   */
  cancelDisposal(id: string, input: DisposalCancellation, key: string): DisposalDecided {
    return this.idempotent(key, 'disposal-cancellation', { id, ...input }, () => {
      this.require('disposal.approve');
      const d = this.disposalById(id);
      const next = disposalTransition(d.status, 'cancel');
      if (!next) {
        throw new RefusedError(
          409,
          'disposal.not_approved',
          'Seul un rebut validé s’annule ; un rebut proposé se refuse',
        );
      }
      const eq = this.equipmentById(d.equipmentId);
      const restored = statusAfterDisposalCancellation(d.previousSafetyStatus);
      d.status = next;
      d.cancelledBy = this.user.id;
      d.cancelledOn = this.today;
      d.cancellationReason = input.reason;
      eq.safetyStatus = restored;
      eq.version += 1;
      const event = this.appendEvent(eq, 'disposal_cancelled', {
        disposalId: d.id,
        ...(d.anomalyId ? { anomalyId: d.anomalyId } : {}),
        reason: input.reason,
        payload: { outcome: 'cancelled', to: restored },
      });
      return {
        disposal: this.disposalDto(d),
        equipment: this.detailOf(eq),
        events: [this.eventDto(event)],
      };
    });
  }

  // --- P3, P4 · Sorties officielles (OPS-05, OPS-06, OPS-01 en rafale, OPS-03) ----------------

  private outingById(id: string): OutingRow {
    const outing = this.data.outings.find((o) => o.id === id);
    if (!outing) throw new NotFoundError('outing.not_found', `Aucune sortie ${id}`);
    return outing;
  }

  /** Complète la charge d'un événement écrit dans la même opération, avant qu'elle ne finisse. */
  private withPayload(event: EventRow, extra: Record<string, unknown>): EventRow {
    const updated: EventRow = { ...event, payload: { ...event.payload, ...extra } };
    this.data.events = this.data.events.map((e) => (e.id === event.id ? updated : e));
    return updated;
  }

  /** Les lignes de la phase C sont figées : une sortie modifiée remplace l'ancienne. */
  private replaceOuting(row: OutingRow): OutingRow {
    this.data.outings = this.data.outings.map((o) => (o.id === row.id ? row : o));
    return row;
  }

  private typeName(typeId: string): string {
    return this.data.types.find((t) => t.id === typeId)?.name ?? '';
  }

  /** Les réservations d'une sortie, hors annulées. */
  private reservationsOf(outing: OutingRow): ReservationRow[] {
    return this.data.reservations.filter(
      (r) => r.outingId === outing.id && r.status !== 'cancelled',
    );
  }

  /**
   * Les parts d'une réservation, par site et par type : la répartition d'une réservation perso
   * acceptée (décision du 12/12), sinon ses lignes, sur son site.
   */
  private reservationParts(
    r: ReservationRow,
  ): readonly { typeId: string; siteId: string; quantity: number }[] {
    return (
      r.allocation ??
      r.lines.map((l) => ({ typeId: l.typeId, siteId: r.siteId, quantity: l.quantity }))
    );
  }

  /** La période qu'occupe une réservation, sur un site, pour un type (marge perso, H162). */
  private occupiedPeriod(r: ReservationRow, siteId: string, typeId: string): Period {
    const period = { startOn: r.startOn, endOn: r.endOn };
    return r.kind === 'personal'
      ? personalOccupiedPeriod(period, this.typeMargin(siteId, typeId))
      : period;
  }

  /**
   * RM-27 et Q72 : les réservations fermes (`isFirmReservation`), celles des sorties officielles
   * et les réservations perso acceptées, selon leur répartition par site (décision du 12/12). Une
   * sortie officielle ne compte qu'elles : elle reste prioritaire sur une demande perso.
   */
  private firmClaims(): ReservationClaim[] {
    return this.data.reservations
      .filter((r) => isFirmReservation(r.status))
      .flatMap((r) =>
        this.reservationParts(r).map((l) => ({
          outingId: r.outingId,
          reservationId: r.id,
          siteId: l.siteId,
          typeId: l.typeId,
          quantity: l.quantity,
          period: this.occupiedPeriod(r, l.siteId, l.typeId),
        })),
      );
  }

  /** Les sites cochés d'une demande, dans l'ordre du club (décision du 12/12, H180). */
  private requestedSiteIdsOf(r: ReservationRow): string[] {
    const ids = r.requestedSiteIds ?? [r.siteId];
    return this.data.sites.filter((x) => ids.includes(x.id)).map((x) => x.id);
  }

  /** Les demandes perso en attente, dans leur ordre d'arrivée (Q72). */
  private pendingRequests(): ReservationRow[] {
    return this.data.reservations
      .filter((r) => r.kind === 'personal' && r.status === 'requested')
      .toSorted(
        (a, b) =>
          (a.createdAt ?? '').localeCompare(b.createdAt ?? '') ||
          this.data.reservations.indexOf(a) - this.data.reservations.indexOf(b),
      );
  }

  /** Une demande en attente, comme le domaine la lit : ses types et ses sites cochés. */
  private pendingRequestOf(r: ReservationRow): PendingRequest {
    const period = { startOn: r.startOn, endOn: r.endOn };
    return {
      reservationId: r.id,
      lines: r.lines.map((l) => ({
        typeId: l.typeId,
        quantity: l.quantity,
        sites: this.requestedSiteIdsOf(r).map((siteId) => ({
          siteId,
          loanable: this.personalUnits(siteId, l.typeId).filter((eq) =>
            this.personallyLoanableOver(eq, period),
          ).length,
          period: this.occupiedPeriod(r, siteId, l.typeId),
        })),
      })),
    };
  }

  /**
   * Q72 [VALIDÉ le 12/12] : ce que chaque demande en attente occupe, premier arrivé, premier
   * servi, après les réservations fermes (`pendingCoverage`).
   */
  private pendingCoverages(firm: readonly ReservationClaim[] = this.firmClaims()) {
    const requests = this.pendingRequests();
    return {
      firm,
      requests,
      coverages: pendingCoverage(
        firm,
        requests.map((r) => this.pendingRequestOf(r)),
      ),
    };
  }

  /**
   * RM-27 : tout ce qui occupe le stock (`reservationCounts`) : les réservations fermes, puis ce
   * qu'occupent les demandes en attente (Q72). Audit du 12/12 : une réservation servie (remise
   * validée, retirée au prêt) ne compte plus ; annulée (Q73), non plus.
   */
  private reservationClaims(): ReservationClaim[] {
    const { firm, coverages } = this.pendingCoverages();
    return [...firm, ...coverages.flatMap((c) => c.claims)];
  }

  /**
   * Q72 : ce qui occupe le stock avant une demande en attente, pour dire ce qui reste pour elle :
   * les réservations fermes et les demandes arrivées avant elle.
   */
  private claimsBefore(
    reservationId: string,
    state: ReturnType<MockStore['pendingCoverages']> = this.pendingCoverages(),
  ): { claims: ReservationClaim[]; coverage?: PendingCoverage } {
    const index = state.coverages.findIndex((c) => c.reservationId === reservationId);
    const before = index < 0 ? state.coverages : state.coverages.slice(0, index);
    return {
      claims: [...state.firm, ...before.flatMap((c) => c.claims)],
      ...(index >= 0 ? { coverage: state.coverages[index] } : {}),
    };
  }

  /** La validation d'une sortie : par le président lui-même, ou notée (07/12, H145). */
  private approvalDto(o: OutingRow): NonNullable<Outing['approval']> {
    const approvedBy = this.person(o.approvedBy);
    const notedBy = this.person(o.notedBy);
    return {
      approvedByName: o.approvedByName ?? '',
      approvedOn: o.approvedOn ?? this.today,
      kind: o.approvalKind ?? 'noted',
      ...(approvedBy ? { approvedBy } : {}),
      ...(notedBy ? { notedBy } : {}),
      ...(o.notedAt ? { notedAt: o.notedAt } : {}),
    };
  }

  private outingDto(o: OutingRow): Outing {
    const leader = this.borrowerById(o.leaderBorrowerId);
    const state = outingState(
      {
        kind: 'official',
        approved: o.approvedByName !== undefined && o.approvedOn !== undefined,
        loans: this.officialOutingLoans(o),
      },
      this.today,
    );
    const reservations = this.reservationsOf(o);
    const first = reservations[0];
    const reservedBy = this.person(first?.createdBy);
    const loans = this.handoversOf(o);
    const progress = this.outingProgress(o);
    const createdBy = this.person(o.createdBy);
    return {
      id: o.id,
      title: o.title,
      startOn: o.startOn,
      endOn: o.endOn,
      place: o.place,
      leader: {
        id: leader.id,
        displayName: `${leader.firstName.charAt(0)}. ${leader.lastName}`,
        hasEmail: leader.email !== undefined,
      },
      ...(o.approvedByName && o.approvedOn ? { approval: this.approvalDto(o) } : {}),
      status: o.status,
      state,
      ...(createdBy ? { createdBy } : {}),
      ...(o.createdAt ? { createdAt: o.createdAt } : {}),
      reservations: reservations.flatMap((r) =>
        r.lines.map((l) => ({
          typeId: l.typeId,
          typeName: this.typeName(l.typeId),
          siteId: r.siteId,
          siteName: this.siteName(r.siteId),
          quantity: l.quantity,
          missing: l.missing ?? 0,
          startOn: r.startOn,
          endOn: r.endOn,
        })),
      ),
      ...(first?.createdAt ? { reservedOn: first.createdAt } : {}),
      ...(reservedBy ? { reservedBy } : {}),
      handovers: loans.map((l) => this.handoverDto(o, l, leader)),
      progress: progress.map((p) => ({ ...p, typeName: this.typeName(p.typeId) })),
      // Q41 : les manques ne se notent qu'une fois le matériel remis.
      shortages:
        loans.length === 0
          ? []
          : progress
              .filter((p) => p.missing > 0)
              .map((p) => ({
                typeId: p.typeId,
                typeName: this.typeName(p.typeId),
                quantity: p.missing,
              })),
      ...this.toReturnOf(loans, state),
    };
  }

  /**
   * Q94 ([PROPOSITION de Guillaume, 15/12]) : les équipements pas encore rendus d'une sortie « En
   * cours » ou « À récupérer », pour « Enregistrer le retour » depuis sa fiche, avec `loan.write`.
   * Le retour reste un scan (RM-21) : la liste dit ce qui est attendu ([HYPOTHÈSE H219]).
   */
  private toReturnOf(loans: readonly LoanRow[], state: Outing['state']): Pick<Outing, 'toReturn'> {
    if (!this.can('loan.write') || (state !== 'in_progress' && state !== 'to_collect')) return {};
    const codes = loans
      .flatMap((l) => l.lines.filter((x) => x.returnedOn === undefined))
      .map((x) => this.equipmentById(x.equipmentId).internalCode)
      .toSorted();
    const [first, ...rest] = codes;
    return first === undefined ? {} : { toReturn: [first, ...rest] };
  }

  /** Les remises d'une sortie : ses emprunts, la première d'abord. */
  private handoversOf(o: OutingRow): LoanRow[] {
    return this.data.loans.filter((l) => l.outingId === o.id);
  }

  /**
   * Décision du 12/12 : les emprunts d'une sortie, lus pour son état (`outingState`) : leur
   * retour prévu et ce qui n'est pas encore rendu. Une remise sans date est prévue à la fin de la
   * sortie officielle (P4, étape 5).
   */
  private outingLoans(loans: readonly LoanRow[], defaultDueOn?: IsoDate): OutingLoan[] {
    return loans.map((l) => ({
      dueOn: l.dueOn ?? defaultDueOn,
      outstanding: l.lines.filter((x) => x.returnedOn === undefined).length,
    }));
  }

  private officialOutingLoans(o: OutingRow): OutingLoan[] {
    return this.outingLoans(this.handoversOf(o), o.endOn);
  }

  /** Les emprunts d'une sortie perso : celui qui a retiré la réservation (H166), ou qui l'a créée. */
  private personalOutingLoans(r: ReservationRow): OutingLoan[] {
    return this.outingLoans(this.data.loans.filter((l) => l.reservationId === r.id));
  }

  /**
   * Le titre d'une sortie perso : son lieu (H176) ; pour une sortie créée par un prêt sans
   * réservation (décision du 12/12), « Sortie perso de P. Nom ». [HYPOTHÈSE H192] Sans
   * `borrower.read`, le nom d'un autre adhérent ne s'affiche pas : « Sortie perso ».
   */
  private personalOutingTitle(r: ReservationRow): string {
    if (r.outingPlace) return r.outingPlace;
    const borrower = this.data.borrowers.find((b) => b.id === r.borrowerId);
    const visible =
      borrower !== undefined && (borrower.userId === this.user.id || this.can('borrower.read'));
    return visible
      ? `Sortie perso de ${borrower.firstName.charAt(0)}. ${borrower.lastName}`
      : 'Sortie perso';
  }

  /** Une sortie perso visible : la sienne, ou toutes avec `borrower.read` (H157). */
  private seesPersonalOuting(r: ReservationRow): boolean {
    if (this.can('borrower.read')) return true;
    const own = this.borrowerOfUser(this.user.id)?.id;
    return own !== undefined && r.borrowerId === own;
  }

  /**
   * Réservé contre remis, par type, toutes remises comprises, plus des types remis à l'instant
   * (l'aperçu, ou la remise qu'on écrit).
   */
  private outingProgress(o: OutingRow, more: readonly string[] = []) {
    const handedOver = this.handoversOf(o).flatMap((l) =>
      l.lines.map((line) => this.typeOf(this.equipmentById(line.equipmentId)).id),
    );
    return handoverProgress(
      this.reservationsOf(o).flatMap((r) => r.lines),
      [...handedOver, ...more],
    );
  }

  private handoverDto(o: OutingRow, loan: LoanRow, leader: BorrowerRow): OutingHandover {
    const handedOverBy = this.person(loan.handedOverBy);
    const loaned = this.data.events.find((e) => e.loanId === loan.id && e.eventType === 'loaned');
    if (!handedOverBy || !loaned) throw new Error(`Remise incomplète : ${loan.id}`);
    return {
      loanId: loan.id,
      loanedOn: loan.loanedOn,
      recordedAt: loaned.recordedAt,
      handedOverBy,
      pickedUpByName: loan.pickedUpByName ?? `${leader.firstName} ${leader.lastName}`,
      dueOn: loan.dueOn ?? o.endOn,
      count: loan.lines.length,
    };
  }

  /**
   * GET /outings : les sorties qui ne sont pas finies, la plus proche d'abord. Décision du 08/12
   * [VALIDÉ le 08/12] : les sorties officielles et les sorties perso, dans une seule liste. Une
   * sortie perso est une réservation perso, avec son état : demandée, acceptée, refusée, expirée
   * ou retirée ([HYPOTHÈSE H174]). Sans `borrower.read`, on ne voit que les siennes ; son adhérent
   * n'est nommé que pour lui-même et pour qui a `borrower.read` (`personalReservationDto`). Audit
   * du club du 12/12 : chaque sortie dit si l'utilisateur peut la décider (`isToApprove`), une
   * sortie officielle à valider ou une demande perso à accepter, et `toApprove` les compte (le
   * filtre « À accepter »).
   */
  listOutings(): Outings {
    this.expireRequests();
    const permissions = [...this.permissions()];
    // Minimisation (H157) : sans `borrower.read`, seules ses propres sorties perso.
    const seesAll = this.can('borrower.read');
    const own = this.borrowerOfUser(this.user.id)?.id;
    // Décision du 12/12 : une sortie dont un emprunt n'est pas tout rendu reste dans la liste,
    // même finie : tous les emprunts en cours apparaissent dans l'onglet Sorties.
    const unreturned = (loans: readonly OutingLoan[]) => loans.some((l) => l.outstanding > 0);
    const official = this.data.outings
      .filter(
        (o) => compareDates(o.endOn, this.today) >= 0 || unreturned(this.officialOutingLoans(o)),
      )
      .map((o) => {
        const outing = this.outingDto(o);
        return {
          startOn: o.startOn,
          entry: {
            kind: 'official' as const,
            outing,
            toApprove: isToApprove(
              { kind: 'official', approved: outing.approval !== undefined },
              permissions,
            ),
          },
        };
      });
    const personal = this.data.reservations
      .filter(
        (r) =>
          r.kind === 'personal' &&
          (compareDates(r.endOn, this.today) >= 0 || unreturned(this.personalOutingLoans(r))),
      )
      .filter((r) => seesAll || (own !== undefined && r.borrowerId === own))
      .map((r) => {
        const reservation = this.personalReservationDto(r);
        return {
          startOn: r.startOn,
          entry: {
            kind: 'personal' as const,
            reservation,
            toApprove: isToApprove({ kind: 'personal', status: reservation.status }, permissions),
          },
        };
      });
    const items = [...official, ...personal]
      .toSorted((a, b) => compareDates(a.startOn, b.startOn))
      .map((x) => x.entry);
    return {
      items,
      ...(hasToApproveFilter(permissions)
        ? { toApprove: items.filter((e) => e.toApprove).length }
        : {}),
    };
  }

  outing(id: string): Outing {
    return this.outingDto(this.outingById(id));
  }

  /**
   * GET /me/tasks, décision du 12/12 [VALIDÉ le 12/12] : les pastilles de nombre, ce qui attend
   * une action de l'utilisateur selon ses permissions (`taskCounts`) : les sorties de l'onglet
   * Sorties à accepter, à remettre (une semaine avant leur premier jour, Q87) ou à récupérer ; les anomalies
   * ouvertes, pour une personne habilitée qui décide (H188) ; les contrôles à faire, avec
   * l'onglet Contrôles (H170).
   */
  tasks(): TaskCountsDto {
    const u = this.user;
    const permissions = [...this.permissions()];
    const qualified = isQualifiedOn(u.qualifications, this.today);
    const seesInspections = seesInspectionQueue(u.roles, u.qualifications, this.today);
    const outings = this.listOutings().items.map((e) =>
      e.kind === 'official'
        ? { state: e.outing.state, toApprove: e.toApprove, startOn: e.outing.startOn }
        : { state: e.reservation.state, toApprove: e.toApprove, startOn: e.reservation.startOn },
    );
    return taskCounts(
      {
        permissions,
        qualified,
        outings,
        openAnomalies: decidesAnomalies(permissions, qualified)
          ? this.listAnomalies().items.length
          : 0,
        inspectionsDue: seesInspections ? this.inspectionsDue().items.length : 0,
        seesInspections,
        // Q86, décision du 15/12 : les rebuts à valider, pour qui a `disposal.approve`.
        disposalsToApprove: this.can('disposal.approve') ? this.listDisposals().items.length : 0,
      },
      this.today,
    );
  }

  // --- Le panier (décision du 12/12) et le mouvement groupé (OPS-10) ----------------------------

  /** Le panier n'existe que pour qui a une action groupée ([HYPOTHÈSE H197]). */
  private requireBasket(): void {
    if (this.basketActionsOf().length === 0) {
      throw new ForbiddenError(
        'loan.write',
        'auth.forbidden',
        'Le sac demande au moins une action groupée : prêter, déplacer, imprimer ou contrôler',
      );
    }
  }

  private basketRows(): BasketRow[] {
    return this.data.baskets.filter((b) => b.userId === this.user.id);
  }

  /**
   * GET /me/basket, décision du 12/12 [VALIDÉ le 12/12] : le panier de l'utilisateur, dans l'ordre
   * où ses équipements y sont entrés, chacun avec son verdict, comme une ligne de l'Inventaire.
   */
  basket(): Basket {
    this.requireBasket();
    return {
      items: this.basketRows().map((b) => this.summaryOf(this.equipmentById(b.equipmentId))),
    };
  }

  /**
   * POST /me/basket/items : ajouter des équipements au panier, depuis la sélection de
   * l'Inventaire, la fiche ou une rafale du scanner. Un équipement déjà au panier n'y entre pas
   * deux fois. [HYPOTHÈSE H201] Tout équipement de l'inventaire y entre, quel que soit son
   * verdict : c'est chaque action qui refuse, avec sa raison.
   */
  addToBasket(input: BasketAdd, key: string): BasketAdded {
    return this.idempotent(key, 'basket-items', input, () => {
      this.requireBasket();
      const rows = input.codes.map((code) => this.equipmentByCode(code));
      const at = this.clock().toISOString();
      const added: string[] = [];
      const alreadyIn: string[] = [];
      for (const eq of rows) {
        const known =
          added.includes(eq.internalCode) || this.basketRows().some((b) => b.equipmentId === eq.id);
        if (known) {
          if (!alreadyIn.includes(eq.internalCode)) alreadyIn.push(eq.internalCode);
          continue;
        }
        this.data.baskets.push({ userId: this.user.id, equipmentId: eq.id, addedAt: at });
        added.push(eq.internalCode);
      }
      return { basket: this.basket(), added, alreadyIn };
    });
  }

  /** DELETE /me/basket/items/{code} : retirer un équipement du panier ; absent, rien ne change. */
  removeFromBasket(code: string): Basket {
    this.requireBasket();
    this.dropFromBasket([this.equipmentByCode(code)]);
    return this.basket();
  }

  /** DELETE /me/basket : « Tout vider ». */
  clearBasket(): Basket {
    this.requireBasket();
    this.data.baskets = this.data.baskets.filter((b) => b.userId !== this.user.id);
    return this.basket();
  }

  /**
   * Une opération lancée depuis le panier en retire ce qu'elle a traité ; les refusés y restent
   * (`remainingInBasket`, [HYPOTHÈSE H199]).
   */
  private dropFromBasket(processed: readonly EquipmentRow[]): void {
    const mine = this.basketRows();
    const kept = new Set(
      remainingInBasket(
        mine.map((b) => b.equipmentId),
        processed.map((eq) => eq.id),
      ),
    );
    this.data.baskets = this.data.baskets.filter(
      (b) => b.userId !== this.user.id || kept.has(b.equipmentId),
    );
  }

  /**
   * POST /movements, OPS-10 : déplacer des équipements vers un site, et un emplacement de ce site
   * si on veut ; le mouvement groupé du panier (décision du 12/12). Chacun est déplacé ou refusé
   * avec sa raison (`moveRefusal`) : ce n'est pas « tout ou rien », comme une rafale. Le journal
   * note chaque mouvement (« Mouvement », d'un lieu à l'autre). [HYPOTHÈSE H202] Tout site du
   * registre peut recevoir du matériel, qu'il prête ou non ; la disponibilité suit le lieu. Les
   * composants rattachés d'un ensemble déplacé le suivent, avec leur propre mouvement au journal.
   */
  recordMovements(input: MovementCreate, key: string): MovementRecorded {
    return this.idempotent(key, 'movements', input, () => {
      this.require('movement.write');
      const to = this.placeOf(input.to);
      const rows = input.codes.map((code) => this.equipmentByCode(code));
      const moved: MovementRecorded['moved'] = [];
      const refused: MovementRecorded['refused'] = [];
      const done: EquipmentRow[] = [];
      for (const eq of rows) {
        const refusal = moveRefusal(this.moveStateOf(eq), input.to);
        if (refusal) {
          const set =
            refusal === 'attached_component' && eq.parentEquipmentId
              ? this.equipmentById(eq.parentEquipmentId)
              : undefined;
          refused.push({
            code: eq.internalCode,
            reason: refusal,
            ...(set ? { setCode: set.internalCode } : {}),
          });
          continue;
        }
        const from = this.placeOf({ siteId: eq.siteId, locationId: eq.locationId });
        for (const unit of [eq, ...this.componentsOf(eq)]) {
          const before = { siteId: unit.siteId, locationId: unit.locationId };
          unit.siteId = to.siteId;
          if (to.locationId === undefined) delete unit.locationId;
          else unit.locationId = to.locationId;
          unit.version += 1;
          this.appendEvent(unit, 'moved', {
            payload: {
              from: {
                siteId: before.siteId,
                ...(before.locationId ? { locationId: before.locationId } : {}),
              },
              to: { siteId: to.siteId, ...(to.locationId ? { locationId: to.locationId } : {}) },
            },
          });
        }
        moved.push({ code: eq.internalCode, from });
        done.push(eq);
      }
      if (input.fromBasket) this.dropFromBasket(done);
      return { to, moved, refused };
    });
  }

  private refuseOuting(refusal: OutingRefusal): never {
    const messages: Readonly<Record<OutingRefusal, string>> = {
      end_before_start: 'La fin de la sortie ne peut pas précéder son début',
      already_ended: 'Cette sortie est déjà finie : vérifiez ses dates',
      approval_in_future: 'La validation par le président se note une fois donnée',
    };
    throw new RefusedError(422, `outing.${refusal}`, messages[refusal]);
  }

  /** P3, étape 1 : la sortie, validée ou non par le président (RM-19). */
  createOuting(input: OutingCreate, key: string): { outing: Outing } {
    return this.idempotent(key, 'outings', input, () => {
      this.require('outing.write');
      const refusal = outingRefusal(
        {
          period: { startOn: input.startOn, endOn: input.endOn },
          approvedOn: input.approval?.approvedOn,
          isNew: true,
        },
        this.today,
      );
      if (refusal) this.refuseOuting(refusal);
      this.borrowerById(input.leaderBorrowerId);
      const row: OutingRow = {
        id: this.newId(),
        title: input.title,
        startOn: input.startOn,
        endOn: input.endOn,
        place: input.place,
        leaderBorrowerId: input.leaderBorrowerId,
        ...(input.approval
          ? {
              approvedByName: input.approval.approvedByName,
              approvedOn: input.approval.approvedOn,
              approvalKind: 'noted' as const,
              notedBy: this.user.id,
              notedAt: this.clock().toISOString(),
            }
          : {}),
        status: input.approval ? 'approved' : 'planned',
        createdBy: this.user.id,
        createdAt: this.clock().toISOString(),
      };
      this.data.outings.push(row);
      return { outing: this.outingDto(row) };
    });
  }

  /** Une sortie déjà validée ne l'est pas deux fois. */
  private refuseIfApproved(outing: OutingRow): void {
    if (outing.approvedOn) {
      throw new RefusedError(
        409,
        'outing.already_approved',
        `${outing.title} est déjà validée, par ${outing.approvedByName ?? ''}`,
      );
    }
  }

  /**
   * Validé le 07/12 : le président valide lui-même une sortie en attente (`outing.approve`), ce
   * jour-là, sous son nom ([HYPOTHÈSE H145]).
   */
  approveOutingAsPresident(id: string, key: string): { outing: Outing } {
    return this.idempotent(key, 'outingPresidentApproval', { id }, () => {
      this.require('outing.approve');
      const outing = this.outingById(id);
      this.refuseIfApproved(outing);
      const row = this.replaceOuting({
        ...outing,
        approvedByName: this.user.displayName,
        approvedOn: this.today,
        approvalKind: 'president',
        approvedBy: this.user.id,
        status: 'approved',
      });
      return { outing: this.outingDto(row) };
    });
  }

  /** Phase D, /outings/{id}/approval : noter la validation par le président (RM-19). */
  approveOuting(id: string, input: OutingApproval, key: string): { outing: Outing } {
    return this.idempotent(key, 'outingApproval', { id, ...input }, () => {
      this.require('outing.write');
      const outing = this.outingById(id);
      this.refuseIfApproved(outing);
      const refusal = outingRefusal(
        { period: { startOn: outing.startOn, endOn: outing.endOn }, approvedOn: input.approvedOn },
        this.today,
      );
      if (refusal) this.refuseOuting(refusal);
      const row = this.replaceOuting({
        ...outing,
        approvedByName: input.approvedByName,
        approvedOn: input.approvedOn,
        approvalKind: 'noted',
        notedBy: this.user.id,
        notedAt: this.clock().toISOString(),
        status: 'approved',
      });
      return { outing: this.outingDto(row) };
    });
  }

  /**
   * RM-16, RM-27 : par site, les types qu'une sortie officielle peut emprunter (RM-17, RM-28), et
   * leur disponibilité sur la période. Une unité prêtable l'est selon son verdict pour une sortie
   * officielle, aujourd'hui ([HYPOTHÈSE H50]).
   */
  /** Les unités d'un type, sur un site, qu'une sortie officielle peut emprunter (RM-17, RM-28). */
  private officialOutingUnits(siteId: string, typeId: string): EquipmentRow[] {
    const type = this.data.types.find((t) => t.id === typeId);
    if (!type) return [];
    return this.browsable(false).filter(
      (eq) =>
        eq.siteId === siteId &&
        this.typeOf(eq).id === typeId &&
        isLoanModeCompatible(this.loanModeOf(eq), 'official_outing'),
    );
  }

  /** Les mêmes, prêtables aujourd'hui pour une sortie officielle (RM-16). */
  private officialLoanableUnits(siteId: string, typeId: string): EquipmentRow[] {
    return this.officialOutingUnits(siteId, typeId).filter(
      (eq) => this.verdictOf(eq, 'official_outing').loanable,
    );
  }

  private availabilityItems(period: Period, outingId: string | undefined): AvailabilityItem[] {
    // Q72 : une sortie officielle reste prioritaire ; les demandes perso en attente ne lui ôtent
    // rien.
    const claims = this.firmClaims();
    const items: AvailabilityItem[] = [];
    // Décision du club du 06/12 : un site qui ne prête pas n'est pas proposé (H119).
    for (const site of this.data.sites.filter((x) => x.lendsEquipment)) {
      for (const type of this.data.types) {
        const ofType = this.officialOutingUnits(site.id, type.id);
        if (ofType.length === 0) continue;
        const loanable = ofType.filter((eq) => this.verdictOf(eq, 'official_outing').loanable);
        const request = { siteId: site.id, typeId: type.id, period, outingId };
        items.push({
          siteId: site.id,
          siteName: site.name,
          typeId: type.id,
          typeName: type.name,
          loanable: loanable.length,
          reserved: reservedQuantity(claims, request),
          available: availableQuantity(loanable.length, claims, request),
        });
      }
    }
    return items;
  }

  availability(query: AvailabilityQuery): Availability {
    // Sans sortie, la disponibilité prépare une sortie nouvelle : elle n'est pas déjà finie (H123).
    const refusal = outingRefusal(
      {
        period: { startOn: query.startOn, endOn: query.endOn },
        isNew: query.outingId === undefined,
      },
      this.today,
    );
    if (refusal) this.refuseOuting(refusal);
    if (query.outingId) this.outingById(query.outingId);
    return {
      startOn: query.startOn,
      endOn: query.endOn,
      items: this.availabilityItems(query, query.outingId),
    };
  }

  /**
   * P3, étapes 2 à 4 : des quantités par type et par site, sur la période de la sortie (RM-27).
   * Une réservation avec manque s'enregistre : les manques sont signalés et notés (Q41). Le
   * récapitulatif part au responsable de sortie si son email est connu (phase B, section 8).
   */
  reserve(input: ReservationCreate, key: string): ReservationCreated {
    return this.idempotent(key, 'reservations', input, () => {
      this.require('reservation.write');
      const outing = this.outingById(input.outingId);
      // [HYPOTHÈSE H51] Une réservation par sortie : la modifier viendra avec un autre parcours.
      if (this.reservationsOf(outing).length > 0) {
        throw new RefusedError(
          409,
          'reservation.already_made',
          `${outing.title} a déjà sa réservation`,
        );
      }
      const period = { startOn: outing.startOn, endOn: outing.endOn };
      const items = this.availabilityItems(period, outing.id);
      const lines = input.lines.map((l) => {
        const item = items.find((i) => i.typeId === l.typeId && i.siteId === l.siteId);
        const site = this.data.sites.find((x) => x.id === l.siteId);
        if (site && !site.lendsEquipment) {
          throw new RefusedError(
            422,
            'reservation.site_not_lending',
            `${site.name} ne prête pas de matériel`,
          );
        }
        if (!item) {
          throw new RefusedError(
            422,
            'reservation.type_not_loanable',
            `${this.typeName(l.typeId) || 'Ce type'} : une sortie officielle ne l'emprunte pas à ${this.siteName(l.siteId) || 'ce site'}`,
          );
        }
        return { ...l, item, missing: missingQuantity(l.quantity, item.available) };
      });

      // Tout est vérifié : une réservation par site.
      const createdAt = this.clock().toISOString();
      const siteIds = [...new Set(lines.map((l) => l.siteId))];
      for (const siteId of siteIds) {
        this.data.reservations.push({
          id: this.newId(),
          outingId: outing.id,
          siteId,
          startOn: outing.startOn,
          endOn: outing.endOn,
          status: 'active',
          createdBy: this.user.id,
          createdAt,
          lines: lines
            .filter((l) => l.siteId === siteId)
            .map((l) => ({
              typeId: l.typeId,
              quantity: l.quantity,
              ...(l.missing > 0 ? { missing: l.missing } : {}),
            })),
        });
      }

      const shortages = lines
        .filter((l) => l.missing > 0)
        .map((l) => ({
          typeId: l.typeId,
          typeName: l.item.typeName,
          siteId: l.siteId,
          siteName: l.item.siteName,
          requested: l.quantity,
          available: l.item.available,
          missing: l.missing,
          elsewhere: items
            .filter((i) => i.typeId === l.typeId && i.siteId !== l.siteId && i.available > 0)
            .map((i) => ({ siteName: i.siteName, available: i.available })),
        }));

      const leader = this.borrowerById(outing.leaderBorrowerId);
      const email = leader.email
        ? this.queueEmail([], {
            to: leader.email,
            subject: `${this.data.settings.clubName} : matériel réservé, ${outing.title}`,
            greeting: `Bonjour ${leader.firstName},`,
            intro: `Voici le matériel réservé pour « ${outing.title} », du ${formatDate(outing.startOn)} au ${formatDate(outing.endOn)} :`,
            items: lines.map((l) => ({
              quantity: l.quantity,
              designation: `${l.item.typeName}, ${l.item.siteName}${
                l.missing > 0 ? ` (il en manque ${String(l.missing)})` : ''
              }`,
            })),
          })
        : null;

      return { outing: this.outingDto(outing), shortages, email };
    });
  }

  /**
   * P4, OPS-01 en rafale : chaque code scanné reçoit le verdict d'evaluateVerdict pour une sortie
   * officielle. Un refusé donne les unités prêtables du même type qui restent sur son site :
   * hors celles déjà scannées et celles que réservent d'autres sorties sur la période. Rien
   * n'est écrit.
   */
  previewHandover(outingId: string, input: HandoverPreviewRequest): HandoverPreview {
    const outing = this.outingById(outingId);
    const scanned = input.codes.map((code) => {
      const eq = this.data.equipment.find((e) => e.internalCode === code);
      if (!eq) {
        throw new NotFoundError('scan.unknown_code', `Aucun équipement ${code} dans l'inventaire`);
      }
      return { eq, type: this.typeOf(eq), verdict: this.verdictOf(eq, 'official_outing') };
    });
    const accepted = scanned.filter((s) => s.verdict.loanable);
    const acceptedIds = new Set(accepted.map((s) => s.eq.id));
    // Q72 : une sortie officielle reste prioritaire sur une demande perso en attente.
    const claims = this.firmClaims();
    const period = { startOn: outing.startOn, endOn: outing.endOn };

    const remainingOnSite = (eq: EquipmentRow, typeId: string) => {
      const loanable = this.browsable(false).filter(
        (u) =>
          u.siteId === eq.siteId &&
          !acceptedIds.has(u.id) &&
          this.typeOf(u).id === typeId &&
          this.verdictOf(u, 'official_outing').loanable,
      ).length;
      return availableQuantity(loanable, claims, {
        siteId: eq.siteId,
        typeId,
        period,
        outingId: outing.id,
      });
    };

    const reserved = this.reservationsOf(outing).flatMap((r) => r.lines);
    return {
      items: scanned.map(({ eq, type, verdict }) => ({
        code: eq.internalCode,
        equipmentId: eq.id,
        typeId: type.id,
        typeName: type.name,
        modelName: this.modelOf(eq).name,
        // Q104 [VALIDÉ le 16/12] : le nom interne, sous le modèle, à la remise.
        ...(eq.internalName ? { internalName: eq.internalName } : {}),
        siteName: this.siteName(eq.siteId),
        verdict,
        endOfLife: eq.endOfLife,
        ...(verdict.loanable ? {} : { remainingOnSite: remainingOnSite(eq, type.id) }),
      })),
      progress: this.outingProgress(
        outing,
        accepted.map((s) => s.type.id),
      ).map((p) => ({ ...p, typeName: this.typeName(p.typeId) })),
      reserved: reserved.reduce((n, l) => n + l.quantity, 0),
      accepted: accepted.length,
    };
  }

  /**
   * P4, étape 5 : l'emprunt rattaché à une sortie validée, au nom du responsable de sortie, avec
   * la personne qui retire (RM-19) et la fin de la sortie comme date de retour, modifiable. Une
   * remise incomplète se valide : les manques sont notés sur la sortie (Q41).
   */
  recordOfficialLoan(input: OfficialLoanCreate, key: string): OfficialLoanCreated {
    return this.idempotent(key, 'loans', input, () => {
      const outing = this.outingById(input.outingId);
      if (!outing.approvedOn) {
        throw new RefusedError(
          422,
          'outing.not_approved',
          `${outing.title} n'est pas validée par le président : elle ne reçoit pas de matériel`,
        );
      }
      // [PROPOSITION H52] Une remise complémentaire, tant que du matériel manque.
      if (
        this.handoversOf(outing).length > 0 &&
        this.outingProgress(outing).every((p) => p.missing === 0)
      ) {
        throw new RefusedError(
          409,
          'outing.already_handed_over',
          `Le matériel de ${outing.title} est déjà remis, sans manque`,
        );
      }
      const lines = input.lines.map((l) => {
        const eq = this.equipmentById(l.equipmentId);
        return { eq, accessMode: l.accessMode, verdict: this.verdictOf(eq, 'official_outing') };
      });
      const refused: LoanRefusedProblem['lines'] = lines
        .filter((l) => !l.verdict.loanable)
        .map((l) => ({ equipmentId: l.eq.id, code: l.eq.internalCode, verdict: l.verdict }));
      if (refused.length > 0) {
        throw new RefusedError(
          422,
          'loan.not_loanable',
          `Non prêtable pour une sortie officielle : ${refused.map((r) => r.code).join(', ')}`,
          { lines: refused },
        );
      }
      // P4, étape 5 : la fin de la sortie par défaut, modifiable, jamais dans le passé (H9).
      const dueOn = input.dueOn ?? outing.endOn;
      this.checkDueOn('official_outing', dueOn);
      // OPS-03, 05/12 : le lieu de retour facultatif, comme au prêt perso (H90).
      const returnPlace = this.returnPlaceOf(input.returnPlace);
      const leader = this.borrowerById(outing.leaderBorrowerId);
      this.checkPhotos(input.photos);

      // Tout est vérifié : on écrit.
      const loan: LoanRow = {
        id: this.newId(),
        kind: 'official_outing',
        outingId: outing.id,
        borrowerId: leader.id,
        pickedUpByName: input.pickedUpByName ?? `${leader.firstName} ${leader.lastName}`,
        handedOverBy: this.user.id,
        loanedOn: this.today,
        dueOn,
        ...(returnPlace
          ? {
              returnPlace: {
                siteId: returnPlace.siteId,
                ...(returnPlace.locationId ? { locationId: returnPlace.locationId } : {}),
              },
            }
          : {}),
        status: 'open',
        lines: lines.map((l) => ({ equipmentId: l.eq.id })),
      };
      this.data.loans.push(loan);
      const photos = this.attachPhotos(input.photos, { loanId: loan.id });
      const events = lines.flatMap((l) => this.lend(l.eq, loan, l.accessMode, undefined));

      // La réservation est servie ; ce qui manque se lit sur la sortie (Q41).
      this.data.reservations = this.data.reservations.map((r) =>
        r.outingId === outing.id && r.status === 'active' ? { ...r, status: 'fulfilled' } : r,
      );

      // Phase B, section 8 : l'emprunt validé, à l'emprunteur, si son email est connu.
      const email = leader.email
        ? this.queueEmail([loan.id], {
            to: leader.email,
            subject: `${this.data.settings.clubName} : matériel emprunté le ${formatDate(loan.loanedOn)}`,
            greeting: `Bonjour ${leader.firstName},`,
            intro: `Voici le matériel emprunté le ${formatDate(loan.loanedOn)} pour « ${outing.title} » :`,
            items: lines.map((l) => ({
              code: l.eq.internalCode,
              designation: this.typeOf(l.eq).name,
            })),
            outro: [
              `Date de retour prévue : ${formatDate(dueOn)}.`,
              ...(returnPlace ? [`Lieu de retour : ${this.placeText(returnPlace)}.`] : []),
            ].join('\n'),
          })
        : null;

      if (input.fromBasket) this.dropFromBasket(lines.map((l) => l.eq));
      const handedOverBy = this.person(loan.handedOverBy);
      if (!handedOverBy) throw new Error(`Auteur inconnu : ${loan.id}`);
      return {
        loan: {
          id: loan.id,
          kind: 'official_outing',
          borrowerId: leader.id,
          outingId: outing.id,
          pickedUpByName: loan.pickedUpByName ?? '',
          handedOverBy,
          loanedOn: loan.loanedOn,
          dueOn,
          ...(returnPlace ? { returnPlace } : {}),
          lines: lines.map((l) => ({ equipmentId: l.eq.id, code: l.eq.internalCode })),
          photos,
        },
        warnings: [],
        events: events.map((e) => this.eventDto(e)),
        email,
        outing: this.outingDto(outing),
      };
    });
  }

  // --- Photos (section 9, [HYPOTHÈSE H54]) --------------------------------------------------------

  /**
   * POST /photo-uploads (phase D) : l'API autorise l'envoi d'une photo au stockage et rend
   * l'adresse où l'envoyer. Rien n'est rattaché avant l'opération qui la joint.
   */
  authorizePhotoUpload(input: PhotoUploadRequest): PhotoUpload {
    if (!this.can('loan.write') && !this.can('anomaly.report')) {
      throw new ForbiddenError('loan.write');
    }
    const storageKey = `photos/${this.newId()}`;
    this.storage.set(storageKey, {
      name: input.name,
      mimeType: input.mimeType,
      size: input.size,
      authorizedFor: this.user.id,
    });
    return { storageKey, uploadUrl: `${STORAGE_PREFIX}/${storageKey}` };
  }

  /** PUT sur l'adresse rendue : le stockage garde la photo, si elle est celle qu'on a autorisée. */
  putStoredObject(storageKey: string, body: ArrayBuffer, contentType: string | null): boolean {
    const object = this.storage.get(storageKey);
    if (!object || object.body || contentType !== object.mimeType) return false;
    if (body.byteLength !== object.size) return false;
    object.body = body;
    return true;
  }

  /** GET sur l'adresse d'une photo enregistrée : pour l'afficher. */
  storedObject(storageKey: string): { body: ArrayBuffer; mimeType: string } | undefined {
    const object = this.storage.get(storageKey);
    if (!object?.body || !this.photoRows.some((r) => r.storageKey === storageKey)) return undefined;
    return { body: object.body, mimeType: object.mimeType };
  }

  /** Avant toute écriture : chaque photo est envoyée, par la même personne, et pas déjà jointe. */
  private checkPhotos(photos: PhotosAttach | undefined): void {
    const keys = (photos ?? []).map((p) => p.storageKey);
    if (new Set(keys).size !== keys.length) {
      throw new RefusedError(422, 'photo.duplicate', 'Une photo ne se joint qu’une fois');
    }
    for (const key of keys) {
      const object = this.storage.get(key);
      if (!object?.body || object.authorizedFor !== this.user.id) {
        throw new RefusedError(
          422,
          'photo.not_uploaded',
          'Une photo n’a pas été envoyée : reprenez-la, puis validez de nouveau',
        );
      }
      if (this.photoRows.some((r) => r.storageKey === key)) {
        throw new RefusedError(
          409,
          'photo.already_attached',
          'Cette photo est déjà jointe à une autre opération',
        );
      }
    }
  }

  /** D-23 : chaque photo est rattachée à un seul objet, un emprunt ou une anomalie. */
  private attachPhotos(
    photos: PhotosAttach | undefined,
    to:
      | { loanId: string }
      | { anomalyId: string }
      | { inspectionId: string; inspectionPointOrder?: number },
  ): Photo[] {
    return (photos ?? []).map(({ storageKey }) => {
      const object = this.storage.get(storageKey);
      if (!object) throw new Error(`Photo absente : ${storageKey}`);
      const row: PhotoRow = {
        id: this.newId(),
        storageKey,
        name: object.name,
        mimeType: object.mimeType,
        size: object.size,
        ...to,
        createdBy: this.user.id,
        createdAt: this.clock().toISOString(),
      };
      this.photoRows.push(row);
      return this.photoDto(row);
    });
  }

  private photoDto(row: PhotoRow): Photo {
    const createdBy = this.person(row.createdBy);
    if (!createdBy) throw new Error(`Auteur inconnu : ${row.id}`);
    return {
      id: row.id,
      name: row.name,
      mimeType: row.mimeType,
      size: row.size,
      url: `${STORAGE_PREFIX}/${row.storageKey}`,
      createdAt: row.createdAt,
      createdBy,
    };
  }

  // --- Comptes adhérents et réservation perso (phase B, section 11, validée le 07/12) ---------

  /** La fiche d'emprunteur reliée à un compte (phase C, « compte lié »). */
  private borrowerOfUser(userId: string): BorrowerRow | undefined {
    return this.data.borrowers.find((b) => b.userId === userId);
  }

  /** Les lignes de la phase C sont figées : un emprunteur modifié remplace l'ancien. */
  private replaceBorrower(row: BorrowerRow): BorrowerRow {
    this.data.borrowers = this.data.borrowers.map((b) => (b.id === row.id ? row : b));
    return row;
  }

  private replaceReservation(row: ReservationRow): ReservationRow {
    this.data.reservations = this.data.reservations.map((r) => (r.id === row.id ? row : r));
    return row;
  }

  /** La situation d'un emprunteur pour l'exercice en cours (section 11). */
  private membershipOf(b: BorrowerRow): Membership {
    const year = this.currentFiscalYear;
    const licence = this.data.licences.find((l) => l.borrowerId === b.id && l.fiscalYear === year);
    const contribution = this.data.participations.find(
      (p) => p.borrowerId === b.id && p.fiscalYear === year,
    );
    return {
      fiscalYear: year,
      ...(licence ? { licencePaidOn: licence.paidOn } : {}),
      ...(contribution ? { contributionPaidOn: contribution.paidOn } : {}),
      adultConfirmed: b.adultConfirmedOn !== undefined,
    };
  }

  private accountStateOf(b: BorrowerRow): Member['account'] {
    if (b.userId !== undefined) return 'active';
    return this.data.invitations.some((i) => i.borrowerId === b.id && i.acceptedAt === undefined)
      ? 'invited'
      : 'none';
  }

  private memberDto(b: BorrowerRow): Member {
    return {
      borrowerId: b.id,
      firstName: b.firstName,
      lastName: b.lastName,
      kind: b.kind,
      ...(b.email ? { email: b.email } : {}),
      account: this.accountStateOf(b),
      membership: this.membershipOf(b),
      ...contributionRefusalOf(b),
    };
  }

  /**
   * GET /members : les emprunteurs et leur situation pour l'exercice, triés par nom. Pour le
   * trésorier (`membership.write`) et pour inviter (`users.manage`) ; l'annuaire reste à
   * `borrower.read` (section 7).
   */
  members(): Members {
    if (!this.can('membership.write') && !this.can('users.manage')) {
      throw new ForbiddenError('membership.write');
    }
    return {
      fiscalYear: this.currentFiscalYear,
      items: this.data.borrowers
        .toSorted(
          (a, b) =>
            a.lastName.localeCompare(b.lastName, 'fr') ||
            a.firstName.localeCompare(b.firstName, 'fr'),
        )
        .map((b) => this.memberDto(b)),
    };
  }

  /**
   * POST /borrowers/{id}/membership-payments (section 11) : la licence ou la cotisation emprunt
   * de l'exercice en cours, payée tel jour, saisie à la main par le trésorier. [HYPOTHÈSE H160]
   * Une par exercice, et jamais dans le futur, comme la participation (H9, H10) ; la cotisation
   * est la participation de RM-18, la même ligne que celle notée au prêt.
   */
  recordMembershipPayment(
    borrowerId: string,
    input: MembershipPaymentCreate,
    key: string,
  ): MembershipPaymentRecorded {
    return this.idempotent(key, `membership-payments:${borrowerId}`, input, () => {
      this.require('membership.write');
      const b = this.borrowerById(borrowerId);
      const year = this.currentFiscalYear;
      const name = `${b.firstName} ${b.lastName}`;
      if (input.kind === 'contribution') {
        this.checkParticipation(b, { paidOn: input.paidOn });
        this.writeParticipation(b.id, { paidOn: input.paidOn });
      } else {
        if (this.data.licences.some((l) => l.borrowerId === b.id && l.fiscalYear === year)) {
          throw new RefusedError(
            409,
            'licence.already_recorded',
            `${name} a déjà une licence enregistrée pour l'exercice ${fiscalYearLabel(year)}`,
          );
        }
        if (compareDates(input.paidOn, this.today) > 0) {
          throw new RefusedError(
            422,
            'licence.paid_in_future',
            'La date de paiement déclarée ne peut pas être dans le futur',
          );
        }
        this.data.licences.push({
          id: this.newId(),
          borrowerId: b.id,
          fiscalYear: year,
          paidOn: input.paidOn,
          recordedBy: this.user.id,
        });
      }
      const recordedBy = this.person(this.user.id);
      if (!recordedBy) throw new Error('Auteur inconnu');
      return { member: this.memberDto(this.borrowerById(b.id)), recordedBy };
    });
  }

  /** GET /qualification-types : la liste des diplômes du club, dans son ordre. */
  qualificationTypes(): QualificationType[] {
    return this.data.qualificationTypes
      .toSorted((a, b) => a.order - b.order)
      .map((q) => ({ id: q.id, name: q.name }));
  }

  private invitationByToken(token: string): InvitationRow {
    const invitation = this.data.invitations.find((i) => i.token === token);
    if (!invitation) {
      throw new NotFoundError('invitation.not_found', 'Cette invitation n’existe pas ou plus');
    }
    return invitation;
  }

  private invitationDto(i: InvitationRow): Invitation {
    const invitedBy = this.person(i.invitedBy);
    if (!invitedBy) throw new Error(`Auteur inconnu : ${i.id}`);
    const borrower = i.borrowerId ? this.borrowerById(i.borrowerId) : undefined;
    return {
      token: i.token,
      email: i.email,
      ...(borrower
        ? {
            borrower: {
              id: borrower.id,
              firstName: borrower.firstName,
              lastName: borrower.lastName,
            },
          }
        : {}),
      invitedBy,
      invitedAt: i.invitedAt,
      status: i.acceptedAt === undefined ? 'pending' : 'accepted',
    };
  }

  /**
   * POST /invitations (section 11, « phase de test ») : un administrateur saisit l'email de
   * l'adhérent ; l'adhérent choisira son mot de passe. [HYPOTHÈSE H159] Inviter demande
   * `users.manage` (comptes, section 7). Depuis la fiche d'un emprunteur, son compte lui sera
   * relié ; une adresse déjà prise par un compte, ou une fiche déjà reliée, est refusée.
   */
  createInvitation(input: InvitationCreate, key: string): InvitationCreated {
    return this.idempotent(key, 'invitations', input, () => {
      this.require('users.manage');
      const email = input.email.trim().toLowerCase();
      const borrower = input.borrowerId ? this.borrowerById(input.borrowerId) : undefined;
      if (borrower?.userId !== undefined) {
        throw new RefusedError(
          409,
          'invitation.already_linked',
          `${borrower.firstName} ${borrower.lastName} a déjà un compte`,
        );
      }
      if (this.data.users.some((u) => u.email.toLowerCase() === email)) {
        throw new RefusedError(409, 'invitation.email_taken', `${email} a déjà un compte`);
      }
      const row: InvitationRow = {
        id: this.newId(),
        token: this.newId(),
        email,
        ...(borrower ? { borrowerId: borrower.id } : {}),
        invitedBy: this.user.id,
        invitedAt: this.clock().toISOString(),
      };
      this.data.invitations.push(row);
      const link = `/inscription/${row.token}`;
      const club = this.data.settings.clubName;
      const preview = this.queueEmail([], {
        to: email,
        subject: `${club} : créez votre compte PeakMat`,
        greeting: borrower ? `Bonjour ${borrower.firstName},` : 'Bonjour,',
        intro: `${club} vous invite à créer votre compte PeakMat, pour voir l'inventaire et réserver du matériel pour vos sorties perso.`,
        items: [],
        outro: `Pour créer votre compte et choisir votre mot de passe, ouvrez ce lien : ${link}`,
      });
      return { invitation: this.invitationDto(row), link, email: preview };
    });
  }

  /** GET /invitations/{token} : l'invitation ouverte par son lien, sans compte. */
  invitation(token: string): Invitation {
    return this.invitationDto(this.invitationByToken(token));
  }

  /**
   * POST /invitations/{token}/acceptance : l'inscription (section 11). Le compte reçoit le seul
   * rôle Adhérent et est relié à sa fiche d'emprunteur : celle de l'invitation, dont les emprunts
   * restent les siens, ou une fiche nouvelle. [HYPOTHÈSE H159] Le nom et le prénom saisis
   * remplacent ceux de la fiche ; « Je suis majeur » se note du jour, ou s'efface s'il n'est pas
   * coché ; l'adresse de l'invitation devient celle de la fiche si elle n'en avait pas.
   */
  acceptInvitation(token: string, input: InvitationAcceptance, key: string): InvitationAccepted {
    return this.idempotent(key, `invitation:${token}`, input, () => {
      const invitation = this.invitationByToken(token);
      if (invitation.acceptedAt !== undefined) {
        throw new RefusedError(
          409,
          'invitation.already_accepted',
          'Ce compte est déjà créé : connectez-vous',
        );
      }
      const known = new Set(this.data.qualificationTypes.map((q) => q.id));
      if (input.qualificationIds.some((id) => !known.has(id))) {
        throw new RefusedError(
          422,
          'invitation.unknown_qualification',
          'Ce diplôme n’est pas dans la liste du club',
        );
      }
      const firstName = input.firstName.trim();
      const lastName = input.lastName.trim();
      const user: UserRow = {
        id: this.newId(),
        displayName: `${firstName.charAt(0)}. ${lastName}`,
        email: invitation.email,
        roles: ['member'],
        qualifications: [],
        demoDescription: 'Adhérent inscrit pendant la démonstration.',
      };
      const previous = invitation.borrowerId ? this.borrowerById(invitation.borrowerId) : undefined;
      const borrower: BorrowerRow = {
        id: previous?.id ?? this.newId(),
        firstName,
        lastName,
        kind: previous?.kind ?? 'member',
        ...(previous?.email
          ? {
              email: previous.email,
              ...(previous.emailInformedOn ? { emailInformedOn: previous.emailInformedOn } : {}),
            }
          : { email: invitation.email, emailInformedOn: this.today }),
        userId: user.id,
        ...(input.adultConfirmed ? { adultConfirmedOn: this.today } : {}),
        qualificationIds: [...new Set(input.qualificationIds)],
      };
      this.data.users.push(user);
      if (previous) this.replaceBorrower(borrower);
      else this.data.borrowers.push(borrower);
      this.data.invitations = this.data.invitations.map((i) =>
        i.id === invitation.id
          ? { ...i, acceptedAt: this.clock().toISOString(), userId: user.id }
          : i,
      );
      return { userId: user.id, displayName: user.displayName, borrowerId: borrower.id };
    });
  }

  /** Les unités d'un type, sur un site, que la modalité laisse prêter en perso (RM-17, RM-28). */
  private personalUnits(siteId: string, typeId: string): EquipmentRow[] {
    return this.browsable(false).filter(
      (eq) =>
        eq.siteId === siteId &&
        this.typeOf(eq).id === typeId &&
        isLoanModeCompatible(this.loanModeOf(eq), 'personal'),
    );
  }

  /**
   * P11, étape 3 : prêtable pour une sortie perso sur toute la période ; le verdict est celui
   * d'evaluateVerdict, lu au dernier jour de la période (H162).
   */
  private personallyLoanableOver(eq: EquipmentRow, period: Period): boolean {
    return evaluateVerdict(this.stateOf(eq), reservableVerdictDate(period, this.today), {
      settings: { nearEndOfLifeDays: this.data.settings.nearEndOfLifeDays },
      loanKind: 'personal',
    }).loanable;
  }

  /** La marge avant une sortie d'un type, sur un site (décision du 06/12, H120, H162). */
  private typeMargin(siteId: string, typeId: string): number {
    return typeMarginDays(
      this.browsable(false)
        .filter((eq) => eq.siteId === siteId && this.typeOf(eq).id === typeId)
        .map((eq) => this.modelOf(eq).outingMarginDays),
      this.data.settings.outingMarginDays,
    );
  }

  /**
   * RM-27 : ce qu'une sortie perso peut réserver d'un type, sur un site, pour une période : les
   * unités prêtables sur toute la période, moins les réservations qui chevauchent la période
   * occupée, marge comprise (H162). Undefined si le site n'a aucune unité réservable de ce type.
   */
  private personalAvailableOf(
    siteId: string,
    typeId: string,
    period: Period,
    claims: readonly ReservationClaim[] = this.reservationClaims(),
  ): number | undefined {
    const loanable = this.personalUnits(siteId, typeId).filter((eq) =>
      this.personallyLoanableOver(eq, period),
    );
    if (loanable.length === 0) return undefined;
    const occupied = personalOccupiedPeriod(period, this.typeMargin(siteId, typeId));
    return availableQuantity(loanable.length, claims, { siteId, typeId, period: occupied });
  }

  private lendingSite(siteId: string, code: string) {
    const site = this.data.sites.find((x) => x.id === siteId);
    if (!site) throw new NotFoundError('site.not_found', 'Ce site n’existe pas');
    if (!site.lendsEquipment) {
      throw new RefusedError(422, code, `${site.name} ne prête pas de matériel`);
    }
    return site;
  }

  private checkPersonalPeriod(period: Period): void {
    const refusal = personalRequestRefusal(period, this.today);
    if (refusal === 'end_before_start') {
      throw new RefusedError(
        422,
        'reservation.end_before_start',
        'Le dernier jour de la sortie ne peut pas précéder le premier',
      );
    }
    if (refusal === 'start_in_past') {
      throw new RefusedError(
        422,
        'reservation.start_in_past',
        'Cette sortie a déjà commencé : choisissez des dates à venir',
      );
    }
  }

  /**
   * Décision du 12/12 [VALIDÉ le 12/12] : les types proposés à la réservation sont les types
   * prêtables en sortie perso, selon la modalité d'emprunt actuelle (RM-17), même sans unité
   * disponible. [HYPOTHÈSE H181] Un type l'est s'il a au moins une unité, hors rebut, dont la
   * modalité autorise la sortie perso, sur un site qui prête : le réglage par modèle viendra sur
   * ordinateur.
   */
  private personalTypes(): EquipmentTypeRow[] {
    const lending = new Set(this.data.sites.filter((x) => x.lendsEquipment).map((x) => x.id));
    const typeIds = new Set(
      this.browsable(false)
        .filter(
          (eq) => lending.has(eq.siteId) && isLoanModeCompatible(this.loanModeOf(eq), 'personal'),
        )
        .map((eq) => this.typeOf(eq).id),
    );
    return this.data.types.filter((t) => typeIds.has(t.id));
  }

  /** Les sites cochés : chacun prête du matériel, et ils sont rangés dans l'ordre du club. */
  private lendingSites(siteIds: readonly string[]) {
    for (const id of siteIds) this.lendingSite(id, 'reservation.site_not_lending');
    return this.data.sites.filter((x) => siteIds.includes(x.id));
  }

  /**
   * GET /personal-reservations/availability (P11, étape 3). Décision du 12/12 : sur les sites
   * cochés, le disponible affiché est la somme sur ces sites ; tous les types prêtables en perso
   * sont proposés, même à 0. Q72 : les demandes en attente occupent déjà le stock.
   */
  personalAvailability(query: PersonalAvailabilityQuery): PersonalAvailability {
    this.require('reservation.request');
    const period = { startOn: query.startOn, endOn: query.endOn };
    this.checkPersonalPeriod(period);
    const sites = this.lendingSites(query.siteIds);
    const claims = this.reservationClaims();
    const items = this.personalTypes().map((type) => ({
      typeId: type.id,
      typeName: type.name,
      available: sites.reduce(
        (sum, site) => sum + (this.personalAvailableOf(site.id, type.id, period, claims) ?? 0),
        0,
      ),
    }));
    return { ...period, sites: sites.map((x) => ({ id: x.id, name: x.name })), items };
  }

  /**
   * Q67 (validée le 07/12) : une demande sans réponse expire. [HYPOTHÈSE H164] L'API le constate
   * à chaque lecture ou écriture qui touche aux réservations perso, comme le fera une tâche du
   * serveur : la réservation passe « expirée », son journal le note, sans auteur (le système), et
   * l'adhérent en est prévenu par email.
   */
  private expireRequests(): void {
    for (const r of this.data.reservations) {
      if (r.kind !== 'personal' || r.status !== 'requested' || r.expiresOn === undefined) continue;
      if (!isRequestExpired(r.expiresOn, this.today)) continue;
      const row = this.replaceReservation({ ...r, status: 'expired' });
      this.appendReservationEvent(row, 'reservation_expired', { system: true, payload: {} });
      const borrower = row.borrowerId ? this.borrowerById(row.borrowerId) : undefined;
      if (borrower?.email) {
        this.queueReservationEmail(row, borrower, {
          subject: 'demande de réservation expirée',
          intro: `Votre demande de réservation pour votre sortie perso ${this.reservationPeriodText(row)} n'a pas reçu de réponse à temps : elle a expiré.`,
          outro: 'Vous pouvez faire une nouvelle demande dans PeakMat.',
        });
      }
    }
  }

  private appendReservationEvent(
    r: ReservationRow,
    eventType: ReservationEventType,
    extra: { system?: boolean; reason?: string; payload: Record<string, unknown> },
  ): void {
    const at = this.clock().toISOString();
    this.data.reservationEvents.push({
      id: this.newId(),
      reservationId: r.id,
      eventType,
      occurredAt: at,
      recordedAt: at,
      ...(extra.system ? {} : { actorUserId: this.user.id }),
      ...(extra.reason ? { reason: extra.reason } : {}),
      payload: extra.payload,
    });
  }

  /** « du 12/12/2026 au 14/12/2026, aux Calanques ». */
  private reservationPeriodText(r: ReservationRow): string {
    const dates =
      r.startOn === r.endOn
        ? `du ${formatDate(r.startOn)}`
        : `du ${formatDate(r.startOn)} au ${formatDate(r.endOn)}`;
    return r.outingPlace ? `${dates} (${r.outingPlace})` : dates;
  }

  /** Un email à l'adhérent sur sa réservation (Q67, Q68), rangé avec elle. */
  private queueReservationEmail(
    r: ReservationRow,
    borrower: BorrowerRow,
    message: { subject: string; intro: string; outro?: string },
  ): EmailPreview | null {
    if (!borrower.email) return null;
    return this.queueEmail(
      [],
      {
        to: borrower.email,
        subject: `${this.data.settings.clubName} : ${message.subject}`,
        greeting: `Bonjour ${borrower.firstName},`,
        intro: message.intro,
        items: r.lines.map((l) => ({ quantity: l.quantity, designation: this.typeName(l.typeId) })),
        ...(message.outro ? { outro: message.outro } : {}),
      },
      r.id,
    );
  }

  private siteRef(siteId: string) {
    return { id: siteId, name: this.siteName(siteId) };
  }

  /**
   * Décision du 12/12 : le matériel réparti hors du lieu de remise, à déplacer avant la remise
   * (`movesBeforeHandover`).
   */
  private movesOf(r: ReservationRow): Pick<PersonalReservation, 'moves'> {
    const moves = movesBeforeHandover(this.reservationParts(r), r.siteId);
    return moves.length === 0
      ? {}
      : {
          moves: moves.map((m) => ({
            typeId: m.typeId,
            typeName: this.typeName(m.typeId),
            quantity: m.quantity,
            from: this.siteRef(m.siteId),
            to: this.siteRef(r.siteId),
          })),
        };
  }

  /** Q71, Q72 : ce que le stock ne couvre pas, ou plus, d'une demande en attente. */
  private stockShortageOf(
    r: ReservationRow,
    coverage: PendingCoverage | undefined = this.claimsBefore(r.id).coverage,
  ): Pick<PersonalReservation, 'stockShortage'> {
    const short = (coverage?.lines ?? []).filter((l) => l.missing > 0);
    return short.length === 0
      ? {}
      : {
          stockShortage: short.map((l) => ({
            typeId: l.typeId,
            typeName: this.typeName(l.typeId),
            missing: l.missing,
          })),
        };
  }

  /**
   * Q73 : ce que l'utilisateur peut annuler (`cancellationRefusal`) : l'adhérent, sa demande ou sa
   * réservation acceptée ; le responsable du matériel, une réservation acceptée, avec un motif.
   */
  private cancellerOf(r: ReservationRow, own: boolean) {
    if (own) return 'member' as const;
    return this.can('reservation.approve') ? ('manager' as const) : undefined;
  }

  private cancellationOf(
    r: ReservationRow,
    own: boolean,
  ): Pick<PersonalReservation, 'cancellation'> {
    const by = this.cancellerOf(r, own);
    if (!by) return {};
    const status = r.status as PersonalReservation['status'];
    // Le motif se vérifie à l'envoi : ici, seulement l'état.
    return cancellationRefusal(status, by, 'motif') === undefined
      ? { cancellation: { reasonRequired: by === 'manager' } }
      : {};
  }

  /**
   * Une réservation perso, vue par son adhérent ou par qui a `borrower.read` : seuls ceux-là
   * reçoivent le nom de l'emprunteur (section 7, minimisation).
   */
  private personalReservationDto(
    r: ReservationRow,
    coverage?: PendingCoverage,
  ): PersonalReservation {
    const borrower = r.borrowerId ? this.borrowerById(r.borrowerId) : undefined;
    if (!borrower) throw new Error(`Réservation perso sans emprunteur : ${r.id}`);
    const own = borrower.userId === this.user.id;
    const requestedBy = this.person(r.createdBy);
    const decidedBy = this.person(r.decidedBy);
    const cancelledBy = this.person(r.cancelledBy);
    if (!requestedBy) throw new Error(`Auteur inconnu : ${r.id}`);
    const email = this.messages.filter((m) => m.reservationId === r.id).at(-1);
    const status = r.status as PersonalReservation['status'];
    // Décision du 12/12 : l'état de la sortie perso, lu dans ses emprunts une fois retirée.
    const state = outingState(
      { kind: 'personal', status, loans: this.personalOutingLoans(r) },
      this.today,
    );
    return {
      ...this.toReturnOf(
        this.data.loans.filter((l) => l.reservationId === r.id),
        state,
      ),
      id: r.id,
      status,
      state,
      title: this.personalOutingTitle(r),
      ...(r.createdByLoan ? { createdByLoan: true as const } : {}),
      borrower: {
        id: borrower.id,
        displayName:
          own || this.can('borrower.read')
            ? `${borrower.firstName} ${borrower.lastName}`
            : 'Adhérent',
      },
      startOn: r.startOn,
      endOn: r.endOn,
      ...(r.outingPlace ? { outingPlace: r.outingPlace } : {}),
      requestedSites: this.requestedSiteIdsOf(r).map((id) => this.siteRef(id)),
      ...(r.status === 'approved' || r.status === 'fulfilled'
        ? {
            pickupSite: this.siteRef(r.siteId),
            allocation: this.reservationParts(r).map((p) => ({
              typeId: p.typeId,
              typeName: this.typeName(p.typeId),
              site: this.siteRef(p.siteId),
              quantity: p.quantity,
            })),
          }
        : {}),
      ...(r.status === 'approved' ? this.movesOf(r) : {}),
      ...(r.status === 'requested' && this.can('reservation.approve')
        ? this.stockShortageOf(r, coverage)
        : {}),
      lines: r.lines.map((l) => ({
        typeId: l.typeId,
        typeName: this.typeName(l.typeId),
        quantity: l.quantity,
      })),
      ...(() => {
        const declined = this.declinedOf(r);
        return declined.length > 0
          ? {
              declinedLines: declined.map((l) => ({
                typeId: l.typeId,
                typeName: this.typeName(l.typeId),
                quantity: l.quantity,
              })),
            }
          : {};
      })(),
      requestedAt: r.createdAt ?? this.clock().toISOString(),
      requestedBy,
      ...(r.status === 'requested' && r.expiresOn ? { expiresOn: r.expiresOn } : {}),
      ...(r.decidedAt ? { decidedAt: r.decidedAt } : {}),
      ...(decidedBy ? { decidedBy } : {}),
      ...(r.refusalReason ? { refusalReason: r.refusalReason } : {}),
      ...(r.cancelledAt ? { cancelledAt: r.cancelledAt } : {}),
      ...(cancelledBy ? { cancelledBy } : {}),
      ...(r.cancellationReason ? { cancellationReason: r.cancellationReason } : {}),
      ...this.cancellationOf(r, own),
      email: email
        ? { to: email.to, subject: email.subject, text: email.text, items: email.items }
        : null,
      history: this.data.reservationEvents
        .filter((e) => e.reservationId === r.id)
        .map((e) => {
          const actor = this.person(e.actorUserId);
          return {
            eventType: e.eventType,
            occurredAt: e.occurredAt,
            ...(actor ? { actor } : {}),
            ...(e.reason ? { reason: e.reason } : {}),
          };
        }),
    };
  }

  /** Les messages de P11, étape 4, selon la situation de l'emprunteur. */
  private refuseReservation(
    refusal: ReservationRefusal,
    borrower: BorrowerRow,
    own: boolean,
  ): never {
    const year = fiscalYearLabel(this.currentFiscalYear);
    const name = `${borrower.firstName} ${borrower.lastName}`;
    const messages: Readonly<Record<ReservationRefusal, string>> = {
      not_adult: own
        ? 'Réservation refusée : votre majorité n’est pas confirmée. Personne ne réserve au nom d’un mineur : partez en sortie officielle, ou demandez à un adulte de réserver ce matériel dans sa propre sortie perso'
        : `Réservation refusée : la majorité de ${name} n’est pas confirmée. Personne ne réserve au nom d’un mineur`,
      licence_unpaid: own
        ? `Réservation refusée : votre licence n’est pas enregistrée pour l’exercice ${year}. Le trésorier l’enregistre dès votre paiement`
        : `Réservation refusée : la licence de ${name} n’est pas enregistrée pour l’exercice ${year}`,
    };
    throw new RefusedError(422, `reservation.${refusal}`, messages[refusal]);
  }

  /**
   * POST /personal-reservations, P11 étapes 1 à 4. Dans l'ordre : l'emprunteur (celui du compte,
   * toujours relié depuis le 08/12 ; un autre seulement avec `reservation.write`), sa situation pour l'exercice (Q65, licence), les
   * dates, le site de retrait, puis chaque type demandé, réservable et disponible (RM-17, RM-27,
   * H162). Tout est vérifié avant d'écrire. Qui a `reservation.write` réserve sans passer par
   * l'acceptation [VALIDÉ le 07/12] : sa réservation est acceptée d'office, au site de retrait
   * ([HYPOTHÈSE H163]), et l'adhérent reçoit l'email d'acceptation.
   */
  createPersonalReservation(
    input: PersonalReservationCreate,
    key: string,
  ): PersonalReservationCreated {
    return this.idempotent(key, 'personal-reservations', input, () => {
      this.require('reservation.request');
      this.expireRequests();
      let borrower: BorrowerRow;
      if (input.borrowerId !== undefined) {
        this.require('reservation.write');
        borrower = this.borrowerById(input.borrowerId);
      } else {
        // Décision du 08/12 : un compte d'adhérent a sa fiche, créée à l'inscription ; le refus
        // « aucune fiche reliée » disparaît. [HYPOTHÈSE H173] Seul un compte de bénévole du jeu
        // n'en a pas : il réserve pour un adhérent qu'il choisit (`reservation.write`).
        const linked = this.borrowerOfUser(this.user.id);
        if (!linked) {
          throw new InvalidRequestError(
            'reservation.borrower_required',
            'Choisissez l’adhérent pour qui réserver',
          );
        }
        borrower = linked;
      }
      const own = borrower.userId === this.user.id;
      const membership = this.membershipOf(borrower);
      const eligibility = reservationEligibility({
        adultConfirmed: membership.adultConfirmed,
        licencePaid: membership.licencePaidOn !== undefined,
        contributionPaid: membership.contributionPaidOn !== undefined,
      });
      if (!eligibility.allowed) this.refuseReservation(eligibility.refusal, borrower, own);

      const period = { startOn: input.startOn, endOn: input.endOn };
      this.checkPersonalPeriod(period);
      const sites = this.lendingSites(input.siteIds);
      const [site] = sites;
      if (!site) throw new NotFoundError('site.not_found', 'Ce site n’existe pas');
      // Décision du 12/12 : les types prêtables en sortie perso, même à 0. Q71 [VALIDÉ le 12/12] :
      // une quantité au-delà du disponible n'est pas refusée ; le responsable du matériel en juge.
      const reservable = new Set(this.personalTypes().map((t) => t.id));
      for (const line of input.lines) {
        if (!reservable.has(line.typeId)) {
          throw new RefusedError(
            422,
            'reservation.type_not_reservable',
            `${this.typeName(line.typeId) || 'Ce type'} ne se prête pas en sortie perso`,
          );
        }
      }

      // Tout est vérifié : on écrit.
      const direct = this.can('reservation.write');
      const now = this.clock().toISOString();
      const requestedSiteIds = sites.map((x) => x.id);
      // Qui a `reservation.write` réserve d'office : au premier site coché, avec la répartition
      // préremplie (décision du 12/12), comme s'il acceptait lui-même.
      const allocation = direct
        ? this.defaultAllocation(
            input.lines,
            site.id,
            requestedSiteIds,
            (siteId, typeId) =>
              this.personalAvailableOf(siteId, typeId, period, this.reservationClaims()) ?? 0,
          )
        : undefined;
      const row: ReservationRow = {
        id: this.newId(),
        kind: 'personal',
        borrowerId: borrower.id,
        siteId: site.id,
        requestedSiteIds,
        ...(allocation ? { allocation } : {}),
        startOn: input.startOn,
        endOn: input.endOn,
        outingPlace: input.outingPlace.trim(),
        status: direct ? 'approved' : 'requested',
        createdBy: this.user.id,
        createdAt: now,
        ...(direct
          ? { decidedBy: this.user.id, decidedAt: now }
          : {
              expiresOn: requestExpiresOn(
                this.today,
                input.startOn,
                this.data.settings.reservationRequestExpiryDays,
              ),
            }),
        lines: input.lines.map((l) => ({ typeId: l.typeId, quantity: l.quantity })),
      };
      this.data.reservations.push(row);
      this.appendReservationEvent(row, 'reservation_requested', {
        payload: { siteIds: requestedSiteIds },
      });
      if (direct) {
        this.appendReservationEvent(row, 'reservation_approved', {
          payload: { pickupSiteId: site.id, allocation },
        });
        this.queueAcceptance(row, borrower);
      }
      const notices: PersonalReservationCreated['notices'] = [
        direct ? 'approved' : 'awaiting_approval',
        ...(eligibility.contributionReminder ? (['contribution_reminder'] as const) : []),
      ];
      return { reservation: this.personalReservationDto(row), notices };
    });
  }

  /**
   * Q68 : l'email d'acceptation donne le lieu d'emprunt. Q81 [VALIDÉ le 16/12] : acceptée en
   * partie, il dit ce qui est accepté (la liste), et ce qui ne l'est pas. Q105 [VALIDÉ le 18/12] :
   * le motif de l'acceptation partielle, s'il est saisi, suit ce qui n'est pas accepté.
   */
  private queueAcceptance(
    r: ReservationRow,
    borrower: BorrowerRow,
    reason?: string,
  ): EmailPreview | null {
    const declined = this.declinedOf(r);
    const pickup = `Lieu d'emprunt : ${this.siteName(r.siteId)}.`;
    const motive = reason ? `\nMotif : ${reason}` : '';
    return this.queueReservationEmail(r, borrower, {
      subject: declined.length > 0 ? 'réservation acceptée en partie' : 'réservation acceptée',
      intro:
        declined.length > 0
          ? `Votre réservation pour votre sortie perso ${this.reservationPeriodText(r)} est acceptée en partie. Est accepté :`
          : `Votre réservation pour votre sortie perso ${this.reservationPeriodText(r)} est acceptée :`,
      outro:
        declined.length > 0
          ? `N'est pas accepté : ${declined
              .map((l) => `${String(l.quantity)} × ${this.typeName(l.typeId)}`)
              .join(', ')}.${motive}\n${pickup}`
          : pickup,
    });
  }

  /** Q81 : ce qui n'a pas été accepté d'une demande, type par type (`declinedLines`). */
  private declinedOf(r: ReservationRow): { typeId: string; quantity: number }[] {
    return r.requestedLines ? declinedLines(r.requestedLines, r.lines) : [];
  }

  /**
   * Décision du 12/12 : la répartition préremplie d'une demande pour un lieu de remise, type par
   * type (`proposedAllocation`) : le lieu de remise d'abord, le reste sur les autres sites cochés.
   */
  private defaultAllocation(
    lines: readonly { typeId: string; quantity: number }[],
    pickupSiteId: string,
    requestedSiteIds: readonly string[],
    availableAt: (siteId: string, typeId: string) => number,
  ): { typeId: string; siteId: string; quantity: number }[] {
    return lines.flatMap((l) =>
      proposedAllocation(
        l.quantity,
        pickupSiteId,
        [pickupSiteId, ...requestedSiteIds.filter((id) => id !== pickupSiteId)].map((siteId) => ({
          siteId,
          available: availableAt(siteId, l.typeId),
        })),
      ).map((p) => ({ typeId: l.typeId, siteId: p.siteId, quantity: p.quantity })),
    );
  }

  /**
   * La demande dans la file : la situation de l'adhérent, ce qui reste pour elle sur chaque site
   * qui prête (Q72 : après les réservations fermes et les demandes arrivées avant elle), son
   * manque (« Stock insuffisant ») et la répartition préremplie pour chaque lieu de remise.
   */
  private reservationRequestDto(
    r: ReservationRow,
    state: ReturnType<MockStore['pendingCoverages']>,
  ): ReservationRequest {
    const borrower = r.borrowerId ? this.borrowerById(r.borrowerId) : undefined;
    if (!borrower) throw new Error(`Réservation perso sans emprunteur : ${r.id}`);
    const period = { startOn: r.startOn, endOn: r.endOn };
    const { claims, coverage } = this.claimsBefore(r.id, state);
    const lending = this.data.sites.filter((x) => x.lendsEquipment);
    const available = new Map(
      lending.flatMap((site) =>
        r.lines.map(
          (l) =>
            [
              `${site.id}|${l.typeId}`,
              this.personalAvailableOf(site.id, l.typeId, period, claims) ?? 0,
            ] as const,
        ),
      ),
    );
    const availableAt = (siteId: string, typeId: string) =>
      available.get(`${siteId}|${typeId}`) ?? 0;
    return {
      ...this.personalReservationDto(r, coverage),
      contributionPaid: this.membershipOf(borrower).contributionPaidOn !== undefined,
      availability: lending.map((site) => ({
        siteId: site.id,
        siteName: site.name,
        lines: r.lines.map((l) => ({
          typeId: l.typeId,
          available: availableAt(site.id, l.typeId),
        })),
      })),
      proposedAllocations: lending.map((site) => ({
        pickupSiteId: site.id,
        parts: this.defaultAllocation(r.lines, site.id, this.requestedSiteIdsOf(r), availableAt),
      })),
    };
  }

  /**
   * GET /personal-reservations/{id} : la fiche d'une sortie perso, ouverte depuis l'onglet Sorties
   * (Q78, [PROPOSITION de Guillaume, 08/12]). Comme la liste (H174) : sans `borrower.read`, seules
   * les siennes ; une autre n'existe pas pour lui (minimisation, H157).
   */
  personalReservation(id: string): PersonalReservation {
    this.expireRequests();
    const r = this.data.reservations.find((x) => x.id === id && x.kind === 'personal');
    const own = this.borrowerOfUser(this.user.id)?.id;
    if (!r || !(this.can('borrower.read') || (own !== undefined && r.borrowerId === own))) {
      throw new NotFoundError('reservation.not_found', `Aucune réservation ${id}`);
    }
    return this.personalReservationDto(r);
  }

  /** GET /personal-reservations : les demandes à accepter, la plus proche d'abord (écran de décision). */
  reservationRequests(): ReservationRequests {
    this.require('reservation.approve');
    this.expireRequests();
    const state = this.pendingCoverages();
    return {
      items: state.requests
        .toSorted((a, b) => compareDates(a.startOn, b.startOn))
        .map((r) => this.reservationRequestDto(r, state)),
    };
  }

  /**
   * POST /personal-reservations/{id}/decision, P11 étape 5 [VALIDÉ le 07/12] : le responsable du
   * matériel accepte, en choisissant le lieu d'emprunt parmi les sites qui prêtent, ou refuse avec
   * un motif ; l'adhérent reçoit un email dans les deux cas (Q68). [HYPOTHÈSE H163] Il décide au
   * vu du stock que la file lui montre : un manque ne bloque pas l'acceptation.
   */
  decidePersonalReservation(
    id: string,
    input: ReservationDecision,
    key: string,
  ): ReservationDecided {
    return this.idempotent(key, `reservation-decision:${id}`, input, () => {
      this.require('reservation.approve');
      this.expireRequests();
      const r = this.data.reservations.find((x) => x.id === id && x.kind === 'personal');
      if (!r) throw new NotFoundError('reservation.not_found', `Aucune réservation ${id}`);
      if (r.status !== 'requested') {
        throw new RefusedError(
          409,
          'reservation.not_requested',
          r.status === 'expired'
            ? 'Cette demande a expiré : elle ne peut plus être acceptée'
            : 'Cette demande a déjà reçu une réponse',
        );
      }
      const borrower = r.borrowerId ? this.borrowerById(r.borrowerId) : undefined;
      if (!borrower) throw new Error(`Réservation perso sans emprunteur : ${r.id}`);
      const now = this.clock().toISOString();
      let row: ReservationRow;
      let email: EmailPreview | null;
      if (input.decision === 'approve') {
        const site = this.lendingSite(input.pickupSiteId, 'reservation.site_not_lending');
        const requestedSiteIds = this.requestedSiteIdsOf(r);
        // Q81 [VALIDÉ le 16/12] : les quantités acceptées, type par type ; absentes, tout.
        const accepted = input.lines ?? r.lines;
        const acceptedRefusal = acceptedLinesRefusal(r.lines, accepted);
        if (acceptedRefusal === 'nothing_accepted') {
          throw new RefusedError(
            422,
            'reservation.nothing_accepted',
            'Rien n’est accepté : refusez la demande, avec un motif',
          );
        }
        if (acceptedRefusal) {
          throw new RefusedError(
            422,
            'reservation.accepted_lines',
            acceptedRefusal === 'above_requested'
              ? 'Une quantité acceptée ne dépasse pas la demande'
              : 'Donnez une quantité acceptée pour chaque type demandé, et pour eux seuls',
          );
        }
        const allocation = (
          input.allocation ??
          (() => {
            const period = { startOn: r.startOn, endOn: r.endOn };
            const { claims } = this.claimsBefore(r.id);
            return this.defaultAllocation(
              accepted.filter((l) => l.quantity > 0),
              site.id,
              requestedSiteIds,
              (siteId, typeId) => this.personalAvailableOf(siteId, typeId, period, claims) ?? 0,
            );
          })()
        ).filter((p) => p.quantity > 0);
        // [HYPOTHÈSE H180] Chaque type est réparti en entier, sur les sites cochés ou le lieu de
        // remise ; Q81 : en entier, c'est la quantité acceptée. Un manque ne bloque pas
        // l'acceptation (H163, Q71).
        const refusal = allocationRefusal(accepted, allocation, [...requestedSiteIds, site.id]);
        if (refusal === 'site_not_allowed') {
          throw new RefusedError(
            422,
            'reservation.allocation_site',
            'La répartition ne peut porter que sur les sites cochés par l’adhérent ou le lieu de remise',
          );
        }
        if (refusal === 'quantity_mismatch') {
          throw new RefusedError(
            422,
            'reservation.allocation_mismatch',
            'Répartissez chaque type demandé en entier, ni plus ni moins',
          );
        }
        const reduced = declinedLines(r.lines, accepted).length > 0;
        // Q105 (18/12) : le motif ne vaut que pour une acceptation partielle ([HYPOTHÈSE H232]).
        const typed = input.reason?.trim();
        const reason = reduced && typed ? typed : undefined;
        row = this.replaceReservation({
          ...r,
          status: 'approved',
          siteId: site.id,
          allocation,
          // Q81 : la réservation porte les quantités acceptées ; la demande reste lisible.
          ...(reduced
            ? {
                lines: accepted
                  .filter((l) => l.quantity > 0)
                  .map((l) => ({ typeId: l.typeId, quantity: l.quantity })),
                requestedLines: r.lines,
              }
            : {}),
          decidedBy: this.user.id,
          decidedAt: now,
        });
        this.appendReservationEvent(row, 'reservation_approved', {
          ...(reason ? { reason } : {}),
          payload: {
            pickupSiteId: site.id,
            allocation,
            ...(reduced ? { acceptedLines: row.lines } : {}),
          },
        });
        email = this.queueAcceptance(row, borrower, reason);
      } else {
        const reason = input.reason.trim();
        row = this.replaceReservation({
          ...r,
          status: 'refused',
          decidedBy: this.user.id,
          decidedAt: now,
          refusalReason: reason,
        });
        this.appendReservationEvent(row, 'reservation_refused', { reason, payload: {} });
        email = this.queueReservationEmail(row, borrower, {
          subject: 'demande de réservation refusée',
          intro: `Votre demande de réservation pour votre sortie perso ${this.reservationPeriodText(row)} est refusée :`,
          outro: `Motif : ${reason}`,
        });
      }
      return { reservation: this.personalReservationDto(row), email };
    });
  }

  /**
   * POST /personal-reservations/{id}/cancellation, Q73 (réponse du club du 12/12) [VALIDÉ le
   * 12/12] : l'adhérent annule sa demande ou sa réservation acceptée, jusqu'au retrait ; le
   * responsable du matériel annule une réservation acceptée, avec un motif, et l'adhérent reçoit
   * un email. L'événement « réservation annulée » est noté au journal de la réservation ; le stock
   * est libéré (`reservationCounts`).
   */
  cancelPersonalReservation(
    id: string,
    input: ReservationCancellation,
    key: string,
  ): ReservationCancelled {
    return this.idempotent(key, `reservation-cancellation:${id}`, input, () => {
      this.expireRequests();
      const r = this.data.reservations.find((x) => x.id === id && x.kind === 'personal');
      const borrower = r?.borrowerId ? this.borrowerById(r.borrowerId) : undefined;
      const own = borrower !== undefined && borrower.userId === this.user.id;
      // Minimisation (H157) : la réservation d'un autre n'existe pas pour un adhérent.
      if (!r || !borrower || !(own || this.can('borrower.read'))) {
        throw new NotFoundError('reservation.not_found', `Aucune réservation ${id}`);
      }
      const by = this.cancellerOf(r, own);
      if (!by) throw new ForbiddenError('reservation.approve');
      const reason = input.reason?.trim() ?? '';
      const refusal = cancellationRefusal(r.status as PersonalReservation['status'], by, reason);
      if (refusal === 'not_cancellable') {
        throw new RefusedError(
          409,
          'reservation.not_cancellable',
          r.status === 'fulfilled'
            ? 'Le matériel est déjà retiré : la réservation ne s’annule plus'
            : r.status === 'requested'
              ? 'Une demande en attente se refuse, avec un motif'
              : 'Cette réservation n’est plus en cours : rien à annuler',
        );
      }
      if (refusal === 'reason_required') {
        throw new RefusedError(
          422,
          'reservation.reason_required',
          'Donnez le motif de l’annulation : il part à l’adhérent',
        );
      }
      const row = this.replaceReservation({
        ...r,
        status: 'cancelled',
        cancelledBy: this.user.id,
        cancelledAt: this.clock().toISOString(),
        ...(reason ? { cancellationReason: reason } : {}),
      });
      this.appendReservationEvent(row, 'reservation_cancelled', {
        ...(reason ? { reason } : {}),
        payload: { by },
      });
      // Q73 : l'annulation par le responsable part à l'adhérent. Q82 [VALIDÉ le 16/12] : celle
      // d'une réservation acceptée, par l'adhérent, part au responsable qui l'avait acceptée.
      const emailTo = cancellationEmailRecipient(
        r.status as PersonalReservation['status'],
        by,
        r.decidedBy === this.user.id,
      );
      const email =
        emailTo === 'member'
          ? this.queueReservationEmail(row, borrower, {
              subject: 'réservation annulée',
              intro: `Votre réservation pour votre sortie perso ${this.reservationPeriodText(row)} est annulée par le responsable du matériel :`,
              outro: `Motif : ${reason}`,
            })
          : emailTo === 'manager'
            ? this.queueManagerCancellation(row, borrower)
            : null;
      return {
        reservation: this.personalReservationDto(row),
        email,
        ...(email && emailTo ? { emailTo } : {}),
      };
    });
  }

  /**
   * Q82 [VALIDÉ le 16/12] : l'adhérent annule une réservation acceptée ; le responsable du
   * matériel qui l'avait acceptée reçoit un email avec la sortie, les quantités et le lieu de
   * remise. [HYPOTHÈSE H226] À l'adresse de son compte ; il n'est pas rangé avec la réservation,
   * dont l'email est celui de l'adhérent (Mon compte, « Voir l'email reçu »).
   */
  private queueManagerCancellation(r: ReservationRow, borrower: BorrowerRow): EmailPreview | null {
    const manager = this.data.users.find((u) => u.id === r.decidedBy);
    if (!manager?.email) return null;
    return this.queueEmail([], {
      to: manager.email,
      subject: `${this.data.settings.clubName} : réservation annulée par l'adhérent`,
      greeting: `Bonjour ${manager.displayName},`,
      intro: `${borrower.firstName} ${borrower.lastName} a annulé sa réservation pour la sortie perso ${this.reservationPeriodText(r)}, que vous aviez acceptée :`,
      items: r.lines.map((l) => ({ quantity: l.quantity, designation: this.typeName(l.typeId) })),
      outro: `Lieu de remise : ${this.siteName(r.siteId)}.\nLe matériel redevient disponible pour d’autres sorties.`,
    });
  }

  /** GET /me/account : « Mon compte » (section 11), rien d'un autre adhérent. */
  myAccount(): MyAccount {
    this.expireRequests();
    const u = this.user;
    const borrower = this.borrowerOfUser(u.id);
    const names = new Map(this.data.qualificationTypes.map((q) => [q.id, q.name]));
    return {
      displayName: u.displayName,
      email: u.email,
      ...(borrower
        ? {
            borrower: {
              id: borrower.id,
              firstName: borrower.firstName,
              lastName: borrower.lastName,
              qualifications: (borrower.qualificationIds ?? []).flatMap((id) => {
                const name = names.get(id);
                return name ? [name] : [];
              }),
              membership: this.membershipOf(borrower),
            },
          }
        : {}),
      reservations: borrower
        ? this.data.reservations
            // Q89, décision du 15/12 (remplace H193) : « Mes sorties » montre aussi les sorties
            // perso créées par un prêt, avec leur état.
            .filter((r) => r.kind === 'personal' && r.borrowerId === borrower.id)
            .toSorted((a, b) => ((a.createdAt ?? '') < (b.createdAt ?? '') ? 1 : -1))
            .map((r) => this.personalReservationDto(r))
        : [],
      loans: borrower ? this.loanHistoryOf(borrower.id) : [],
    };
  }

  /**
   * Décision du 08/12 [VALIDÉ le 08/12] : l'historique d'emprunt d'un emprunteur, en cours et
   * passés, le plus récent d'abord. [HYPOTHÈSE H172] Un emprunt reste « en cours » tant qu'un de
   * ses équipements n'est pas rendu ; sa date de retour est alors le retour prévu, puis le jour où
   * le dernier équipement est revenu. Chaque équipement garde son propre jour de retour.
   */
  private loanHistoryOf(borrowerId: string): BorrowerLoan[] {
    return this.data.loans
      .filter((l) => l.borrowerId === borrowerId)
      .toSorted((a, b) => compareDates(b.loanedOn, a.loanedOn))
      .flatMap((l) => {
        const items = l.lines.map((x) => {
          const eq = this.equipmentById(x.equipmentId);
          return {
            code: eq.internalCode,
            typeName: this.typeOf(eq).name,
            ...(x.returnedOn ? { returnedOn: x.returnedOn } : {}),
          };
        });
        const [first, ...others] = items;
        if (!first) return [];
        const returned = l.lines.map((x) => x.returnedOn);
        const lastReturn = returned.every((d) => d !== undefined)
          ? returned.toSorted((a, b) => compareDates(b, a))[0]
          : undefined;
        return [
          {
            loanId: l.id,
            kind: l.kind,
            status: lastReturn ? ('closed' as const) : ('open' as const),
            loanedOn: l.loanedOn,
            ...(l.dueOn ? { dueOn: l.dueOn } : {}),
            ...(lastReturn ? { returnedOn: lastReturn } : {}),
            items: [first, ...others],
          },
        ];
      });
  }

  /** GET /borrowers/{id}/loans (décision du 08/12) : l'historique, pour qui a `borrower.read`. */
  borrowerLoans(borrowerId: string): BorrowerLoans {
    this.require('borrower.read');
    return { items: this.loanHistoryOf(this.borrowerById(borrowerId).id) };
  }

  /** P5 : les réservations perso acceptées d'un emprunteur, pas encore retirées (H166). */
  private acceptedReservationsOf(borrowerId: string): BorrowerSummary['acceptedReservations'] {
    return this.data.reservations
      .filter(
        (r) => r.kind === 'personal' && r.status === 'approved' && r.borrowerId === borrowerId,
      )
      .toSorted((a, b) => compareDates(a.startOn, b.startOn))
      .map((r) => ({
        id: r.id,
        startOn: r.startOn,
        endOn: r.endOn,
        pickupSiteName: this.siteName(r.siteId),
        lines: r.lines.map((l) => ({ typeName: this.typeName(l.typeId), quantity: l.quantity })),
      }));
  }

  /** P11, étape 6 : la réservation que ce retrait solde, acceptée et de cet emprunteur (H166). */
  private attachableReservation(
    reservationId: string | undefined,
    borrowerId: string | undefined,
  ): ReservationRow | undefined {
    if (reservationId === undefined) return undefined;
    const r = this.data.reservations.find((x) => x.id === reservationId);
    if (r?.kind !== 'personal' || r.status !== 'approved' || r.borrowerId !== borrowerId) {
      throw new RefusedError(
        422,
        'loan.reservation_not_attachable',
        'Cette réservation n’est pas une réservation acceptée de cet emprunteur',
      );
    }
    return r;
  }

  private writeBorrower(choice: NewBorrower): BorrowerRow {
    // P5 : un adhérent, avec nom, prénom et email facultatif.
    const row: BorrowerRow = {
      id: this.newId(),
      firstName: choice.firstName,
      lastName: choice.lastName,
      kind: 'member',
      // Glossaire : un emprunteur est majeur ; le club le confirme en le créant, comme ceux du jeu
      // (H158). Décision du 08/12 : sans cela, sa cotisation ne pourrait pas se noter (H173).
      adultConfirmedOn: this.today,
      // Phase D (RGPD) : l'écran rappelle à quoi sert l'adresse au moment où on la saisit ; la
      // date de cette information est enregistrée.
      ...(choice.email ? { email: choice.email, emailInformedOn: this.today } : {}),
    };
    this.data.borrowers.push(row);
    return row;
  }

  /**
   * Un équipement remis : il passe « emprunté » avec ses composants (RM-29), et sa première
   * utilisation le met en service, comme dans le jeu fictif. Renvoie les événements écrits.
   */
  private lend(
    eq: EquipmentRow,
    loan: LoanRow,
    accessMode: AccessMode,
    participationMissingFor: number | undefined,
  ): EventRow[] {
    for (const row of [eq, ...this.componentsOf(eq)]) {
      row.availability = 'on_loan';
      row.version += 1;
    }
    const written = [
      this.appendEvent(eq, 'loaned', {
        loanId: loan.id,
        accessMode,
        payload: {
          kind: loan.kind,
          ...(loan.dueOn ? { dueOn: loan.dueOn } : {}),
          ...(loan.outingId ? { outingId: loan.outingId } : {}),
          // RM-18 modifiée le 03/12 : le prêt note que la participation manquait (H12).
          ...(participationMissingFor !== undefined
            ? { participationMissing: { fiscalYear: participationMissingFor } }
            : {}),
        },
      }),
    ];
    if (eq.firstUseStatus === 'never_used') {
      eq.firstUseStatus = 'in_service';
      eq.firstUsedOn = this.today;
      // La date limite en cache (D-22) dépend de la mise en service.
      eq.endOfLife = this.endOfLifeOf(eq);
      written.push(this.appendEvent(eq, 'put_into_service', { loanId: loan.id, payload: {} }));
    }
    return written;
  }

  private appendEvent(
    eq: EquipmentRow,
    eventType: EventType,
    extra: {
      loanId?: string;
      inspectionId?: string;
      accessMode?: AccessMode;
      reason?: string;
      anomalyId?: string;
      disposalId?: string;
      /** Un fait antérieur à sa saisie : un contrôle antidaté (05/12). Sinon, l'instant présent. */
      occurredAt?: string;
      payload: Record<string, unknown>;
    },
  ): EventRow {
    const at = this.clock().toISOString();
    const row: EventRow = {
      id: this.newId(),
      equipmentId: eq.id,
      eventType,
      occurredAt: extra.occurredAt ?? at,
      recordedAt: at,
      actorUserId: this.user.id,
      ...(extra.reason ? { reason: extra.reason } : {}),
      ...(extra.accessMode ? { accessMode: extra.accessMode } : {}),
      payload: extra.payload,
      ...(extra.loanId ? { loanId: extra.loanId } : {}),
      ...(extra.inspectionId ? { inspectionId: extra.inspectionId } : {}),
      ...(extra.anomalyId ? { anomalyId: extra.anomalyId } : {}),
      ...(extra.disposalId ? { disposalId: extra.disposalId } : {}),
    };
    this.data.events.push(row);
    return row;
  }

  /** Même calcul que le jeu fictif : règles valides aujourd'hui, ensemble et composants (RM-10). */
  private endOfLifeOf(eq: EquipmentRow): EndOfLife {
    const type = this.typeOf(eq);
    const model = this.modelOf(eq);
    const rules = selectLifespanRules(
      this.data.lifespanRules,
      {
        modelId: model.id,
        manufacturerId: model.manufacturerId,
        typeId: type.id,
        categoryId: type.categoryId,
      },
      this.today,
    );
    const own = (): EndOfLife => computeEndOfLife(eq, rules, { isPpe: type.isPpe });
    if (!this.data.modelComponents.some((mc) => mc.setModelId === model.id)) return own();
    return combineEndOfLife(
      rules.length > 0 ? own() : undefined,
      this.componentsOf(eq).map((c) => ({ code: c.internalCode, endOfLife: c.endOfLife })),
    );
  }

  /** Range un email dans la boîte d'envoi et en rend l'aperçu. Rien n'est envoyé. */
  private queueEmail(
    loanIds: readonly string[],
    message: {
      to: string;
      subject: string;
      greeting: string;
      intro: string;
      items: EmailPreview['items'];
      /** Une phrase après la liste, par exemple la date de retour. */
      outro?: string;
    },
    reservationId?: string,
  ): EmailPreview {
    const text = [
      message.greeting,
      '',
      message.intro,
      ...message.items.map((i) =>
        'code' in i
          ? `- ${i.code} · ${i.designation}`
          : `- ${String(i.quantity)} × ${i.designation}`,
      ),
      ...(message.outro ? ['', message.outro] : []),
      '',
      this.data.settings.clubName,
    ].join('\n');
    const preview: EmailPreview = {
      to: message.to,
      subject: message.subject,
      text,
      items: message.items,
    };
    this.messages.push({
      ...preview,
      id: this.newId(),
      queuedAt: this.clock().toISOString(),
      loanIds,
      ...(reservationId ? { reservationId } : {}),
    });
    return preview;
  }

  /** uuid v7 (D-20), horodaté à l'instant de l'enregistrement. */
  private newId(): string {
    return uuidv7(this.clock().getTime(), Math.random);
  }
}

/**
 * [HYPOTHÈSE H25] La description de l'anomalie d'un contrôle non conforme : les points non
 * conformes, avec leur commentaire, puis les observations.
 */
function anomalyDescription(points: readonly InspectionPoint[], notes: string | undefined): string {
  const list = points
    .map((p) => {
      const on = p.component ? ` sur ${p.component.code}` : '';
      return `« ${p.label} »${on}${p.comment ? ` (${p.comment})` : ''}`;
    })
    .join(', ');
  return `Contrôle non conforme : ${list}.${notes ? ` ${notes}` : ''}`;
}

/** « 2026-2027 » pour l'exercice 2026. */
function fiscalYearLabel(year: number): string {
  return `${String(year)}-${String(year + 1)}`;
}

/** Décision du 08/12 (H171) : pourquoi la cotisation emprunt ne se note pas, pour l'écran. */
function contributionRefusalOf(b: BorrowerRow): { contributionRefusal?: 'not_adult' } {
  const refusal = contributionRefusal(b.adultConfirmedOn !== undefined);
  return refusal ? { contributionRefusal: refusal } : {};
}

/** Décision du 08/12 (Q76) : pourquoi l'emprunteur n'emprunte pas pour une sortie perso. */
function personalLoanRefusalOf(b: BorrowerRow): { personalLoanRefusal?: 'not_adult' } {
  const refusal = personalLoanRefusal(b.adultConfirmedOn !== undefined);
  return refusal ? { personalLoanRefusal: refusal } : {};
}
