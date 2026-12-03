/**
 * L'API simulée (D-01) : le jeu fictif en mémoire, lu à travers les règles de packages/domain.
 * Le frontend lui parle comme à la vraie API ; seul l'enregistrement est simulé.
 *
 * Les services de la vraie API (NestJS) suivront la même logique : ces fonctions sont la référence
 * de ce que chaque route renvoie. Une écriture vérifie tout avant d'écrire, puis change l'état
 * courant et ajoute ses événements au journal ensemble (D-09) : un refus n'écrit rien.
 */
import type {
  ActionCode,
  AlertsResponse,
  BorrowerSearchQuery,
  BorrowerSearchResult,
  EmailPreview,
  DashboardSummary,
  EquipmentCreate,
  EquipmentCreated,
  EquipmentDetail,
  EquipmentListQuery,
  EquipmentSummary,
  EventDto,
  InspectionCreate,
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
  NeighborsResponse,
  ParticipationCreate,
  ParticipationDto,
  PersonalLoanCreate,
  ReturnAnomaly,
  ReturnCreate,
  ReturnItem,
  ReturnLoan,
  ReturnPreview,
  ReturnPreviewRequest,
  ReturnRecorded,
  ReturnRefusal,
  ReturnWarning,
} from '@app/contracts';
import {
  ALERT_SEVERITY,
  DEFAULT_ALERT_HORIZONS,
  ROLE_PERMISSIONS,
  anomalyImmobilizes,
  addDays,
  checklistGaps,
  combineEndOfLife,
  compareDates,
  computeEndOfLife,
  creationDateRefusal,
  firstUseOnCreation,
  initialSafetyStatus,
  nextInternalCode,
  serialDuplicate,
  effectiveLoanMode,
  effectivePermissions,
  effectiveStatus,
  equipmentAlerts,
  evaluateVerdict,
  findNeighbors,
  appliedChecklist,
  componentStatusAfterInspection,
  inspectionKind,
  inspectionRefusal,
  inspectionResult,
  isQualifiedOn,
  loanAlerts,
  matchesVerdictFilter,
  nextInspectionDue,
  normalizeTypedCode,
  participationFiscalYear,
  planReturn,
  safetyStatusAfterAnomaly,
  safetyStatusAfterInspection,
  selectLifespanRules,
  sortAlerts,
  type AccessMode,
  type AlertSettings,
  type AlertType,
  type AnomalySeverity,
  type EndOfLife,
  type EquipmentState,
  type EventType,
  type IsoDate,
  type LoanKind,
  type Permission,
  type Verdict,
} from '@app/domain';
import {
  buildDemoDataset,
  uuidv7,
  type AnomalyRow,
  type BorrowerRow,
  type DemoDataset,
  type EquipmentRow,
  type EventRow,
  type InspectionRow,
  type InspectionTemplateRow,
  type LoanRow,
  type ParticipationRow,
  type UserRow,
} from '@app/fixtures';
import { formatDate } from '../format';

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
  'borrowers' | 'participations' | 'loans' | 'inspections' | 'anomalies' | 'events' | 'equipment'
