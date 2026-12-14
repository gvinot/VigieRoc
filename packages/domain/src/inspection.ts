/**
 * Échéance de contrôle et statut effectif.
 */
import {
  addMonths,
  compareDates,
  earliestPossibleDate,
  type DatePrecision,
  type IsoDate,
} from './dates';
import type { AnomalyNature } from './returns';
import { PHYSICAL_CONDITIONS, type PhysicalCondition, type SafetyStatus } from './statuses';

/** Périodicité par défaut d'un modèle de contrôle, en mois (RM-30, données initiales). */
export const DEFAULT_INSPECTION_PERIOD_MONTHS = 12;

/**
 * RM-30 : prochaine échéance = date du contrôle conforme + périodicité du modèle de contrôle.
 * L'équipement reste en règle le jour de l'échéance, et passe « à contrôler » le lendemain
 * (H1, VALIDÉ le 02/12).
 */
export function nextInspectionDue(
  compliantInspectionOn: IsoDate,
  periodMonths: number = DEFAULT_INSPECTION_PERIOD_MONTHS,
): IsoDate {
  return addMonths(compliantInspectionOn, periodMonths);
}

export interface SafetyState {
  /** Statut de sécurité enregistré (equipment.safety_status). */
  readonly recordedStatus: SafetyStatus;
  /** Le type exige-t-il un contrôle périodique ? */
  readonly inspectionRequired: boolean;
  /** Prochaine échéance de contrôle (next_inspection_due_on), vide si aucun contrôle conforme. */
  readonly nextInspectionDueOn?: IsoDate;
}

/** Pourquoi le statut effectif est « à contrôler ». */
export type ToInspectCause = 'recorded' | 'inspection_missing' | 'inspection_overdue';

export type InspectionDueStatus =
  | { readonly status: 'authorized' }
  | { readonly status: 'to_inspect'; readonly cause: ToInspectCause; readonly dueOn?: IsoDate }
  | { readonly status: 'immobilized' }
  | { readonly status: 'disposed' };

/**
 * Le statut enregistré lu avec l'échéance de contrôle : le statut enregistré s'il est immobilisé
 * ou rebuté ; sinon « à contrôler » si le type exige un contrôle et que l'échéance est vide ou
 * dépassée ; sinon le statut enregistré. Aucune transition n'est écrite : l'échéance dépassée se
 * lit, elle ne se décide pas (RM-04). C'est une étape du statut de sécurité effectif, que seul
 * `effectiveSafetyStatus` donne (validé le 07/12) : il y ajoute « non autorisé ».
 */
export function inspectionDueStatus(state: SafetyState, today: IsoDate): InspectionDueStatus {
  const { recordedStatus, inspectionRequired, nextInspectionDueOn } = state;
  if (recordedStatus === 'immobilized' || recordedStatus === 'disposed') {
    return { status: recordedStatus };
  }
  // Un équipement neuf ou signalé « à contrôler » : la cause est la décision enregistrée.
  if (recordedStatus === 'to_inspect') {
    return nextInspectionDueOn === undefined
      ? { status: 'to_inspect', cause: 'recorded' }
      : { status: 'to_inspect', cause: 'recorded', dueOn: nextInspectionDueOn };
  }
  if (inspectionRequired) {
    if (nextInspectionDueOn === undefined)
      return { status: 'to_inspect', cause: 'inspection_missing' };
    if (compareDates(today, nextInspectionDueOn) > 0) {
      return { status: 'to_inspect', cause: 'inspection_overdue', dueOn: nextInspectionDueOn };
    }
  }
  return { status: 'authorized' };
}

// --- P7 · Contrôler un équipement ------------------------------------------------------------

/** Réponse à un point de la grille (P7, étape 2) : conforme, à surveiller ou non conforme. */
export const INSPECTION_ITEM_RESULTS = ['compliant', 'watch', 'non_compliant'] as const;
export type InspectionItemResult = (typeof INSPECTION_ITEM_RESULTS)[number];

/** Résultat d'un contrôle (phase C, table inspections). */
export const INSPECTION_RESULTS = ['compliant', 'non_compliant'] as const;
export type InspectionResult = (typeof INSPECTION_RESULTS)[number];

/** Nature d'un contrôle (phase C) : périodique, mise en service, après anomalie, après réparation. */
export const INSPECTION_KINDS = [
  'periodic',
  'commissioning',
  'after_anomaly',
  'after_repair',
] as const;
export type InspectionKind = (typeof INSPECTION_KINDS)[number];

/**
 * Q40 (validée le 29/11) : un point « à surveiller » laisse le contrôle conforme ; seul un point
 * non conforme le rend non conforme. Sans réponse, il n'y a pas de résultat : tous les points
 * sont obligatoires (P7).
 */
