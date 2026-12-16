/**
 * Les mots du retour (P6) : ce que l'API a rattaché, mis en phrases. L'écran ne rattache rien
 * lui-même.
 */
import type { ReturnLoan, ReturnRefusal } from '@app/contracts';
import { formatDate } from '../format';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * Q94 ([PROPOSITION de Guillaume, 15/12]) : le retour ouvert depuis la fiche d'une sortie « En
 * cours » ou « À récupérer », sur ses équipements pas encore rendus, tels que l'API les donne
 * (`toReturn`). Ils se scannent quand même (RM-21, [HYPOTHÈSE H219]).
 */
export interface RetourSortie {
  readonly sortie: { readonly title: string; readonly codes: readonly string[] };
}

export function readSortie(state: unknown): RetourSortie['sortie'] | undefined {
  if (typeof state !== 'object' || state === null || !('sortie' in state)) return undefined;
  const sortie = (state as RetourSortie).sortie;
  return Array.isArray(sortie.codes) && typeof sortie.title === 'string' ? sortie : undefined;
}

/** « 3 sur 14 scannés » : les équipements de la sortie déjà scannés. */
export function outingCounter(scanned: readonly string[], expected: readonly string[]): string {
  const n = scanned.filter((c) => expected.includes(c)).length;
  return `${String(n)} sur ${String(expected.length)} scanné${n > 1 ? 's' : ''}`;
}

/** « 1 équipement scanné », « 13 équipements scannés ». */
export function countWith(n: number, noun: string, adjective = ''): string {
  const s = n > 1 ? 's' : '';
  return `${String(n)} ${noun}${s}${adjective ? ` ${adjective}${s}` : ''}`;
}

/**
 * L'en-tête d'un emprunt dans le récapitulatif (maquette OPS-04) : « Emprunt de Léa Bernard ·
 * sortie perso du 29/11/2026 », « Sortie officielle du 28/11/2026 · responsable Paul Lemoine ».
 * Sans borrower.read, pas de nom.
 */
export function loanTitle(loan: ReturnLoan): string {
  if (loan.kind === 'official_outing') {
    const day = formatDate(loan.outing?.startOn ?? loan.loanedOn);
    return loan.borrowerName
      ? `Sortie officielle du ${day} · responsable ${loan.borrowerName}`
      : `Sortie officielle du ${day}`;
  }
  const day = formatDate(loan.loanedOn);
  return loan.borrowerName
    ? `Emprunt de ${loan.borrowerName} · sortie perso du ${day}`
    : `Emprunt perso du ${day}`;
}

/** Le rappel de l'emprunt sous un scan accepté (maquette OPS-01) : « sortie du 28/11/2026 ». */
export function loanShort(loan: ReturnLoan): string {
  if (loan.kind === 'official_outing') {
    return `sortie du ${formatDate(loan.outing?.startOn ?? loan.loanedOn)}`;
  }
  return loan.borrowerName
    ? `emprunt de ${loan.borrowerName}`
    : `emprunt perso du ${formatDate(loan.loanedOn)}`;
}

/** Ce qui reste emprunté, dans « Retour enregistré » : « sortie officielle du 28/11/2026 ». */
export function loanReminder(loan: ReturnLoan): string {
  if (loan.kind === 'official_outing') {
    return `sortie officielle du ${formatDate(loan.outing?.startOn ?? loan.loanedOn)}`;
  }
  return loan.borrowerName
    ? `emprunt de ${loan.borrowerName} du ${formatDate(loan.loanedOn)}`
    : `emprunt perso du ${formatDate(loan.loanedOn)}`;
}

/** La raison d'un code refusé au retour (H16). */
export function refusalText(refusal: ReturnRefusal): string {
  if (refusal.reason === 'attached_to_set' && refusal.setCode) {
    return `Il fait partie de ${refusal.setCode} et le suit${COLON} scannez ${refusal.setCode}.`;
  }
  return `Il n'est pas en cours d'emprunt${COLON} rien à rendre.`;
}
