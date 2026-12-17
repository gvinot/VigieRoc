/**
 * Les lignes du jeu fictif, au plus près des tables de la phase C (noms en camelCase).
 * Seules les colonnes utiles au prototype sont présentes.
 */
import type {
  AccessMode,
  AnomalyNature,
  AnomalySeverity,
  Availability,
  DatePrecision,
  EndOfLife,
  EventType,
  FirstUseStatus,
  InspectionItemResult,
  InspectionKind,
  InspectionResult,
  IsoDate,
  LifespanRule,
  LoanKind,
  LoanMode,
  PhysicalCondition,
  PpeQualification,
  Role,
  SafetyStatus,
  DisposalStatus,
  PlaceColor,
  PersonalReservationStatus,
  ReservationEventType,
} from '@app/domain';

/** Instant ISO 8601, par exemple 2026-12-02T09:30:00.000Z. */
export type DateTime = string;

export interface ClubSettingsRow {
  readonly clubName: string;
  /** Mois de début d'exercice : 10 pour octobre (phase B, glossaire). */
  readonly fiscalYearStartMonth: number;
  readonly participationAmountCents: number;
  readonly obsolescenceN1Months: number;
  readonly obsolescenceN2Months: number;
  readonly inspectionSoonDays: number;
  /** RM-20 : valeur de démonstration, à fixer par le club (Q44). */
  readonly longLoanDays: number;
  readonly reminderDaysBeforeDue: number;
  readonly nearEndOfLifeDays: number;
  readonly scanRequired: boolean;
  readonly borrowerRetentionYears: number;
  /**
   * « Marge avant une sortie » ([PROPOSITION de Guillaume du 06/12], H112, H113) : les jours entre
   * le retour prévu d'un prêt perso et le début d'une sortie, pour l'avertissement des
   * réservations. 0 par défaut (Q62).
   */
  readonly outingMarginDays: number;
  /**
   * Q67 : le délai d'acceptation d'une réservation perso, en jours ([PROPOSITION], phase B
   * section 11) ; une demande sans réponse expire au plus tard la veille de la sortie.
   */
  readonly reservationRequestExpiryDays: number;
}

export interface CategoryRow {
  readonly id: string;
  readonly name: string;
  readonly order: number;
}

export interface EquipmentTypeRow {
  readonly id: string;
  readonly categoryId: string;
  readonly code: string;
  readonly name: string;
  readonly isPpe: boolean;
  readonly unit: 'piece' | 'pair';
  /**
   * RM-17 ; [PROPOSITION du 07/12, à valider] facultative : la valeur par défaut de ses modèles et
   * de ses équipements (`effectiveLoanMode`).
   */
  readonly loanMode?: LoanMode;
  readonly tracksLength: boolean;
  readonly inspectionTemplateId?: string;
}

export interface ManufacturerRow {
  readonly id: string;
  readonly name: string;
  readonly country: string;
}

export interface ModelRow {
  readonly id: string;
  readonly manufacturerId: string;
  readonly typeId: string;
  readonly reference: string;
  readonly name: string;
  /** RM-28 : modalité ajustée pour ce modèle. */
  readonly loanModeOverride?: LoanMode;
  readonly lengthM?: number;
  readonly replacementPriceCents?: number;
  /**
   * Décision du club du 06/12 : « Marge avant une sortie (jours) » du modèle, vide par défaut.
   * Vide, c'est le paramètre du club (`outingMarginDays`). Phase C, à ajouter :
   * `models.outing_margin_days`.
   */
  readonly outingMarginDays?: number;
}

export interface ModelComponentRow {
  readonly setModelId: string;
  readonly componentModelId: string;
  readonly quantity: number;
}

export interface LifespanRuleRow extends LifespanRule {
  /** D'où vient la règle, en clair. */
  readonly sourceLabel: string;
}

export interface InspectionTemplateRow {
  readonly id: string;
  readonly name: string;
  readonly version: number;
  readonly periodMonths: number;
  readonly sourceLabel: string;
  /**
   * Phase C, `inspection_template_items` : un point sans type de composant visé porte sur
   * l'équipement lui-même ; sinon, sur chaque composant rattaché de ce type (P7, étape 5).
   */
  readonly items: readonly {
    readonly order: number;
    readonly label: string;
    readonly componentTypeId?: string;
  }[];
}

