/**
 * Sorties officielles : préparer (P3) et remettre le matériel (P4). Règles : RM-16, RM-19, RM-27 ;
 * Q41 pour une remise incomplète. Le verdict de chaque équipement reste celui d'evaluateVerdict
 * pour une sortie officielle : ces fonctions comptent, elles ne jugent aucun équipement.
 */
import type { Permission } from './access';
import { compareDates, type IsoDate } from './dates';
import type { PersonalReservationStatus } from './personalReservation';

/** Une période en jours, bornes comprises. */
export interface Period {
  readonly startOn: IsoDate;
  readonly endOn: IsoDate;
}

/** Ce qui empêche d'enregistrer une sortie (phase C, table outings). */
export type OutingRefusal = 'end_before_start' | 'already_ended' | 'approval_in_future';

/**
 * Phase C : la fin ne précède pas le début (une sortie d'un jour finit le jour où elle commence) ;
 * une sortie validée porte la date de sa validation.
 * [HYPOTHÈSE H49] La validation par le président se note une fois donnée : sa date ne dépasse pas
 * le jour de la saisie.
 * [HYPOTHÈSE H123] Une sortie nouvelle n'est pas déjà finie : sa fin n'est pas avant le jour de
 * la saisie. La file ne montre que les sorties à venir ; une sortie finie s'y perdrait (défaut
 * signalé le 06/12). Une sortie qui existe se valide encore après sa fin.
 */
export function outingRefusal(
  input: {
    readonly period: Period;
    readonly approvedOn?: IsoDate | undefined;
    readonly isNew?: boolean | undefined;
  },
  today: IsoDate,
): OutingRefusal | undefined {
  if (compareDates(input.period.endOn, input.period.startOn) < 0) return 'end_before_start';
  if (input.isNew === true && compareDates(input.period.endOn, today) < 0) return 'already_ended';
  if (input.approvedOn !== undefined && compareDates(input.approvedOn, today) > 0) {
    return 'approval_in_future';
  }
  return undefined;
}

/** [HYPOTHÈSE H49] Deux périodes se chevauchent si elles ont au moins un jour en commun. */
export function periodsOverlap(a: Period, b: Period): boolean {
  return compareDates(a.startOn, b.endOn) <= 0 && compareDates(b.startOn, a.endOn) <= 0;
}

/** Une réservation active : une quantité d'un type, sur un site, pour une période (RM-27). */
export interface ReservationClaim {
  readonly outingId?: string | undefined;
  /** La réservation : une réservation perso n'a pas de sortie (section 11). */
  readonly reservationId?: string | undefined;
  readonly siteId: string;
  readonly typeId: string;
  readonly quantity: number;
  readonly period: Period;
}

/** Ce qu'on cherche : un type, sur un site, pour une période, et la sortie qui le demande. */
export interface AvailabilityRequest {
  readonly siteId: string;
  readonly typeId: string;
  readonly period: Period;
  /** Les réservations de cette sortie ne se déduisent pas d'elles-mêmes. */
  readonly outingId?: string | undefined;
}

/**
 * Les états d'une réservation (phase C, `reservations.status`) : celle d'une sortie officielle est
 * active, servie (« fulfilled », une fois la remise validée) ou annulée ; une réservation perso a
 * les états de la section 11.
 */
export type ReservationStatus = 'active' | 'cancelled' | PersonalReservationStatus;

/**
 * RM-27 : une réservation compte-t-elle dans la disponibilité ? Une réservation active, et une
 * réservation perso acceptée (section 11). Audit du club du 12/12 [VALIDÉ le 12/12] : une fois la
 * remise validée, la réservation ne compte plus, ce sont les emprunts qui comptent (les unités
 * remises ne sont plus prêtables) ; les unités manquantes reviennent donc au stock, et le manque
 * reste noté sur la sortie (Q41). De même pour une réservation perso retirée au prêt (H166).
 * Q72 (réponse du club du 12/12) [VALIDÉ le 12/12] : une demande perso en attente compte aussi,
 * premier arrivé, premier servi ; mais elle n'est pas ferme (`isFirmReservation`). Une réservation
 * annulée (Q73) ne compte plus : le stock est libéré.
 */
