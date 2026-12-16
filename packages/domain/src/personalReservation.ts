/**
 * P11, réserver pour une sortie perso (phase B, section 11, validée le 07/12) : le droit de
 * réserver selon la situation de l'adhérent pour l'exercice, le réservable, et l'expiration d'une
 * demande sans réponse (Q67). Règles : RM-17, RM-18, RM-27, marge avant une sortie (06/12).
 *
 * Le verdict de chaque équipement reste celui d'evaluateVerdict : ces fonctions disent à quelle
 * date le lire et comment compter, elles ne jugent aucun équipement.
 */
import { addDays, compareDates, type IsoDate } from './dates';
import { modelOutingMarginDays } from './loan';
import type { Period } from './outing';

/**
 * Les états d'une réservation perso (phase C, `reservations.status`, statuts ajoutés le 07/12) :
 * demandée, acceptée, refusée, expirée (Q67) ; [HYPOTHÈSE H166] « retirée » une fois l'emprunt
 * rattaché au retrait (P5), comme la réservation d'une sortie remise ; « annulée » par l'adhérent
 * ou le responsable du matériel (Q73, réponse du club du 12/12).
 */
export const PERSONAL_RESERVATION_STATUSES = [
  'requested',
  'approved',
  'refused',
  'expired',
  'fulfilled',
  'cancelled',
] as const;
export type PersonalReservationStatus = (typeof PERSONAL_RESERVATION_STATUSES)[number];

/**
 * Les événements d'une réservation (phase C, « réservation demandée, acceptée, refusée », plus
 * « expirée », Q67, et « annulée », Q73). [HYPOTHÈSE H165] Ils n'ont pas d'équipement : ils
 * s'écrivent au journal de la réservation, pas dans la fiche de vie d'un équipement (Q70).
 */
export const RESERVATION_EVENT_TYPES = [
  'reservation_requested',
  'reservation_approved',
  'reservation_refused',
  'reservation_expired',
  'reservation_cancelled',
] as const;
export type ReservationEventType = (typeof RESERVATION_EVENT_TYPES)[number];

// --- Le droit de réserver (étape 4) ----------------------------------------------------------

/** La situation d'un adhérent pour l'exercice en cours, saisie par le trésorier (section 11). */
export interface MemberSituation {
  /** « Je suis majeur », coché à l'inscription (Q65). */
  readonly adultConfirmed: boolean;
  readonly licencePaid: boolean;
  /** La cotisation emprunt, c'est-à-dire la participation de RM-18. */
  readonly contributionPaid: boolean;
}

/** Pourquoi une réservation perso est refusée avant d'arriver au responsable du matériel. */
export const RESERVATION_REFUSALS = ['not_adult', 'licence_unpaid'] as const;
export type ReservationRefusal = (typeof RESERVATION_REFUSALS)[number];

export type ReservationEligibility =
  | { readonly allowed: false; readonly refusal: ReservationRefusal }
  /** `contributionReminder` : « Si votre réservation est acceptée, pensez à payer votre cotisation. » */
  | { readonly allowed: true; readonly contributionReminder: boolean };

/**
 * Étape 4 de P11 [VALIDÉ le 07/12] : licence non payée, refusée avec la raison ; licence payée et
 * cotisation non payée, la demande part avec un rappel ; les deux payées, la demande part. Q65
 * (répondue le 07/12) : sans majorité confirmée, personne ne réserve.
 * [HYPOTHÈSE H161] La majorité se vérifie d'abord : elle ne dépend pas de l'exercice, et la
 * licence d'un mineur ne lui ouvre pas la réservation.
 */
export function reservationEligibility(situation: MemberSituation): ReservationEligibility {
  if (!situation.adultConfirmed) return { allowed: false, refusal: 'not_adult' };
  if (!situation.licencePaid) return { allowed: false, refusal: 'licence_unpaid' };
  return { allowed: true, contributionReminder: !situation.contributionPaid };
}

/** Pourquoi la cotisation emprunt d'un emprunteur ne peut pas être notée. */
export const CONTRIBUTION_REFUSALS = ['not_adult'] as const;
export type ContributionRefusal = (typeof CONTRIBUTION_REFUSALS)[number];

