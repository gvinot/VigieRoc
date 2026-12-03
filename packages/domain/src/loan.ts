/**
 * Avertissements d'un prêt, calculés avant la validation. Ils ne bloquent jamais (RM-04).
 */
import { compareDates, type IsoDate } from './dates';
import type { EndOfLife } from './lifespan';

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
