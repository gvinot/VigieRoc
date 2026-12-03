/**
 * RM-18, modifiée le 03/12 : un emprunt perso sans participation enregistrée pour l'exercice
 * reste possible, avec une alerte au prêt et au retour ; montant et exercice paramétrables.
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
 * L'exercice dont la participation est vérifiée pour ce prêt, ou undefined si le prêt n'en
 * demande pas. Seul l'emprunt perso en demande une (RM-18) : celle de l'exercice en cours le jour
 * du prêt. Son absence donne une alerte, jamais un blocage.
 */
export function participationFiscalYear(
  kind: LoanKind,
  today: IsoDate,
  startMonth: number,
): number | undefined {
  return kind === 'personal' ? fiscalYearOf(today, startMonth) : undefined;
}