/**
 * Décision du 08/12 (phase B, révision 135, item 1) [VALIDÉ le 08/12] : la cotisation emprunt
 * d'un adhérent sans majorité confirmée ne peut pas être notée ; sa licence peut l'être.
 * [HYPOTHÈSE H171] La cotisation emprunt est la participation de RM-18 : la règle vaut aussi
 * quand elle se note au prêt perso (P5).
 */
export function contributionRefusal(adultConfirmed: boolean): ContributionRefusal | undefined {
  return adultConfirmed ? undefined : 'not_adult';
}

// --- Les dates d'une demande -------------------------------------------------------------------

/** Ce qui empêche d'envoyer une demande, quant à ses dates. */
export type PersonalRequestRefusal = 'end_before_start' | 'start_in_past';

/**
 * Comme une sortie officielle (phase C, `outingRefusal`), la fin ne précède pas le début ;
 * [HYPOTHÈSE H162] une sortie perso se réserve avant de commencer, au plus tard le jour même.
 */
export function personalRequestRefusal(
  period: Period,
  today: IsoDate,
): PersonalRequestRefusal | undefined {
  if (compareDates(period.endOn, period.startOn) < 0) return 'end_before_start';
  if (compareDates(period.startOn, today) < 0) return 'start_in_past';
  return undefined;
}

// --- L'expiration d'une demande sans réponse (Q67) ---------------------------------------------

/**
 * Le délai d'acceptation, en jours : [PROPOSITION, phase B section 11] 7 par défaut, paramètre du
 * club, comme la marge avant une sortie.
 */
export const DEFAULT_REQUEST_EXPIRY_DAYS = 7;

/**
 * Q67 [VALIDÉ le 07/12] : une demande sans réponse expire au bout de 7 jours, et au plus tard la
 * veille du début de la sortie. Rend le dernier jour où le responsable du matériel peut encore
 * répondre ; la demande expire le lendemain.
 * [HYPOTHÈSE H164] « Au bout de 7 jours » : une demande du 01/12 se traite jusqu'au 08/12 inclus.
 * Une demande faite la veille ou le jour même de la sortie garde au moins son propre jour : elle
 * n'expire pas avant d'avoir pu être vue.
 */
export function requestExpiresOn(
  requestedOn: IsoDate,
  startOn: IsoDate,
  expiryDays: number = DEFAULT_REQUEST_EXPIRY_DAYS,
): IsoDate {
  const afterDelay = addDays(requestedOn, Math.max(0, Math.trunc(expiryDays)));
  const eve = addDays(startOn, -1);
  const last = compareDates(afterDelay, eve) <= 0 ? afterDelay : eve;
  return compareDates(last, requestedOn) < 0 ? requestedOn : last;
}

/** Une demande sans réponse est expirée le lendemain de son dernier jour. */
export function isRequestExpired(expiresOn: IsoDate, today: IsoDate): boolean {
  return compareDates(today, expiresOn) > 0;
}

// --- Le réservable (étape 3) -------------------------------------------------------------------

/**
 * Étape 3 [VALIDÉ le 06/12] : est réservable pour une sortie perso ce qui a la modalité « sortie
 * perso autorisée » (RM-17), sur un site qui prête, et qui est prêtable sur toute la période.
 * Les deux premiers points sont dans le verdict d'evaluateVerdict pour un prêt perso.
 * [HYPOTHÈSE H162] « Sur toute la période » : le verdict se lit au dernier jour de la sortie (ou
 * aujourd'hui, si la période est passée). Ce que l'automatisme ajoute avec le temps (contrôle
 * échu, date limite dépassée) ne fait que restreindre (RM-04) : un équipement prêtable ce jour-là
 * l'est aujourd'hui, et l'est resté entre les deux.
 */
export function reservableVerdictDate(period: Period, today: IsoDate): IsoDate {
  return compareDates(period.endOn, today) > 0 ? period.endOn : today;
}

/**
 * La marge avant une sortie, pour un type sur un site (décision du 06/12) : celle du modèle de
 * chaque unité, sinon celle du club. [HYPOTHÈSE H120, reprise par H162] Quand les modèles d'un
 * type ont des marges différentes, la plus longue vaut pour tout le type. Sans unité, celle du
 * club. Une valeur négative compte pour 0.
 */
export function typeMarginDays(
  modelMargins: readonly (number | undefined)[],
  clubMarginDays: number,
): number {
  const margins = modelMargins.map((m) => modelOutingMarginDays(m, clubMarginDays));
  return Math.max(0, ...(margins.length > 0 ? margins : [clubMarginDays]));
}