/** Phase C, `sites` : la couleur repère le lieu (H39). */
export interface SiteRow {
  readonly id: string;
  readonly name: string;
  readonly color?: PlaceColor;
  /**
   * Décision du club du 06/12 (RM-03 restreint) : « Prête du matériel ». Un site qui ne prête pas
   * garde son matériel Utilisable, jamais Prêtable. Phase C, à ajouter : `sites.lends_equipment`.
   */
  readonly lendsEquipment: boolean;
}

/** Phase C, `locations` : sans couleur, l'emplacement prend celle de son site (composant Lieu). */
export interface LocationRow {
  readonly id: string;
  readonly siteId: string;
  readonly name: string;
  readonly color?: PlaceColor;
}

export interface UserRow {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly roles: readonly Role[];
  readonly qualifications: readonly PpeQualification[];
  /** Ce que ce profil permet de montrer en démonstration. */
  readonly demoDescription: string;
}

export interface BorrowerRow {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly kind: 'member' | 'instructor';
  readonly email?: string;
  readonly emailInformedOn?: IsoDate;
  /** Phase C, « compte lié » (section 11) : le compte de l'adhérent, s'il en a un. */
  readonly userId?: string;
  /**
   * Phase C, `adult_confirmed_at` (section 11) : le jour où « Je suis majeur » a été coché, ou
   * confirmé par le club (H158). Vide : majorité non confirmée (Q65).
   */
  readonly adultConfirmedOn?: IsoDate;
  /** Phase C, `borrower_qualifications` : les diplômes déclarés, facultatifs. */
  readonly qualificationIds?: readonly string[];
}

/** Phase C, `licences` (section 11) : une par emprunteur et par exercice, saisie par le trésorier. */
export interface LicenceRow {
  readonly id: string;
  readonly borrowerId: string;
  /** Année de début de l'exercice : 2026 pour l'exercice 2026-2027. */
  readonly fiscalYear: number;
  readonly paidOn: IsoDate;
  readonly recordedBy: string;
}

/** Phase C, `qualification_types` : la liste des diplômes, paramétrée par le club sur ordinateur. */
export interface QualificationTypeRow {
  readonly id: string;
  readonly name: string;
  readonly order: number;
}

export interface ParticipationRow {
  readonly id: string;
  readonly borrowerId: string;
  /** Année de début de l'exercice : 2026 pour l'exercice 2026-2027. */
  readonly fiscalYear: number;
  readonly paidOn: IsoDate;
  readonly amountCents: number;
  readonly recordedBy: string;
}

export interface OutingRow {
  readonly id: string;
  readonly title: string;
  readonly startOn: IsoDate;
  readonly endOn: IsoDate;
  readonly place: string;
  readonly leaderBorrowerId: string;
  /** Validation par le président (qui, quand). */
  readonly approvedByName?: string;
  readonly approvedOn?: IsoDate;
  /**
   * Validé le 07/12 ([HYPOTHÈSE H145]) : validée par le président lui-même (`president`, son
   * compte dans `approvedBy`), ou notée par quelqu'un (`noted`, `notedBy` et `notedAt`).
   */
  readonly approvalKind?: 'president' | 'noted';
  readonly approvedBy?: string;
  readonly notedBy?: string;
  readonly notedAt?: string;
  readonly status: 'planned' | 'approved' | 'done';
  /** Qui a créé la sortie, et quand : le journal est celui des équipements ([HYPOTHÈSE H51]). */
  readonly createdBy?: string;
  readonly createdAt?: string;
}