export function inspectionResult(answers: readonly InspectionItemResult[]): InspectionResult {
  if (answers.length === 0) throw new Error('P7 : un contrôle répond à chaque point de la liste');
  return answers.includes('non_compliant') ? 'non_compliant' : 'compliant';
}

/** Ce qui sépare les réponses de la liste du type, point par point (repérés par leur ordre). */
export interface ChecklistGaps {
  /** Points de la liste sans réponse. */
  readonly missing: number[];
  /** Réponses à des points qui ne sont pas dans la liste. */
  readonly unknown: number[];
  /** Points répondus plus d'une fois. */
  readonly repeated: number[];
}

/**
 * P7, étape 2 : une réponse par point de la liste du type ; tous les points sont obligatoires.
 * Les réponses sont complètes quand les trois listes sont vides.
 */
export function checklistGaps(
  itemOrders: readonly number[],
  answeredOrders: readonly number[],
): ChecklistGaps {
  const items = new Set(itemOrders);
  const seen = new Set<number>();
  const repeated = new Set<number>();
  for (const order of answeredOrders) {
    if (seen.has(order)) repeated.add(order);
    seen.add(order);
  }
  return {
    missing: itemOrders.filter((o) => !seen.has(o)),
    unknown: [...seen].filter((o) => !items.has(o)),
    repeated: [...repeated],
  };
}

/**
 * Un point du modèle de contrôle (phase C, `inspection_template_items`). Sans type de composant
 * visé, il porte sur l'équipement lui-même.
 */
export interface ChecklistItem {
  readonly order: number;
  readonly label: string;
  readonly componentTypeId?: string | undefined;
}

/** Un composant rattaché à l'équipement contrôlé, dans l'ordre de ses codes. */
export interface ChecklistComponent {
  readonly id: string;
  readonly typeId: string;
}

/** Un point de la liste appliquée à un équipement, repéré par son ordre dans cette liste. */
export interface AppliedPoint {
  readonly order: number;
  readonly label: string;
  /** Le composant sur lequel porte le point ; absent pour l'équipement lui-même. */
  readonly componentId?: string;
}

/**
 * P7, étape 5 : pour une dégaine, la liste couvre ses trois composants. Un point qui vise un type de
 * composant s'applique à chaque composant rattaché de ce type : les points du mousqueton valent
 * deux fois, une par mousqueton. [HYPOTHÈSE H27] Les points de l'équipement viennent d'abord, puis
 * ceux de chaque composant, dans l'ordre des composants ; la liste appliquée est numérotée 1, 2,
 * 3… Un point qu'aucun composant rattaché ne peut recevoir ne s'applique pas.
 */
export function appliedChecklist(
  items: readonly ChecklistItem[],
  components: readonly ChecklistComponent[],
): AppliedPoint[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const own = sorted
    .filter((i) => i.componentTypeId === undefined)
    .map((i) => ({ label: i.label }));
  const perComponent = components.flatMap((c) =>
    sorted
      .filter((i) => i.componentTypeId === c.typeId)
      .map((i) => ({ label: i.label, componentId: c.id })),
  );
  return [...own, ...perComponent].map((p, i) => ({ order: i + 1, ...p }));
}

/** Pourquoi un équipement ne peut pas être contrôlé. */
export type InspectionRefusal =
  /** H6 : son type n'a pas de modèle de contrôle (raquettes, DVA). */
  | 'no_template'
  /** Q22 : le modèle de contrôle de son type n'a encore aucun point ; aucun n'est inventé. */
  | 'no_checklist'
  /** H6 et P7 : un composant est contrôlé avec son ensemble. */
  | 'component'
  /**
   * [HYPOTHÈSE H20] Immobilisé avec une anomalie ouverte : la remise en service passe par la
   * décision après l'anomalie (P8), dont le contrôle est lié à l'anomalie.
   */
  | 'immobilized'
  /** P8 : le contrôle est demandé pour une anomalie qui n'est plus ouverte. */
  | 'anomaly_not_open'
  /**
   * RM-06 et [HYPOTHÈSE H47] : un rebut proposé attend un administrateur ; aucun contrôle ne le
   * contourne.
   */
  | 'disposal_proposed'
  /** RM-06 : le rebut est terminal. */
  | 'disposed';

export interface InspectionRefusalInput {
  readonly hasTemplate: boolean;
  /** Nombre de points du modèle de contrôle du type. */
  readonly checklistSize: number;
  readonly isComponent: boolean;
  readonly recordedStatus: SafetyStatus;
  /** Une anomalie ouverte porte sur l'équipement ou sur l'un de ses composants. */
  readonly openAnomaly: boolean;
  /** Le contrôle est celui d'une remise en service, lié à une anomalie (P8, RM-05). */
  readonly forAnomaly: boolean;
  /** Un rebut proposé attend la validation d'un administrateur (RM-06). */
  readonly disposalProposed: boolean;
}