/**
 * [HYPOTHÈSE H162] Une sortie perso occupe son matériel de son premier jour à son dernier, plus la
 * marge du type : le temps de rendre, de contrôler et de préparer avant une autre sortie. C'est
 * la période que compte la disponibilité (RM-27), pour la demande comme pour une réservation perso
 * acceptée ; une sortie officielle occupe sa seule période, comme avant.
 */
export function personalOccupiedPeriod(period: Period, marginDays: number): Period {
  return {
    startOn: period.startOn,
    endOn: addDays(period.endOn, Math.max(0, Math.trunc(marginDays))),
  };
}

// --- Réserver sur plusieurs sites (décision du 12/12) ------------------------------------------

/** Une part de la répartition : une quantité d'un type, sur un site. */
export interface AllocationPart {
  readonly typeId: string;
  readonly siteId: string;
  readonly quantity: number;
}

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : à l'acceptation, la répartition d'un type par site est
 * préremplie, le lieu de remise d'abord, le reste sur les autres sites cochés, dans leur ordre.
 * [HYPOTHÈSE H180] Chaque site prend au plus son disponible ; ce que le stock ne couvre pas reste
 * au lieu de remise, où le responsable du matériel en juge (Q71). Les parts vides sont omises.
 */
export function proposedAllocation(
  quantity: number,
  pickupSiteId: string,
  sites: readonly { readonly siteId: string; readonly available: number }[],
): { readonly siteId: string; readonly quantity: number }[] {
  const availableAt = (id: string) => sites.find((s) => s.siteId === id)?.available ?? 0;
  const order = [pickupSiteId, ...sites.map((s) => s.siteId).filter((id) => id !== pickupSiteId)];
  let remaining = Math.max(0, quantity);
  const parts = order.map((siteId) => {
    const taken = Math.min(remaining, Math.max(0, availableAt(siteId)));
    remaining -= taken;
    return { siteId, quantity: taken };
  });
  return parts
    .map((p) => (p.siteId === pickupSiteId ? { ...p, quantity: p.quantity + remaining } : p))
    .filter((p) => p.quantity > 0);
}

export type AllocationRefusal = 'quantity_mismatch' | 'site_not_allowed';

/**
 * [HYPOTHÈSE H180] La répartition modifiée par le responsable du matériel : chaque type y est
 * réparti en entier, ni plus ni moins, et seulement sur les sites cochés ou le lieu de remise.
 * Q81 [VALIDÉ le 16/12] : `lines` sont les quantités acceptées, que la répartition suit ; un type
 * accepté à 0 n'y a aucune part.
 */
export function allocationRefusal(
  lines: readonly { readonly typeId: string; readonly quantity: number }[],
  allocation: readonly AllocationPart[],
  allowedSiteIds: readonly string[],
): AllocationRefusal | undefined {
  if (allocation.some((p) => p.quantity > 0 && !allowedSiteIds.includes(p.siteId))) {
    return 'site_not_allowed';
  }
  const total = (typeId: string) =>
    allocation.filter((p) => p.typeId === typeId).reduce((n, p) => n + Math.max(0, p.quantity), 0);
  const typed = new Set(lines.map((l) => l.typeId));
  if (allocation.some((p) => p.quantity > 0 && !typed.has(p.typeId))) return 'quantity_mismatch';
  return lines.every((l) => total(l.typeId) === l.quantity) ? undefined : 'quantity_mismatch';
}

// --- Accepter une partie d'une demande (Q81) -----------------------------------------------------

/** Une quantité d'un type, demandée ou acceptée. */
export interface TypeQuantity {
  readonly typeId: string;
  readonly quantity: number;
}

export type AcceptedLinesRefusal =
  'type_mismatch' | 'invalid_quantity' | 'above_requested' | 'nothing_accepted';

/**
 * Q81 [VALIDÉ le 16/12] : à l'acceptation, le responsable du matériel peut réduire les quantités,
 * type par type ; jamais au-dessus de la demande, et jamais à 0 pour tous les types : ce serait un
 * refus, qui se fait avec un motif. [HYPOTHÈSE H225] Les quantités acceptées nomment chaque type
 * demandé une fois, et aucun autre ; un type accepté à 0 n'est pas accepté. Une quantité est un
 * entier positif ou nul.
 */