export interface ReservationRow {
  readonly id: string;
  readonly outingId?: string;
  readonly borrowerId?: string;
  /**
   * Le site de la réservation (RM-27). Pour une sortie perso, le lieu d'emprunt (le lieu de
   * remise) choisi par le responsable du matériel à l'acceptation ; avant, le premier site coché.
   */
  readonly siteId: string;
  readonly startOn: IsoDate;
  readonly endOn: IsoDate;
  /**
   * Une sortie officielle : active, remise, annulée. Une sortie perso (section 11) : demandée,
   * acceptée, refusée, expirée, retirée.
   */
  readonly status: 'active' | 'cancelled' | PersonalReservationStatus;
  readonly createdBy: string;
  readonly createdAt?: string;
  /** Phase C, `reservations.kind` (section 11) ; absent pour une sortie officielle. */
  readonly kind?: 'personal';
  /** Phase C, `outing_place` : le lieu de la sortie perso. */
  readonly outingPlace?: string;
  /** Décision du 12/12 : les sites cochés par l'adhérent (P11, étape 2), dans l'ordre du club. */
  readonly requestedSiteIds?: readonly string[];
  /**
   * Décision du 12/12 : la répartition par site et par type d'une réservation perso acceptée ;
   * c'est elle qui compte dans le stock de chaque site.
   */
  readonly allocation?: readonly {
    readonly typeId: string;
    readonly siteId: string;
    readonly quantity: number;
  }[];
  /**
   * Q81 (décision du 16/12) : la demande telle qu'elle était, quand le responsable du matériel en
   * a accepté une partie ; `lines` porte alors les quantités acceptées.
   */
  readonly requestedLines?: readonly { readonly typeId: string; readonly quantity: number }[];
  /** Q67 : le dernier jour où la demande peut recevoir une réponse (H164). */
  readonly expiresOn?: IsoDate;
  /** Phase C, `decided_by`, `decided_at`, `refusal_reason`. */
  readonly decidedBy?: string;
  readonly decidedAt?: string;
  readonly refusalReason?: string;
  /** Q73 : l'annulation, par l'adhérent ou par le responsable du matériel, avec son motif. */
  readonly cancelledBy?: string;
  readonly cancelledAt?: string;
  readonly cancellationReason?: string;
  /** L'emprunt rattaché au retrait (P5, H166). */
  readonly loanId?: string;
  /**
   * Décision du 12/12 : la sortie perso créée par un prêt sans réservation (P5), retirée dès sa
   * création ; sans lieu de la sortie, elle s'appelle « Sortie perso de P. Nom ».
   */
  readonly createdByLoan?: true;
  readonly lines: readonly {
    readonly typeId: string;
    readonly quantity: number;
    /** P3, étape 3 : les unités qui manquaient le jour de la réservation. */
    readonly missing?: number;
  }[];
}

export interface LoanLineRow {
  readonly equipmentId: string;
  returnedOn?: IsoDate;
  receivedBy?: string;
}

export interface LoanRow {
  readonly id: string;
  readonly kind: LoanKind;
  readonly outingId?: string;
  /** Phase C, `loans.reservation` : la réservation perso retirée (P11, étape 6). */
  readonly reservationId?: string;
  readonly borrowerId: string;
  readonly pickedUpByName?: string;
  readonly handedOverBy: string;
  readonly loanedOn: IsoDate;
  readonly dueOn?: IsoDate;
  /** OPS-03, 05/12 : le lieu de retour, facultatif ; un emplacement seulement avec son site. */
  readonly returnPlace?: { readonly siteId: string; readonly locationId?: string };
  status: 'open' | 'closed';
  readonly lines: LoanLineRow[];
}

/** Réponse à un point, nature et résultat d'un contrôle : définis dans packages/domain (P7). */
export type { InspectionItemResult };

export interface InspectionRow {
  readonly id: string;
  readonly equipmentId: string;
  readonly templateId: string;
  readonly kind: InspectionKind;
  readonly inspectorId: string;
  readonly inspectedOn: IsoDate;
  readonly result: InspectionResult;
  readonly physicalCondition: PhysicalCondition;
  readonly notes?: string;
  readonly nextDueOn?: IsoDate;
  /** [HYPOTHÈSE H43] Le contrôle d'une remise en service, lié à son anomalie (P8, RM-05). */
  readonly anomalyId?: string;
  /** Décision du 05/12 : les points cochés Conforme d'un coup par « Tout conforme ». */
  readonly bulkCompliant?: readonly number[];
  readonly results: readonly {
    readonly item: string;
    /** Le composant sur lequel porte le point (P7, étape 5 ; [HYPOTHÈSE H27]). */
    readonly componentId?: string;
    readonly result: InspectionItemResult;
    readonly comment?: string;
  }[];
}

/** Gravité Q39 (validée le 03/12) : mineure, majeure, critique, définie dans packages/domain. */
export type { AnomalySeverity };

