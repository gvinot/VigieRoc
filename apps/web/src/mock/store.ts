/**
 * L'API simulée (D-01) : le jeu fictif en mémoire, lu à travers les règles de packages/domain.
 * Le frontend lui parle comme à la vraie API ; seul l'enregistrement est simulé.
 *
 * Les services de la vraie API (NestJS) suivront la même logique : ces fonctions de lecture sont
 * la référence de ce que chaque route renvoie.
 */
import type {
  ActionCode,
  AlertsResponse,
  DashboardSummary,
  EquipmentDetail,
  EquipmentListQuery,
  EquipmentSummary,
  EventDto,
  Me,
  NeighborsResponse,
} from '@app/contracts';
import {
  ALERT_SEVERITY,
  DEFAULT_ALERT_HORIZONS,
  addDays,
  compareDates,
  effectiveLoanMode,
  effectivePermissions,
  equipmentAlerts,
  evaluateVerdict,
  findNeighbors,
  isQualifiedOn,
  loanAlerts,
  normalizeTypedCode,
  sortAlerts,
  type AlertSettings,
  type AlertType,
  type EquipmentState,
  type EventType,
  type IsoDate,
  type LoanKind,
  type Permission,
  type Verdict,
} from '@app/domain';
import {
  buildDemoDataset,
  type DemoDataset,
  type EquipmentRow,
  type EventRow,
  type UserRow,
} from '@app/fixtures';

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

/** Filtres communs au tableau de bord et aux alertes. */
interface ScopeFilter {
  siteId?: string | undefined;
  categoryId?: string | undefined;
}

export class MockStore {
  private data: DemoDataset;
  private currentUserId: string;

  constructor(private today: IsoDate) {
    this.data = buildDemoDataset(today);
    this.currentUserId = this.defaultUser().id;
  }

  /** Bouton de réinitialisation de la démonstration (phase B section 9). */
  reset(today: IsoDate = this.today): void {
    this.today = today;
    this.data = buildDemoDataset(today);
    this.currentUserId = this.defaultUser().id;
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

  detailOf(eq: EquipmentRow): EquipmentDetail {
    const summary = this.summaryOf(eq);
    const type = this.typeOf(eq);
    const model = this.modelOf(eq);
    const category = this.data.categories.find((c) => c.id === type.categoryId);
    const manufacturer = this.data.manufacturers.find((m) => m.id === model.manufacturerId);
    const verdict = this.verdictOf(eq);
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
  actionsFor(eq: EquipmentRow): ActionCode[] {
    const verdict = this.verdictOf(eq);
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

  /** OPS-01 : le QR ne contient que le code ; la saisie manuelle est tolérante. */
  scan(rawCode: string) {
    const code = normalizeTypedCode(rawCode);
    if (!code)
      throw new InvalidRequestError(
        'scan.invalid_code',
        `« ${rawCode} » n'est pas un identifiant du club`,
      );
    const eq = this.data.equipment.find((e) => e.internalCode === code);
    if (!eq)
      throw new NotFoundError('scan.unknown_code', `Aucun équipement ${code} dans l'inventaire`);
    return { equipment: this.detailOf(eq), actions: this.actionsFor(eq) };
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
      .filter((s) => !query.alert || s.alerts.includes(query.alert))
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
      .map((e): EventDto => {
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
      });
    const start = cursor ? Number(cursor) : 0;
    const end = start + limit;
    return {
      items: rows.slice(start, end),
      ...(end < rows.length ? { nextCursor: String(end) } : {}),
      total: rows.length,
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
      obsolescence: {
        n1: count((v) => v.alerts.includes('obsolescence_n1')),
        n2: count((v) => v.alerts.includes('obsolescence_n2')),
        passed: count((v) => v.alerts.includes('end_of_life_passed')),
      },
      missing: count((v) => v.eq.availability === 'missing'),
      openAnomalies: this.data.anomalies.filter(
        (a) => a.status === 'open' && scopedIds.has(a.equipmentId),
      ).length,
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
}