export function acceptedLinesRefusal(
  requested: readonly TypeQuantity[],
  accepted: readonly TypeQuantity[],
): AcceptedLinesRefusal | undefined {
  const requestedIds = requested.map((l) => l.typeId);
  const acceptedIds = accepted.map((l) => l.typeId);
  if (
    new Set(acceptedIds).size !== acceptedIds.length ||
    acceptedIds.length !== requestedIds.length ||
    acceptedIds.some((id) => !requestedIds.includes(id))
  ) {
    return 'type_mismatch';
  }
  if (accepted.some((l) => !Number.isInteger(l.quantity) || l.quantity < 0)) {
    return 'invalid_quantity';
  }
  const asked = (typeId: string) => requested.find((l) => l.typeId === typeId)?.quantity ?? 0;
  if (accepted.some((l) => l.quantity > asked(l.typeId))) return 'above_requested';
  if (accepted.every((l) => l.quantity === 0)) return 'nothing_accepted';
  return undefined;
}

/**
 * Q81 [VALIDÉ le 16/12] : ce qui n'est pas accepté, type par type, dans l'ordre de la demande :
 * la demande moins l'acceptation, les écarts nuls omis. Un type absent de l'acceptation n'est pas
 * accepté du tout. Sert à l'email (« ce qui ne l'est pas ») et à la fiche de la sortie.
 */
export function declinedLines(
  requested: readonly TypeQuantity[],
  accepted: readonly TypeQuantity[],
): TypeQuantity[] {
  return requested
    .map((l) => ({
      typeId: l.typeId,
      quantity:
        l.quantity - Math.max(0, accepted.find((a) => a.typeId === l.typeId)?.quantity ?? 0),
    }))
    .filter((l) => l.quantity > 0);
}

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : le matériel réparti sur un autre site que le lieu de
 * remise est à déplacer avant la remise (« 2 cordes d'Aplemont vers Louis Blanc »), type par type,
 * dans l'ordre de la répartition.
 */
export function movesBeforeHandover(
  allocation: readonly AllocationPart[],
  pickupSiteId: string,
): AllocationPart[] {
  return allocation.filter((p) => p.siteId !== pickupSiteId && p.quantity > 0);
}

// --- Annuler (Q73) ------------------------------------------------------------------------------

/** Qui annule : l'adhérent de la réservation, ou le responsable du matériel. */
export type ReservationCanceller = 'member' | 'manager';
export type CancellationRefusal = 'not_cancellable' | 'reason_required';

/**
 * Q73 (réponse du club du 12/12) [VALIDÉ le 12/12] : l'adhérent annule sa demande ou sa
 * réservation acceptée, jusqu'au retrait ; le responsable du matériel annule une réservation
 * acceptée, avec un motif. [HYPOTHÈSE H182] Une demande en attente, le responsable la refuse
 * (étape 5) ; refusée, expirée, retirée ou déjà annulée, rien ne s'annule. Le motif de
 * l'adhérent est facultatif.
 */
export function cancellationRefusal(
  status: PersonalReservationStatus,
  by: ReservationCanceller,
  reason: string | undefined,
): CancellationRefusal | undefined {
  const open = by === 'member' ? ['requested', 'approved'] : ['approved'];
  if (!open.includes(status)) return 'not_cancellable';
  if (by === 'manager' && (reason ?? '').trim() === '') return 'reason_required';
  return undefined;
}

/** À qui part l'email d'une annulation : l'adhérent, ou le responsable du matériel. */
export type CancellationEmailRecipient = 'member' | 'manager';

/**
 * Qui est prévenu d'une annulation, par email. Q73 [VALIDÉ le 12/12] : le responsable du matériel
 * annule, l'adhérent est prévenu. Q82 [VALIDÉ le 16/12] : l'adhérent annule une réservation déjà
 * acceptée, le responsable du matériel qui l'a acceptée est prévenu ; une demande pas encore
 * acceptée ne prévient personne (H182). [HYPOTHÈSE H227] Celui qui a accepté et annule lui-même sa
 * propre réservation (`reservation.write`, réservée d'office) ne s'écrit pas.
 */
export function cancellationEmailRecipient(
  previousStatus: PersonalReservationStatus,
  by: ReservationCanceller,
  cancelledByApprover: boolean,
): CancellationEmailRecipient | undefined {
  if (by === 'manager') return 'member';
  if (previousStatus !== 'approved' || cancelledByApprover) return undefined;
  return 'manager';
}