export function reservationCounts(status: ReservationStatus): boolean {
  return status === 'active' || status === 'approved' || status === 'requested';
}

/**
 * Q72 [VALIDÉ le 12/12] : une réservation ferme n'est jamais reprise, celle d'une sortie
 * officielle et une réservation perso acceptée. Une demande perso en attente occupe le stock, mais
 * une sortie officielle reste prioritaire et peut le lui prendre : la disponibilité d'une sortie
 * officielle ne compte que les réservations fermes.
 */
export function isFirmReservation(status: ReservationStatus): boolean {
  return status === 'active' || status === 'approved';
}

/** RM-27 : la quantité réservée par les autres sorties sur une période qui chevauche. */
export function reservedQuantity(
  claims: readonly ReservationClaim[],
  request: AvailabilityRequest,
): number {
  return claims
    .filter(
      (c) =>
        c.siteId === request.siteId &&
        c.typeId === request.typeId &&
        (request.outingId === undefined || c.outingId !== request.outingId) &&
        periodsOverlap(c.period, request.period),
    )
    .reduce((sum, c) => sum + c.quantity, 0);
}

/**
 * RM-16, RM-27 : la disponibilité d'un type sur un site, pour une période. On part des unités
 * prêtables pour une sortie officielle (le verdict de chacune, compté par l'appelant) et on déduit
 * les réservations des autres sorties qui chevauchent la période, jamais en dessous de zéro.
 * [HYPOTHÈSE H50] Une réservation se déduit pour toute la quantité réservée, manques compris.
 */
export function availableQuantity(
  loanable: number,
  claims: readonly ReservationClaim[],
  request: AvailabilityRequest,
): number {
  return Math.max(0, loanable - reservedQuantity(claims, request));
}

// --- Q72 : les demandes perso en attente occupent le stock ---------------------------------------

/**
 * Un site coché d'une demande en attente, pour un type : ses unités prêtables sur la période (le
 * verdict de chacune, compté par l'appelant) et la période que la demande y occupe, marge comprise.
 */
export interface PendingSite {
  readonly siteId: string;
  readonly loanable: number;
  readonly period: Period;
}

/** Une ligne d'une demande en attente : un type, sa quantité, ses sites cochés dans l'ordre. */
export interface PendingLine {
  readonly typeId: string;
  readonly quantity: number;
  readonly sites: readonly PendingSite[];
}

export interface PendingRequest {
  readonly reservationId: string;
  readonly lines: readonly PendingLine[];
}

/** Ce qu'une demande en attente obtient, type par type. */
export interface PendingLineCoverage {
  readonly typeId: string;
  readonly quantity: number;
  /** Par site coché, dans l'ordre : le disponible pour cette demande, et ce qu'elle y occupe. */
  readonly sites: readonly {
    readonly siteId: string;
    readonly available: number;
    readonly occupied: number;
  }[];
  /** Ce que le stock ne couvre pas : la demande affiche « Stock insuffisant » au responsable. */
  readonly missing: number;
}

export interface PendingCoverage {
  readonly reservationId: string;
  readonly lines: readonly PendingLineCoverage[];
  /** Ce que la demande occupe, à ajouter aux réservations des demandes suivantes. */
  readonly claims: readonly ReservationClaim[];
}

/**
 * Q72 (réponse du club du 12/12) [VALIDÉ le 12/12] : une demande perso en attente occupe le stock,
 * premier arrivé, premier servi. Les réservations fermes (`isFirmReservation`) se déduisent
 * d'abord, quelle que soit leur date : une sortie officielle reste prioritaire et peut prendre du
 * stock à une demande pas encore acceptée. Puis chaque demande, dans l'ordre d'arrivée, occupe ce
 * qui reste, site coché après site coché, sans jamais plus que le disponible ; ce que le stock ne
 * couvre plus est son manque (« Stock insuffisant »), qui ne la refuse pas (Q71).
 * [HYPOTHÈSE H179] Une demande n'occupe que ce qui est disponible pour elle : son manque n'ôte
 * rien aux demandes suivantes.
 */