export interface AnomalyRow {
  readonly id: string;
  readonly equipmentId: string;
  readonly reportedBy: string;
  readonly reportedOn: IsoDate;
  readonly description: string;
  readonly severity?: AnomalySeverity;
  /**
   * [VALIDÉ le 07/12] Dégât constaté, événement subi ou autre ; absente pour une anomalie
   * d'avant les natures. Phase C, à ajouter : `anomalies.nature` ([HYPOTHÈSE H147]).
   */
  readonly nature?: AnomalyNature;
  /**
   * L'état physique déclaré au signalement, ou noté par le contrôle qui a ouvert l'anomalie, et qui
   * l'a déclaré. Phase C, à ajouter : `anomalies.declared_physical_condition`, `declared_by`.
   */
  readonly declaredCondition?: PhysicalCondition;
  readonly declaredBy?: string;
  readonly immobilizing: boolean;
  /** Emprunt de la ligne d'origine (phase C), pour un problème signalé au retour (P6). */
  readonly loanId?: string;
  status: 'open' | 'decided';
  decision?:
    | 'returned_to_service'
    | 'component_replaced'
    | 'sent_to_maintenance'
    | 'disposal_proposed'
    | 'closed_in_service';
  decidedBy?: string;
  decidedOn?: IsoDate;
  note?: string;
  /** L'état physique retenu par la décision (P8, [VALIDÉ le 07/12]). */
  decidedCondition?: PhysicalCondition;
}

export interface DisposalRow {
  readonly id: string;
  readonly equipmentId: string;
  /** L'anomalie dont la décision a proposé ce rebut (P8). */
  readonly anomalyId?: string;
  readonly proposedBy: string;
  readonly proposedOn: IsoDate;
  readonly reason: string;
  status: DisposalStatus;
  approvedBy?: string;
  approvedOn?: IsoDate;
  /** [HYPOTHÈSE H47] Le statut d'avant le rebut, rendu par une annulation (section 4). */
  previousSafetyStatus?: SafetyStatus;
  /** Refus par un administrateur, avec son motif. */
  refusedBy?: string;
  refusedOn?: IsoDate;
  refusalReason?: string;
  /** Annulation d'un rebut validé, par un administrateur, avec son motif (RM-06). */
  cancelledBy?: string;
  cancelledOn?: IsoDate;
  cancellationReason?: string;
}

export interface EquipmentRow {
  readonly id: string;
  /** D-24 : immuable. */
  readonly internalCode: string;
  readonly modelId: string;
  readonly manufacturerId: string;
  parentEquipmentId?: string;
  /**
   * [HYPOTHÈSE H216] Décision du 16/12 : un nom libre donné par le club, facultatif. Phase C, à
   * ajouter : `equipment.internal_name`.
   */
  internalName?: string;
  readonly serialNumber?: string;
  readonly serialMissingReason?: 'not_provided' | 'illegible' | 'to_enter';
  readonly lotNumber?: string;
  readonly manufacturedOn?: IsoDate;
  readonly manufacturedOnPrecision: DatePrecision;
  readonly purchasedOn?: IsoDate;
  firstUseStatus: FirstUseStatus;
  firstUsedOn?: IsoDate;
  /**
   * Phase C, à ajouter : `first_used_on_precision`, comme pour la fabrication. Au mois pour une mise
   * en service saisie à la création (05/12) ; absente, au jour.
   */
  firstUsedOnPrecision?: DatePrecision;
  lengthM?: number;
  siteId: string;
  locationId?: string;
  physicalCondition: PhysicalCondition;
  safetyStatus: SafetyStatus;
  availability: Availability;
  isLoanable: boolean;
  /**
   * [PROPOSITION du 07/12, à valider] La modalité choisie pour cet équipement ; absente, « comme
   * le modèle ». Phase C, à ajouter : `equipment.loan_mode`.
   */
  loanModeOverride?: LoanMode;
  /** Cache de la date limite (D-22), avec son état (Q42). */
  endOfLife: EndOfLife;
  nextInspectionDueOn?: IsoDate;
  readonly purchasePriceCents?: number;
  notes?: string;
  readonly createdAt: DateTime;
  version: number;
}

/**
 * Phase C, table `physical_identifiers` : la nature QR seulement dans le prototype. Un équipement a
 * au plus un QR actif (RM-12) ; son étiquette se lit dans ce QR actif (demande du 06/12, H102).
 */
