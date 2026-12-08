/**
 * Un prêt : ses avertissements, calculés avant la validation, qui ne bloquent jamais (RM-04), et
 * sa date de retour (RM-20, modifiée le 05/12).
 */
import { addDays, compareDates, type IsoDate } from './dates';
import type { EndOfLife } from './lifespan';
import { periodsOverlap, type Period, type ReservationClaim } from './outing';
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

/** Pourquoi un emprunteur ne peut pas emprunter pour une sortie perso. */
export const PERSONAL_LOAN_REFUSALS = ['not_adult'] as const;
export type PersonalLoanRefusal = (typeof PERSONAL_LOAN_REFUSALS)[number];

/**
 * Décision du 08/12 (Q76) [VALIDÉ le 08/12] : un mineur, c'est-à-dire un emprunteur dont la
 * majorité n'est pas confirmée, n'emprunte pas pour une sortie perso (P5). Sources : phase B,
 * glossaire (« Emprunteur : adhérent ou encadrant majeur »), et Q65 : un mineur part en sortie
 * officielle, ou un adulte emprunte pour sa propre sortie perso. La sortie officielle n'est donc
 * pas concernée.
 */
export function personalLoanRefusal(adultConfirmed: boolean): PersonalLoanRefusal | undefined {
  return adultConfirmed ? undefined : 'not_adult';
}

/**
 * Paramètre du club « Marge avant une sortie » (PAR-09 simplifié), en jours entre le retour
 * prévu d'un prêt perso et le début d'une sortie. [HYPOTHÈSE H113] 0 par défaut (Q62).
 */
export const DEFAULT_OUTING_MARGIN_DAYS = 0;

/**
 * Décision du club du 06/12 : la marge se règle aussi par modèle, vide par défaut. Vide, c'est
 * celle du club qui s'applique ; renseignée, celle du modèle la remplace pour ses unités.
 */
export function modelOutingMarginDays(
  modelMarginDays: number | undefined,
  clubMarginDays: number,
): number {
  return modelMarginDays ?? clubMarginDays;
}

/** Ce que lit l'avertissement d'un prêt perso sur les réservations. */
export interface LoanReservationCheck {
  /** Le jour du prêt : aujourd'hui. */
  readonly loanedOn: IsoDate;
  readonly dueOn: IsoDate;
  /** La marge avant une sortie du club, en jours ; une valeur négative compte pour 0. */
  readonly marginDays: number;
  /**
   * Les unités du prêt : leur site, leur type et, si leur modèle en a une, leur marge, qui
   * remplace celle du club (décision du 06/12, `modelOutingMarginDays`).
   */
  readonly units: readonly {
    readonly siteId: string;
    readonly typeId: string;
    readonly marginDays?: number | undefined;
  }[];
  /**
   * Les unités prêtables aujourd'hui pour une sortie officielle, par site et par type, celles du
   * prêt comprises : le même compte que la disponibilité d'une sortie (RM-16, RM-27).
   */
  readonly loanable: readonly {
    readonly siteId: string;
    readonly typeId: string;
    readonly count: number;
  }[];
  /** Les réservations actives (RM-27). */
  readonly claims: readonly ReservationClaim[];
}

/** Un type, sur un site, dont les réservations ne seraient plus couvertes après le prêt. */
export interface ReservationAtRisk {
  readonly siteId: string;
  readonly typeId: string;
  /** Les réservations qui chevauchent la période du prêt, la plus proche d'abord. */
  readonly claims: readonly ReservationClaim[];
  /** Leur quantité, additionnée (RM-27, comme `reservedQuantity`). */
  readonly reserved: number;
  /** Les unités prêtables qui resteraient après ce prêt. */
  readonly loanableAfter: number;
}

/** La période d'un prêt perso, marge comprise : du jour du prêt au retour prévu, plus la marge. */
export function loanPeriodWithMargin(
  loanedOn: IsoDate,
  dueOn: IsoDate,
  marginDays: number,
): Period {
  return { startOn: loanedOn, endOn: addDays(dueOn, Math.max(0, Math.trunc(marginDays))) };
}

/**
 * [PROPOSITION de Guillaume du 06/12, H112, à faire confirmer par le club : Q61, Q62] Au prêt
 * perso (P5), un type sur un site est à signaler quand la période du prêt, marge comprise,
 * chevauche des réservations de ce type sur ce site, et que le prêt ferait passer les unités
 * prêtables sous la quantité réservée. C'est un avertissement : il ne bloque jamais le prêt,
 * comme celui de Q34 (RM-04 : l'automatisme ne fait que signaler).
 * [HYPOTHÈSE H112] Les réservations qui chevauchent la période s'additionnent, comme dans la
 * disponibilité d'une sortie (RM-27) ; un stock déjà insuffisant avant le prêt est aussi signalé.
 * Depuis le 06/12, la marge est celle du modèle de chaque unité, sinon celle du club ; [HYPOTHÈSE
 * H120] quand un même type, sur un même site, mêle des modèles de marges différentes, la plus
 * longue vaut pour tout le type : l'avertissement prévient plutôt trop que pas assez.
 */
export function reservationsAtRisk(check: LoanReservationCheck): ReservationAtRisk[] {
  const taken = new Map<
    string,
    { siteId: string; typeId: string; count: number; marginDays: number }
  >();
  for (const u of check.units) {
    const key = `${u.siteId}|${u.typeId}`;
    const t = taken.get(key);
    const margin = Math.max(0, modelOutingMarginDays(u.marginDays, check.marginDays));
    taken.set(key, {
      siteId: u.siteId,
      typeId: u.typeId,
      count: (t?.count ?? 0) + 1,
      marginDays: Math.max(t?.marginDays ?? 0, margin),
    });
  }
  const risks: ReservationAtRisk[] = [];
  for (const t of taken.values()) {
    const period = loanPeriodWithMargin(check.loanedOn, check.dueOn, t.marginDays);
    const claims = check.claims
      .filter(
        (c) => c.siteId === t.siteId && c.typeId === t.typeId && periodsOverlap(c.period, period),
      )
      .toSorted((a, b) => compareDates(a.period.startOn, b.period.startOn));
    if (claims.length === 0) continue;
    const reserved = claims.reduce((sum, c) => sum + c.quantity, 0);
    const loanable =
      check.loanable.find((l) => l.siteId === t.siteId && l.typeId === t.typeId)?.count ?? 0;
    const loanableAfter = Math.max(0, loanable - t.count);
    if (loanableAfter < reserved) {
      risks.push({ siteId: t.siteId, typeId: t.typeId, claims, reserved, loanableAfter });
    }
  }
  return risks;
}