> & {
  equipment: EquipmentRow[];
  borrowers: BorrowerRow[];
  participations: ParticipationRow[];
  loans: LoanRow[];
  inspections: InspectionRow[];
  anomalies: AnomalyRow[];
  events: EventRow[];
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
    events: [...d.events],
    equipment: [...d.equipment],
  };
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
}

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
    };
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

  private person(userId: string | undefined) {
    const u = this.data.users.find((x) => x.id === userId);
    return u ? { id: u.id, displayName: u.displayName } : undefined;
  }

  // --- Verdicts et alertes ---------------------------------------------------------------

  /** L'état d'un équipement tel que packages/domain l'attend. */
  stateOf(eq: EquipmentRow): EquipmentState {
    const type = this.typeOf(eq);
    const model = this.modelOf(eq);
    const parent = eq.parentEquipmentId ? this.equipmentById(eq.parentEquipmentId) : undefined;
    const components = this.componentsOf(eq);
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
      loanMode: effectiveLoanMode(type.loanMode, model.loanModeOverride),
      ...(parent ? { parentCode: parent.internalCode } : {}),
      ...(components.length > 0 ? { components: components.map((c) => this.stateOf(c)) } : {}),
    };
  }

  verdictOf(eq: EquipmentRow, loanKind?: LoanKind): Verdict {
    return evaluateVerdict(this.stateOf(eq), this.today, {
      settings: { nearEndOfLifeDays: this.data.settings.nearEndOfLifeDays },
      ...(loanKind ? { loanKind } : {}),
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

  // --- Vues ------------------------------------------------------------------------------

  summaryOf(eq: EquipmentRow): EquipmentSummary {
    const type = this.typeOf(eq);
    const verdict = this.verdictOf(eq);
    const location = this.data.locations.find((l) => l.id === eq.locationId);
    return {
      id: eq.id,
      code: eq.internalCode,
      typeId: type.id,
      typeCode: type.code,
      typeName: type.name,
      modelName: this.modelOf(eq).name,
      siteId: eq.siteId,
      siteName: this.siteName(eq.siteId),
      ...(location ? { locationName: location.name } : {}),
      safetyStatus: eq.safetyStatus,
      availability: eq.availability,
      verdict: { title: verdict.title, usable: verdict.usable, loanable: verdict.loanable },
      ...(eq.endOfLife.kind === 'known' ? { endOfLifeOn: eq.endOfLife.date } : {}),
      ...(eq.nextInspectionDueOn ? { nextInspectionDueOn: eq.nextInspectionDueOn } : {}),
      alerts: this.alertsOf(eq, verdict),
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
      modelReference: model.reference,
      ...(eq.serialNumber ? { serialNumber: eq.serialNumber } : {}),
      ...(eq.serialMissingReason ? { serialMissingReason: eq.serialMissingReason } : {}),
      ...(eq.lotNumber ? { lotNumber: eq.lotNumber } : {}),
      ...(eq.manufacturedOn ? { manufacturedOn: eq.manufacturedOn } : {}),
      manufacturedOnPrecision: eq.manufacturedOnPrecision,
      ...(eq.purchasedOn ? { purchasedOn: eq.purchasedOn } : {}),
      firstUseStatus: eq.firstUseStatus,
      ...(eq.firstUsedOn ? { firstUsedOn: eq.firstUsedOn } : {}),
      tracksLength: type.tracksLength,
      ...(eq.lengthM !== undefined ? { lengthM: eq.lengthM } : {}),
      physicalCondition: eq.physicalCondition,
      loanEnabled: eq.isLoanable,
      loanMode: effectiveLoanMode(type.loanMode, model.loanModeOverride),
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
      verdict,
      trace: this.traceOf(eq, verdict),
      ...(eq.notes ? { notes: eq.notes } : {}),
      ...(eq.purchasePriceCents && this.can('finance.read')
        ? { purchasePriceCents: eq.purchasePriceCents }
        : {}),
      version: eq.version,
    };
  }

  /**
   * La trace du verdict (design system, composant Verdict) : les décisions humaines qui
   * l'expliquent, la plus récente d'abord, trois au plus. Les causes automatiques se lisent dans
   * le verdict lui-même.
   */
  private traceOf(eq: EquipmentRow, verdict: Verdict): EquipmentDetail['trace'] {
    const events = this.data.events.filter((e) => e.equipmentId === eq.id && e.actorUserId);
    const latest = (type: EventType, test: (e: EventRow) => boolean = () => true) =>
      events.filter((e) => e.eventType === type && test(e)).at(-1);
    const compliant = (e: EventRow) => e.payload['result'] === 'compliant';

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
            ? latest('created')
            : latest('inspected', compliant),
        );
        break;
      case 'to_complete':
        picked.push(latest('created'));
        break;
      case 'immobilized':
        picked.push(latest('immobilized'), latest('anomaly_reported'), latest('disposal_proposed'));
        break;
      case 'disposed':
        picked.push(latest('disposal_approved'));
        break;
      case 'end_of_life':
      case 'not_usable':
        break;
    }

    return picked
      .filter((e): e is EventRow => e !== undefined)
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1))
      .slice(0, 3)
      .map((e) => {
        const actor = this.person(e.actorUserId);
        if (!actor) throw new Error(`Auteur inconnu : ${e.id}`);
        const description = e.payload['description'];
        const note = typeof description === 'string' ? description : e.reason;
        return {
          eventId: e.id,
          eventType: e.eventType,
          actor,
          occurredAt: e.occurredAt,
          ...(note ? { note } : {}),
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
    if (active && this.can('anomaly.report')) actions.push('report_anomaly');
    if (
      this.data.anomalies.some((a) => a.equipmentId === eq.id && a.status === 'open') &&
      (this.can('inspection.record') || this.can('disposal.propose'))
    ) {
      actions.push('decide_anomaly');
    }
    if (
      this.data.disposals.some((d) => d.equipmentId === eq.id && d.status === 'proposed') &&
      this.can('disposal.approve')
    ) {
      actions.push('approve_disposal');
    }
    if (active && !component && eq.availability !== 'on_loan' && this.can('movement.write')) {
      actions.push('move');
    }
    return actions;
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

  listEquipment(query: EquipmentListQuery) {
    const text = query.q?.toLowerCase();
    const typed = query.q ? normalizeTypedCode(query.q) : undefined;
    const rows = this.browsable(query.includeDisposed ?? false)
      .filter((eq) => this.inScope(eq, query))
      .filter((eq) => !query.typeId || this.typeOf(eq).id === query.typeId)
      .filter((eq) => !query.safetyStatus || eq.safetyStatus === query.safetyStatus)
      .filter((eq) => !query.availability || eq.availability === query.availability)
      .filter((eq) => {
        if (!text) return true;
        if (typed && eq.internalCode === typed) return true;
        const haystack = [
          eq.internalCode,
          eq.serialNumber ?? '',
          this.modelOf(eq).name,
          this.typeOf(eq).name,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(text);
      })
      .map((eq) => this.summaryOf(eq))
      .filter((s) => !query.verdict || s.verdict.title === query.verdict)
      .filter(
        (s) =>
          !query.verdictFilter ||
          matchesVerdictFilter(s.verdict, s.availability, query.verdictFilter),
      )
      .filter((s) => !query.alert || query.alert.some((a) => s.alerts.includes(a)))
      .sort((a, b) => (a.code < b.code ? -1 : 1));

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

  equipmentEvents(eq: EquipmentRow, cursor: string | undefined, limit: number) {
    const rows = this.data.events
      .filter((e) => e.equipmentId === eq.id)
      .slice()
      .reverse()
      .map((e) => this.eventDto(e));
    const start = cursor ? Number(cursor) : 0;
    const end = start + limit;
    return {
      items: rows.slice(start, end),
      ...(end < rows.length ? { nextCursor: String(end) } : {}),
      total: rows.length,
    };
  }

  private eventDto(e: EventRow): EventDto {
    const actor = this.person(e.actorUserId);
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
    };
  }

  /** OPS-02 : unités voisines, par défaut sur le site de l'équipement et sans les rebutés. */
  neighbors(
    eq: EquipmentRow,
    options: {
      originSiteId?: string | undefined;
      includeOtherSites?: boolean | undefined;
      showDisposed?: boolean | undefined;
    },
  ): NeighborsResponse {
    const units = this.browsable(true).map((e) => ({
      id: e.id,
      code: e.internalCode,
      siteId: e.siteId,
      disposed: e.safetyStatus === 'disposed',
    }));
    const current = {
      id: eq.id,
      code: eq.internalCode,
      siteId: eq.siteId,
      disposed: eq.safetyStatus === 'disposed',
    };
    const n = findNeighbors(current, units, {
      originSiteId: options.originSiteId ?? eq.siteId,
      includeOtherSites: options.includeOtherSites ?? false,
      showDisposed: options.showDisposed ?? false,
      siteOrder: this.data.sites.map((s) => s.id),
    });
    const ref = (u: { id: string; code: string; siteId: string } | undefined) =>
      u ? { id: u.id, code: u.code, siteName: this.siteName(u.siteId) } : undefined;
    const previous = ref(n.previous);
    const next = ref(n.next);
    return {
      ...(previous ? { previous } : {}),
      ...(next ? { next } : {}),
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

    const reservedQuantity = (from: IsoDate, to: IsoDate) =>
      this.data.reservations
        .filter((r) => r.status === 'active')
        .filter((r) => !scope.siteId || r.siteId === scope.siteId)
        .filter((r) => compareDates(r.startOn, to) <= 0 && compareDates(from, r.endOn) <= 0)
        .flatMap((r) => r.lines)
        .filter((l) => {
          if (!scope.categoryId) return true;
          return this.data.types.find((t) => t.id === l.typeId)?.categoryId === scope.categoryId;
        })
        .reduce((sum, l) => sum + l.quantity, 0);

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

  sites() {
    return this.data.sites.map((s) => ({
      id: s.id,
      name: s.name,
      locations: this.data.locations
        .filter((l) => l.siteId === s.id)
        .map((l) => ({ id: l.id, name: l.name })),
    }));
  }

  equipmentTypes() {
    return this.data.types.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      categoryId: t.categoryId,
      categoryName: this.data.categories.find((c) => c.id === t.categoryId)?.name ?? '',
      isPpe: t.isPpe,
      loanMode: t.loanMode,
      tracksLength: t.tracksLength,
      inspectionRequired: t.inspectionTemplateId !== undefined,
    }));
  }

  /** INV-03 : le catalogue des modèles, avec leur fabricant et leur type. */
  models(): Model[] {
    return this.data.models.map((m) => ({
      id: m.id,
      name: m.name,
      reference: m.reference,
      manufacturerId: m.manufacturerId,
      manufacturerName: this.data.manufacturers.find((f) => f.id === m.manufacturerId)?.name ?? '',
      typeId: m.typeId,
      typeName: this.data.types.find((t) => t.id === m.typeId)?.name ?? '',
      isSet: this.data.modelComponents.some((mc) => mc.setModelId === m.id),
    }));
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
        throw new RefusedError(
          422,
          `equipment.${refusal}`,
          `${what} ne peut pas être dans le futur`,
        );
      }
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

      // Tout est vérifié : on écrit.
      const firstUse = firstUseOnCreation(input.firstUsedOn);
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
        safetyStatus: initialSafetyStatus(type.inspectionTemplateId !== undefined),
        availability: 'available',
        isLoanable: true,
        endOfLife: { kind: 'undetermined', missing: [] },
        ...(input.purchasePriceCents ? { purchasePriceCents: input.purchasePriceCents } : {}),
        createdAt: this.clock().toISOString(),
        version: 1,
      };
      // La date limite en cache (D-22), par les règles du modèle (RM-08, RM-09, RM-32).
      row.endOfLife = this.endOfLifeOf(row);
      this.data.equipment.push(row);

      const events = [this.appendEvent(row, 'created', { payload: { source: 'unit' } })];
      if (firstUse.firstUseStatus === 'in_service') {
        events.push(this.appendEvent(row, 'put_into_service', { payload: {} }));
      }
      return { equipment: this.detailOf(row), events: events.map((e) => this.eventDto(e)) };
    });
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

  /** Vérifie une participation à enregistrer ; rien n'est écrit. */
  private checkParticipation(
    borrower: { id: string; name: string } | undefined,
    input: ParticipationCreate,
  ): void {
    const year = this.currentFiscalYear;
    if (borrower && this.hasParticipation(borrower.id, year)) {
      throw new RefusedError(
        409,
        'participation.already_recorded',
        `${borrower.name} a déjà une participation enregistrée pour l'exercice ${fiscalYearLabel(year)}`,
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
    const items = this.data.borrowers
      .filter((b) => q === '' || fold(`${b.firstName} ${b.lastName}`).includes(q))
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
      this.checkParticipation({ id: b.id, name: `${b.firstName} ${b.lastName}` }, input);
      return this.participationDto(this.writeParticipation(b.id, input));
    });
  }

  /**
   * POST /loans, sortie perso (P5). Dans l'ordre : l'emprunteur, le verdict de chaque équipement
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
      const borrowerName = `${who.firstName} ${who.lastName}`;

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

      // [HYPOTHÈSE H9] Le retour prévu ne précède pas le prêt.
      if (input.dueOn !== undefined && compareDates(input.dueOn, this.today) < 0) {
        throw new RefusedError(
          422,
          'loan.due_before_loan',
          'La date de retour ne peut pas précéder le jour du prêt',
        );
      }

      const year = this.currentFiscalYear;
      if (input.participation) {
        this.checkParticipation(
          existing ? { id: existing.id, name: borrowerName } : undefined,
          input.participation,
        );
      }
      const participationMissing =
        !input.participation && (!existing || !this.hasParticipation(existing.id, year));
      const warnings: LoanWarning[] = participationMissing
        ? [{ code: 'participation_missing', fiscalYear: year }]
        : [];

      // Tout est vérifié : on écrit.
      const borrower = 'id' in who ? who : this.writeBorrower(who);
      const participation = input.participation
        ? this.writeParticipation(borrower.id, input.participation)
        : undefined;
      const loan: LoanRow = {
        id: this.newId(),
        kind: 'personal',
        borrowerId: borrower.id,
        handedOverBy: this.user.id,
        loanedOn: this.today,
        ...(input.dueOn ? { dueOn: input.dueOn } : {}),
        status: 'open',
        lines: lines.map((l) => ({ equipmentId: l.eq.id })),
      };
      this.data.loans.push(loan);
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
            // Validé le 03/12 : la date de retour, quand elle est fixée (RM-20).
            ...(loan.dueOn ? { outro: `Date de retour prévue : ${formatDate(loan.dueOn)}.` } : {}),
          })
        : null;

      const handedOverBy = this.person(loan.handedOverBy);
      if (!handedOverBy) throw new Error(`Auteur inconnu : ${loan.id}`);
      return {
        loan: {
          id: loan.id,
          kind: 'personal',
          borrowerId: borrower.id,
          handedOverBy,
          loanedOn: loan.loanedOn,
          ...(loan.dueOn ? { dueOn: loan.dueOn } : {}),
          lines: lines.map((l) => ({ equipmentId: l.eq.id, code: l.eq.internalCode })),
        },
        ...(participation ? { participation: this.participationDto(participation) } : {}),
        warnings,
        events: events.map((e) => this.eventDto(e)),
        email,
      };
    });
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
      if (problems.some((p) => anomalyImmobilizes(p.problem.severity, p.problem.immobilize))) {
        this.require('safety.restrict');
      }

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
        const immobilizing = anomalyImmobilizes(problem.severity, problem.immobilize);
        const anomaly: AnomalyRow = {
          id: this.newId(),
          equipmentId: eq.id,
          reportedBy: this.user.id,
          reportedOn: this.today,
          description: problem.description,
          severity: problem.severity,
          immobilizing,
          loanId,
          status: 'open',
        };
        this.data.anomalies.push(anomaly);
        events.push(
          this.appendEvent(eq, 'anomaly_reported', {
            loanId,
            accessMode: 'scan',
            anomalyId: anomaly.id,
            payload: { description: problem.description, severity: problem.severity },
          }),
        );
        // Section 4 : Autorisé ou À contrôler → Immobilisé ; rien ne change sinon (RM-04).
        const after = safetyStatusAfterAnomaly(eq.safetyStatus, immobilizing);
        if (after !== eq.safetyStatus) {
          eq.safetyStatus = after;
          eq.version += 1;
          events.push(
            this.appendEvent(eq, 'immobilized', {
              loanId,
              accessMode: 'scan',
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
          severity: problem.severity,
          immobilizing,
          loanId,
        };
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
  private requireQualified(): void {
    const user = this.user;
    if (!user.roles.some((r) => ROLE_PERMISSIONS[r].includes('inspection.record'))) {
      throw new ForbiddenError('inspection.record');
    }
    if (!isQualifiedOn(user.qualifications, this.today)) {
      throw new ForbiddenError(
        'inspection.record',
        'inspection.not_qualified',
        'Enregistrer un contrôle demande une habilitation EPI valide à la date du contrôle',
      );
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
  private inspectableTemplate(eq: EquipmentRow): {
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
          `${code} est rebuté : il ne se contrôle plus (RM-06)`,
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
          `Le type ${typeName} n'a pas de modèle de contrôle : ${code} ne se contrôle pas dans l'application (H6)`,
        );
      case 'no_checklist':
        throw new RefusedError(
          422,
          'inspection.no_checklist',
          `La liste de points du type ${typeName} n'est pas encore fournie : le contrôle de ${code} ne peut pas être enregistré. La grille FFME est attendue (Q22) et l'application n'invente aucun critère`,
        );
      case 'immobilized':
        throw new RefusedError(
          422,
          'inspection.immobilized',
          `${code} est immobilisé : sa remise en service passe par le traitement de l'anomalie (P8)`,
        );
    }
  }

  /** GET /equipment/{id}/inspection-template (OPS-07) : la liste de points, ou le refus. */
  inspectionTemplateFor(eq: EquipmentRow): InspectionTemplate {
    this.requireQualified();
    const { template: t, checklist } = this.inspectableTemplate(eq);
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
   * prochaine échéance, comptée depuis aujourd'hui.
   */
  private evaluateInspection(input: InspectionPreviewRequest) {
    this.requireQualified();
    const eq = this.equipmentById(input.equipmentId);
    const { template, checklist } = this.inspectableTemplate(eq);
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
    const nextDueOn =
      result === 'compliant' ? nextInspectionDue(this.today, template.periodMonths) : undefined;
    const preview: InspectionPreview = {
      kind: inspectionKind(eq.nextInspectionDueOn),
      result,
      safetyStatusBefore: eq.safetyStatus,
      safetyStatusAfter: safetyStatusAfterInspection(
        result,
        components.map((c) => c.after),
      ),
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
    return { eq, template, checklist, points, components, preview };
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
      const { eq, template, checklist, points, components, preview } =
        this.evaluateInspection(input);
      const nonCompliant = preview.result === 'non_compliant';
      if (nonCompliant) {
        this.require('anomaly.report');
        this.require('safety.restrict');
      }
      const severity = input.severity;
      if (nonCompliant && severity === undefined) {
        throw new Error('Q39 : le contrat exige une gravité pour un contrôle non conforme');
      }

      // Tout est vérifié : on écrit.
      const row: InspectionRow = {
        id: this.newId(),
        equipmentId: eq.id,
        templateId: template.id,
        kind: preview.kind,
        inspectorId: this.user.id,
        inspectedOn: this.today,
        result: preview.result,
        physicalCondition: input.physicalCondition,
        ...(input.notes ? { notes: input.notes } : {}),
        ...(preview.nextDueOn ? { nextDueOn: preview.nextDueOn } : {}),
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
      eq.physicalCondition = input.physicalCondition;
      if (preview.nextDueOn) eq.nextInspectionDueOn = preview.nextDueOn;
      eq.version += 1;

      const noted = (list: readonly InspectionPoint[]) =>
        list.map((p) => ({
          order: p.order,
          label: p.label,
          ...(p.comment ? { comment: p.comment } : {}),
        }));
      const access = { inspectionId: row.id, accessMode: input.accessMode };
      const events: EventRow[] = [
        this.appendEvent(eq, 'inspected', {
          ...access,
          payload: {
            result: preview.result,
            kind: preview.kind,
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
      if (nonCompliant && severity) {
        anomaly = {
          id: this.newId(),
          equipmentId: eq.id,
          reportedBy: this.user.id,
          reportedOn: this.today,
          description: anomalyDescription(preview.nonCompliant, input.notes),
          severity,
          // P7 : un contrôle non conforme immobilise ; Q39 l'impose pour majeure et critique.
          immobilizing: true,
          status: 'open',
        };
        this.data.anomalies.push(anomaly);
        events.push(
          this.appendEvent(eq, 'anomaly_reported', {
            ...access,
            anomalyId: anomaly.id,
            payload: { description: anomaly.description, severity },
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
            reason: anomaly?.description ?? `Contrôle de ${eq.internalCode} non conforme`,
            payload: { setCode: eq.internalCode },
          }),
        );
      }

      // Section 4 et RM-10. Seule une restriction s'écrit en événement : le passage d'À contrôler
      // à Autorisé est l'acte nominatif et motivé du contrôle conforme lui-même (RM-04, RM-05).
      if (preview.safetyStatusAfter !== eq.safetyStatus) {
        eq.safetyStatus = preview.safetyStatusAfter;
        if (preview.safetyStatusAfter === 'immobilized') {
          events.push(
            this.appendEvent(eq, 'immobilized', {
              ...access,
              ...(anomaly ? { anomalyId: anomaly.id } : {}),
              reason: anomaly
                ? anomaly.description
                : `RM-10 : l'ensemble suit son composant ${preview.restrictingComponents.map((c) => c.code).join(', ')}`,
              payload: {},
            }),
          );
        }
      }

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
   * rebutés, les immobilisés (file des anomalies) et les composants n'y sont pas.
   */
  inspectionsDue(): InspectionsDue {
    const items = this.browsable(false).flatMap((eq): InspectionDueItem[] => {
      const status = effectiveStatus(this.stateOf(eq).safety, this.today);
      if (status.status !== 'to_inspect') return [];
      // [HYPOTHÈSE H22] Jamais contrôlé conforme : le contrôle de mise en service.
      const cause =
        status.cause === 'recorded' && eq.nextInspectionDueOn === undefined
          ? 'commissioning'
          : status.cause;
      return [
        {
          equipmentId: eq.id,
          code: eq.internalCode,
          typeName: this.typeOf(eq).name,
          modelName: this.modelOf(eq).name,
          siteName: this.siteName(eq.siteId),
          cause,
          ...(status.dueOn ? { dueOn: status.dueOn } : {}),
          checklistAvailable: this.checklistOf(eq).length > 0,
        },
      ];
    });
    items.sort((a, b) => {
      if (a.dueOn && b.dueOn && a.dueOn !== b.dueOn) return compareDates(a.dueOn, b.dueOn);
      if (a.dueOn && !b.dueOn) return -1;
      if (!a.dueOn && b.dueOn) return 1;
      return a.code < b.code ? -1 : 1;
    });
    return { items };
  }

  private writeBorrower(choice: NewBorrower): BorrowerRow {
    // P5 : un adhérent, avec nom, prénom et email facultatif.
    const row: BorrowerRow = {
      id: this.newId(),
      firstName: choice.firstName,
      lastName: choice.lastName,
      kind: 'member',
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
      payload: Record<string, unknown>;
    },
  ): EventRow {
    const at = this.clock().toISOString();
    const row: EventRow = {
      id: this.newId(),
      equipmentId: eq.id,
      eventType,
      occurredAt: at,
      recordedAt: at,
      actorUserId: this.user.id,
      ...(extra.reason ? { reason: extra.reason } : {}),
      ...(extra.accessMode ? { accessMode: extra.accessMode } : {}),
      payload: extra.payload,
      ...(extra.loanId ? { loanId: extra.loanId } : {}),
      ...(extra.inspectionId ? { inspectionId: extra.inspectionId } : {}),
      ...(extra.anomalyId ? { anomalyId: extra.anomalyId } : {}),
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
  ): EmailPreview {
    const text = [
      message.greeting,
      '',
      message.intro,
      ...message.items.map((i) => `- ${i.code} · ${i.designation}`),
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