export interface PhysicalIdentifierRow {
  readonly id: string;
  readonly equipmentId: string;
  readonly kind: 'qr';
  /** Le code seul (D-24, révision du 25/11). */
  readonly value: string;
  readonly createdAt: DateTime;
  /** Phase C, à ajouter (H102) : la planche est partie à l'impression. */
  readonly printedAt?: DateTime;
  readonly printedBy?: string;
  /** Phase C, à ajouter (H102) : le premier scan de ce code par la caméra. */
  confirmedAt?: DateTime;
  confirmedBy?: string;
  /** Phase C : retrait et motif. Réimprimée, ou étiquette manquante (H104). */
  removedAt?: DateTime;
  removalReason?: 'reprinted' | 'label_missing';
}

export interface EventRow {
  readonly id: string;
  readonly equipmentId: string;
  readonly eventType: EventType;
  readonly occurredAt: DateTime;
  readonly recordedAt: DateTime;
  readonly actorUserId?: string;
  readonly reason?: string;
  readonly accessMode?: AccessMode;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly loanId?: string;
  readonly inspectionId?: string;
  readonly anomalyId?: string;
  readonly disposalId?: string;
  /** RM-07 : l'événement que cette correction annule ; il reste au journal. */
  readonly correctsEventId?: string;
}

/**
 * [HYPOTHÈSE H165] Le journal d'une réservation : réservation demandée, acceptée, refusée,
 * expirée. En ajout seul, comme `events` (RM-07), mais sans équipement (Q70).
 */
export interface ReservationEventRow {
  readonly id: string;
  readonly reservationId: string;
  readonly eventType: ReservationEventType;
  readonly occurredAt: DateTime;
  readonly recordedAt: DateTime;
  /** Absent pour le système (expiration). */
  readonly actorUserId?: string;
  /** Le motif d'un refus. */
  readonly reason?: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/** Les quinze scénarios de la phase C, et les cas du composant Verdict ajoutés pour la démo. */
export type ScenarioId =
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'S10'
  | 'S11'
  | 'S12'
  | 'S13'
  | 'S14'
  | 'S15'
  | 'V2'
  | 'V7'
  | 'V8';

export interface Scenario {
  readonly id: ScenarioId;
  readonly title: string;
  /** Parcours et règles illustrés. */
  readonly illustrates: string;
  readonly equipmentCodes: readonly string[];
  readonly borrowerIds?: readonly string[];
  readonly userIds?: readonly string[];
  readonly outingIds?: readonly string[];
  readonly loanIds?: readonly string[];
}

export interface DemoDataset {
  /** La date du jour qui a servi à construire le jeu : toutes les dates en dépendent. */
  readonly today: IsoDate;
  readonly settings: ClubSettingsRow;
  readonly categories: readonly CategoryRow[];
  readonly types: readonly EquipmentTypeRow[];
  readonly manufacturers: readonly ManufacturerRow[];
  readonly models: readonly ModelRow[];
  readonly modelComponents: readonly ModelComponentRow[];
  readonly lifespanRules: readonly LifespanRuleRow[];
  readonly inspectionTemplates: readonly InspectionTemplateRow[];
  readonly sites: readonly SiteRow[];
  readonly locations: readonly LocationRow[];
  readonly users: readonly UserRow[];
  readonly borrowers: readonly BorrowerRow[];
  readonly participations: readonly ParticipationRow[];
  /** Section 11 : les licences de l'exercice, et la liste des diplômes du club. */
  readonly licences: readonly LicenceRow[];
  readonly qualificationTypes: readonly QualificationTypeRow[];
  readonly outings: readonly OutingRow[];
  readonly reservations: readonly ReservationRow[];
  readonly loans: readonly LoanRow[];
  readonly inspections: readonly InspectionRow[];
  readonly anomalies: readonly AnomalyRow[];
  readonly disposals: readonly DisposalRow[];
  readonly equipment: readonly EquipmentRow[];
  /** Les étiquettes QR (demande du 06/12, H105). */
  readonly physicalIdentifiers: readonly PhysicalIdentifierRow[];
  readonly events: readonly EventRow[];
  readonly scenarios: Readonly<Record<ScenarioId, Scenario>>;
}