/** L'équipement peut-il être contrôlé (P7) ? Rend la raison du refus, ou rien. */
export function inspectionRefusal(input: InspectionRefusalInput): InspectionRefusal | undefined {
  if (input.recordedStatus === 'disposed') return 'disposed';
  if (input.isComponent) return 'component';
  if (!input.hasTemplate) return 'no_template';
  if (input.checklistSize === 0) return 'no_checklist';
  if (input.disposalProposed) return 'disposal_proposed';
  if (input.forAnomaly) return input.openAnomaly ? undefined : 'anomaly_not_open';
  // Section 4 : sans anomalie ouverte, un immobilisé se remet en service par un contrôle conforme
  // « après réparation ou remplacement de composant ».
  if (input.recordedStatus === 'immobilized' && input.openAnomaly) return 'immobilized';
  return undefined;
}

/** Du moins au plus restrictif, pour RM-10. */
const RESTRICTION_RANK: Readonly<Record<SafetyStatus, number>> = {
  authorized: 0,
  to_inspect: 1,
  immobilized: 2,
  disposed: 3,
};

/**
 * P7, étape 4, et section 4 : conforme, l'équipement passe « autorisé » ; non conforme, il passe
 * « immobilisé ». Le contrôle part d'Autorisé ou d'À contrôler (inspectionRefusal).
 *
 * RM-10 : le statut d'un ensemble est le plus restrictif de ses composants. Un contrôle conforme
 * de l'ensemble ne lève donc la restriction d'aucun composant (RM-04). [HYPOTHÈSE H21] Un
 * composant rebuté encore rattaché immobilise l'ensemble sans le rebuter : seul un administrateur
 * décide un rebut (RM-06).
 */
export function safetyStatusAfterInspection(
  result: InspectionResult,
  componentStatuses: readonly SafetyStatus[] = [],
): SafetyStatus {
  const own: SafetyStatus = result === 'compliant' ? 'authorized' : 'immobilized';
  return [own, ...componentStatuses]
    .map((s): SafetyStatus => (s === 'disposed' ? 'immobilized' : s))
    .reduce((worst, s) => (RESTRICTION_RANK[s] > RESTRICTION_RANK[worst] ? s : worst));
}

/**
 * Le statut d'un composant après le contrôle de son ensemble (P7, étape 5). [HYPOTHÈSE H27] Un
 * composant dont un point est non conforme passe immobilisé, comme l'ensemble (P7, étape 4) ; un
 * rebuté le reste. Sinon son statut ne change pas : le contrôle de l'ensemble ne lève aucune
 * restriction d'un composant (RM-04, H21).
 */
export function componentStatusAfterInspection(
  recorded: SafetyStatus,
  answers: readonly InspectionItemResult[],
): SafetyStatus {
  if (!answers.includes('non_compliant')) return recorded;
  return RESTRICTION_RANK[recorded] > RESTRICTION_RANK.immobilized ? recorded : 'immobilized';
}

/**
 * Nature du contrôle (phase C : périodique, mise en service, après anomalie, après réparation).
 * [HYPOTHÈSE H22] Un équipement qui n'a jamais eu de contrôle conforme, donc pas d'échéance, passe
 * son contrôle de mise en service (RM-26, maquette OPS-11) ; sinon le contrôle est périodique.
 * [HYPOTHÈSE H43] Le contrôle d'une remise en service, lié à l'anomalie, est « après anomalie » ;
 * celui d'un immobilisé sans anomalie ouverte, après un remplacement, « après réparation ».
 */
export function inspectionKind(input: {
  readonly nextInspectionDueOn: IsoDate | undefined;
  readonly recordedStatus: SafetyStatus;
  readonly forAnomaly: boolean;
}): InspectionKind {
  if (input.forAnomaly) return 'after_anomaly';
  if (input.recordedStatus === 'immobilized') return 'after_repair';
  return input.nextInspectionDueOn === undefined ? 'commissioning' : 'periodic';
}

// --- Décisions du 05/12 : date du contrôle, état physique d'un contrôle non conforme -----------

/** Pourquoi la date d'un contrôle est refusée. */
export type InspectionDateRefusal =
  /** Décision du 05/12 : jamais dans le futur. */
  | 'in_future'
  /** Q60, répondue le 05/12 : jamais avant la date de fabrication connue, quelle que soit la nature. */
  | 'before_manufacture'
  /** Décision du 05/12 : pas avant la mise en service de l'équipement. */
  | 'before_first_use'
  /** Décision du 05/12 : pas avant le dernier contrôle enregistré. */
  | 'before_last_inspection';

