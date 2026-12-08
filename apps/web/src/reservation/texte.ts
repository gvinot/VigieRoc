/**
 * Les textes de P11, réserver pour une sortie perso (phase B, section 11, validée le 07/12).
 * L'écran ne décide rien : l'état, le lieu d'emprunt, le motif et l'expiration viennent de l'API.
 */
import type { PersonalReservation } from '@app/contracts';
import type { PersonalReservationStatus } from '@app/domain';
import { formatDate } from '../format';
import { inSentence } from '../sortie/texte';

export const RESERVER_HREF = '/reserver';
export const COMPTE_HREF = '/compte';
export const reservationHref = (id: string) => `/reservations/${id}`;

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/** Étape 4 [VALIDÉ le 07/12] : les deux messages de la demande qui part. */
export const AWAITING_APPROVAL = 'En attente d’acceptation';
export const CONTRIBUTION_REMINDER =
  'Si votre réservation est acceptée, pensez à payer votre cotisation.';

/** L'état d'une réservation, dans Mon compte et après une décision. */
export const STATUS_LABELS: Readonly<Record<PersonalReservationStatus, string>> = {
  requested: AWAITING_APPROVAL,
  approved: 'Acceptée',
  refused: 'Refusée',
  expired: 'Expirée',
  // [HYPOTHÈSE H166] Le matériel est parti : l'emprunt est rattaché à la réservation.
  fulfilled: 'Retirée',
};

/** « 2 casques, 1 corde à simple ». */
export function linesText(lines: PersonalReservation['lines']): string {
  return lines.map((l) => inSentence(l.typeName, l.quantity)).join(', ');
}

/**
 * Décision du 08/12 : le matériel d'une sortie perso, dans l'onglet Sorties ; une réservation
 * acceptée le montre comme une sortie officielle, « Matériel réservé ».
 */
export function personalLinesText(r: Pick<PersonalReservation, 'status' | 'lines'>): string {
  const lines = linesText(r.lines);
  return r.status === 'approved' || r.status === 'fulfilled'
    ? `Matériel réservé${COLON} ${lines}`
    : lines;
}

/**
 * Sous l'état, ce qui le précise : le dernier jour pour répondre (Q67), le lieu d'emprunt (Q68),
 * le motif du refus (Q68).
 */
export function statusDetail(
  r: Pick<PersonalReservation, 'status' | 'expiresOn' | 'pickupSite' | 'refusalReason'>,
): string | undefined {
  switch (r.status) {
    case 'requested':
      return r.expiresOn
        ? `Réponse au plus tard le ${formatDate(r.expiresOn)}${COLON} sans réponse, la demande expire.`
        : undefined;
    case 'approved':
      return r.pickupSite ? `Lieu d'emprunt${COLON} ${r.pickupSite.name}.` : undefined;
    case 'refused':
      return r.refusalReason ? `Motif${COLON} ${r.refusalReason}` : undefined;
    case 'expired':
      return 'Le responsable du matériel n’a pas répondu à temps.';
    case 'fulfilled':
      return r.pickupSite ? `Matériel retiré à ${r.pickupSite.name}.` : undefined;
  }
}
