/**
 * Échéance de contrôle et statut effectif.
 */
import { addMonths, compareDates, type IsoDate } from './dates';
import type { SafetyStatus } from './statuses';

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

export type EffectiveStatus =
  | { readonly status: 'authorized' }
  | { readonly status: 'to_inspect'; readonly cause: ToInspectCause; readonly dueOn?: IsoDate }
  | { readonly status: 'immobilized' }
  | { readonly status: 'disposed' };

/**
 * Statut effectif (phase C, vue equipment_effective_status) : le statut enregistré s'il est
 * immobilisé ou rebuté ; sinon « à contrôler » si le type exige un contrôle et que l'échéance est
 * vide ou dépassée ; sinon le statut enregistré. Aucune transition n'est écrite : l'échéance
 * dépassée se lit, elle ne se décide pas (RM-04).
 */
export function effectiveStatus(state: SafetyState, today: IsoDate): EffectiveStatus {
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