export interface InspectionDateInput {
  /** La date du contrôle : aujourd'hui par défaut, modifiable vers le passé. */
  readonly inspectedOn: IsoDate;
  readonly today: IsoDate;
  readonly kind: InspectionKind;
  /** La date de fabrication, vide si elle est inconnue (RM-08). */
  readonly manufacturedOn?: IsoDate | undefined;
  /** Au jour, au mois ou à l'année près (RM-32). */
  readonly manufacturedOnPrecision?: DatePrecision | undefined;
  /** La mise en service, vide si l'équipement n'a jamais servi ou si elle est inconnue. */
  readonly firstUsedOn?: IsoDate | undefined;
  /** Au mois près depuis le 05/12 (RM-32). */
  readonly firstUsedOnPrecision?: DatePrecision | undefined;
  /** La date du dernier contrôle enregistré de l'équipement, conforme ou non. */
  readonly lastInspectedOn?: IsoDate | undefined;
}

/**
 * Décision du 05/12 : la date du contrôle est aujourd'hui par défaut, modifiable vers le passé,
 * jamais dans le futur. Le moment réel de la saisie reste dans l'événement (recorded_at), et la
 * prochaine échéance se calcule depuis la date du contrôle (RM-30).
 *
 * [HYPOTHÈSE H84] Une date au mois près compte depuis le premier jour du mois (RM-32, comme H31) :
 * un contrôle du mois de la mise en service est accepté. Le contrôle de mise en service n'est pas
 * comparé à la mise en service : il la précède d'ordinaire, puisqu'il autorise l'équipement avant
 * son premier prêt (RM-26, H22). Un contrôle le même jour que le dernier est accepté.
 *
 * Q60, répondue le 05/12 : le contrôle de mise en service s'antidate avec les mêmes règles que les
 * autres, jamais dans le futur, jamais avant la date de fabrication connue. [HYPOTHÈSE H91] La
 * fabrication vaut pour toutes les natures ; une date imprécise compte depuis son premier jour
 * (RM-32, comme H84) ; une fabrication inconnue ne refuse rien.
 */
export function inspectionDateRefusal(
  input: InspectionDateInput,
): InspectionDateRefusal | undefined {
  const { inspectedOn, today, kind, manufacturedOn, firstUsedOn, lastInspectedOn } = input;
  if (compareDates(inspectedOn, today) > 0) return 'in_future';
  if (
    manufacturedOn !== undefined &&
    compareDates(
      inspectedOn,
      earliestPossibleDate(manufacturedOn, input.manufacturedOnPrecision ?? 'day'),
    ) < 0
  ) {
    return 'before_manufacture';
  }
  if (
    kind !== 'commissioning' &&
    firstUsedOn !== undefined &&
    compareDates(
      inspectedOn,
      earliestPossibleDate(firstUsedOn, input.firstUsedOnPrecision ?? 'day'),
    ) < 0
  ) {
    return 'before_first_use';
  }
  if (lastInspectedOn !== undefined && compareDates(inspectedOn, lastInspectedOn) < 0) {
    return 'before_last_inspection';
  }
  return undefined;
}

/**
 * L'état physique qu'un contrôle peut noter. Conforme : Neuf, Bon ou Usé, quelle que soit la
 * nature ; Endommagé et Hors d'usage imposent un contrôle non conforme (demande du club, audit du
 * 12/12, [VALIDÉ le 12/12]).
 *
 * Non conforme, la règle suit la nature de l'anomalie que le contrôle ouvre ([VALIDÉ le 07/12],
 * phase B révision 123, réponse à Q69, remplace la réponse du club du 05/12 « jamais Bon ») :
 * - un dégât constaté note Usé, Endommagé ou Hors d'usage, jamais Bon ;
 * - sinon (événement subi, autre, ou un contrôle lié à une anomalie, qui n'en ouvre pas),
 *   « Bon » reste possible ([HYPOTHÈSE H154]).
 * [PROPOSITION de Guillaume, VALIDÉ le 05/12] « Neuf » n'est proposé qu'au contrôle de mise en
 * service, pour un produit neuf défectueux à la sortie d'usine, quelle que soit la nature : Q69 ne
 * retire pas cette règle (correction du 07/12, H154). Hors mise en service, un dégât constaté note
 * donc les mêmes états qu'un signalement (`anomalyPhysicalConditions`).
 */
/** [VALIDÉ le 12/12] Les états d'un équipement contrôlé conforme. */
const COMPLIANT_CONDITIONS: ReadonlySet<PhysicalCondition> = new Set(['new', 'good', 'worn']);

export function allowedPhysicalConditions(
  result: InspectionResult,
  kind: InspectionKind,
  nature?: AnomalyNature,
): PhysicalCondition[] {
  if (result === 'compliant') return PHYSICAL_CONDITIONS.filter((c) => COMPLIANT_CONDITIONS.has(c));
  return PHYSICAL_CONDITIONS.filter(
    (c) => (c !== 'new' || kind === 'commissioning') && (c !== 'good' || nature !== 'damage'),
  );
}
