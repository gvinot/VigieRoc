/**
 * RM-18 : un emprunt perso exige une participation enregistrée pour l'exercice ; montant et
 * exercice paramétrables.
 *
 * Exercice (glossaire) : du 1er octobre au 30 septembre. Le mois de début est un paramètre du
 * club (club_settings). Un exercice se désigne par son année de début : 2026 pour 2026-2027.
 */
import type { IsoDate } from './dates';
import type { LoanKind } from './statuses';

/** L'exercice qui contient cette date, désigné par son année de début. */
export function fiscalYearOf(date: IsoDate, startMonth: number): number {
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) {
    throw new RangeError(`Mois de début d'exercice invalide : ${String(startMonth)}`);
  }
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= startMonth ? year : year - 1;
}

/**
 * L'exercice pour lequel ce prêt exige une participation, ou undefined s'il n'en exige pas.
 * Seul l'emprunt perso en exige une (RM-18) : celle de l'exercice en cours le jour du prêt.
 */
export function requiredFiscalYear(
  kind: LoanKind,
  today: IsoDate,
  startMonth: number,
): number | undefined {
  return kind === 'personal' ? fiscalYearOf(today, startMonth) : undefined;
}