export function pendingCoverage(
  firm: readonly ReservationClaim[],
  requests: readonly PendingRequest[],
): PendingCoverage[] {
  const claims: ReservationClaim[] = [...firm];
  return requests.map((request) => {
    const own: ReservationClaim[] = [];
    const lines = request.lines.map((line) => {
      let remaining = Math.max(0, line.quantity);
      const sites = line.sites.map((site) => {
        const available = availableQuantity(site.loanable, claims, {
          siteId: site.siteId,
          typeId: line.typeId,
          period: site.period,
        });
        const occupied = Math.min(remaining, available);
        remaining -= occupied;
        if (occupied > 0) {
          own.push({
            reservationId: request.reservationId,
            siteId: site.siteId,
            typeId: line.typeId,
            quantity: occupied,
            period: site.period,
          });
        }
        return { siteId: site.siteId, available, occupied };
      });
      return { typeId: line.typeId, quantity: line.quantity, sites, missing: remaining };
    });
    claims.push(...own);
    return { reservationId: request.reservationId, lines, claims: own };
  });
}

/** P3, étape 3 : ce qui manque pour une quantité demandée. */
export function missingQuantity(requested: number, available: number): number {
  return Math.max(0, requested - available);
}

/** P4 : où en est la remise d'un type, réservé contre remis. */
export interface HandoverLine {
  readonly typeId: string;
  readonly reserved: number;
  readonly handedOver: number;
  /** Q41 : ce qui manque à la remise, noté sur la sortie. */
  readonly missing: number;
}

/**
 * P4, étape 1 : la réservation comme une liste à compléter, type par type, dans l'ordre de la
 * réservation. Un type remis sans être réservé s'ajoute à la fin, sans manque.
 */
export function handoverProgress(
  reserved: readonly { readonly typeId: string; readonly quantity: number }[],
  handedOverTypeIds: readonly string[],
): HandoverLine[] {
  const order: string[] = [];
  const quantities = new Map<string, number>();
  for (const line of reserved) {
    if (!quantities.has(line.typeId)) order.push(line.typeId);
    quantities.set(line.typeId, (quantities.get(line.typeId) ?? 0) + line.quantity);
  }
  const counts = new Map<string, number>();
  for (const typeId of handedOverTypeIds) {
    if (!quantities.has(typeId) && !counts.has(typeId)) order.push(typeId);
    counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
  }
  return order.map((typeId) => {
    const r = quantities.get(typeId) ?? 0;
    const h = counts.get(typeId) ?? 0;
    return { typeId, reserved: r, handedOver: h, missing: missingQuantity(r, h) };
  });
}

// --- Le filtre « À accepter » de l'onglet Sorties -------------------------------------------------

/** Une sortie de l'onglet Sorties, lue pour le filtre « À accepter ». */
export type OutingToDecide =
  | { readonly kind: 'official'; readonly approved: boolean }
  | { readonly kind: 'personal'; readonly status: PersonalReservationStatus };

/**
 * Audit du club du 12/12 [VALIDÉ le 12/12] : dans le filtre « À accepter », chacun voit ce qu'il
 * peut décider. Une sortie officielle pas encore validée, pour qui a `outing.approve` (le
 * président, RM-19) ; une demande perso, pour qui a `reservation.approve` (section 11).
 */
export function isToApprove(entry: OutingToDecide, permissions: readonly Permission[]): boolean {
  return entry.kind === 'official'
    ? !entry.approved && permissions.includes('outing.approve')
    : entry.status === 'requested' && permissions.includes('reservation.approve');
}

/** Le filtre « À accepter » existe pour qui peut décider l'une ou l'autre (audit du 12/12). */
export function hasToApproveFilter(permissions: readonly Permission[]): boolean {
  return permissions.includes('outing.approve') || permissions.includes('reservation.approve');
}
