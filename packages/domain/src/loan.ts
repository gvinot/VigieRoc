/**
 * Un prêt : ses avertissements, calculés avant la validation, qui ne bloquent jamais (RM-04), et
 * sa date de retour (RM-20, modifiée le 05/12).
 */
import { compareDates, type IsoDate } from './dates';
import type { EndOfLife } from './lifespan';
import type { LoanKind } from './statuses';

/** Ce que la règle lit d'une date limite : connue et sa date, ou non. */
type KnownOrNot =
  | { readonly kind: 'known'; readonly date: IsoDate }
  | { readonly kind: Exclude<EndOfLife['kind'], 'known'> };

/**
 * Q34 (validé le 29/11) : au prêt, si la date de retour prévue tombe après la date limite, un
 * avertissement simple s'affiche, sans blocage. Rend la date limite à signaler, ou undefined.
 *
 * H1 : la date limite est le dernier jour d'utilisation ; un retour ce jour-là est en règle.
 */
export function endOfLifeBeforeReturn(dueOn: IsoDate, endOfLife: KnownOrNot): IsoDate | undefined {
  if (endOfLife.kind !== 'known') return undefined;
  return compareDates(dueOn, endOfLife.date) > 0 ? endOfLife.date : undefined;
}

/** Pourquoi la date de retour d'un emprunt est refusée. */
export type DueOnRefusal =
  /** RM-20 modifiée le 05/12 : un emprunt perso exige une date de retour. */
  | 'due_required'
  /** [VALIDÉ le 03/12, H9] Le retour prévu ne précède pas le jour du prêt. */
  | 'due_before_loan';

/**
 * RM-20 et P5, étape 5, modifiées le 05/12 : un emprunt perso exige une date de retour, jamais
 * dans le passé. Une sortie officielle garde la fin de sortie par défaut, modifiable (P4, étape
 * 5) : sa date reste facultative dans la demande. Les emprunts déjà enregistrés sans date restent
 * valides et gardent l'alerte « Emprunt long » (RM-20) ; cette règle ne vaut qu'au prêt.
 */
export function dueOnRefusal(
  kind: LoanKind,
  dueOn: IsoDate | undefined,
  loanedOn: IsoDate,
): DueOnRefusal | undefined {
  if (dueOn === undefined) return kind === 'personal' ? 'due_required' : undefined;
  return compareDates(dueOn, loanedOn) < 0 ? 'due_before_loan' : undefined;
}
