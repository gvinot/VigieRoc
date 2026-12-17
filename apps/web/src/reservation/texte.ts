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
  // Q73 (réponse du club du 12/12).
  cancelled: 'Annulée',
};

/**
 * Q71 [VALIDÉ le 12/12] : l'avertissement avant d'envoyer une demande au-delà du disponible ; la
 * demande part quand même.
 */
export const BEYOND_AVAILABLE =
  'Le stock disponible ne suffit pas ; le responsable du matériel décidera.';

/** Q72 : une demande que le stock ne couvre pas, ou plus, vue par le responsable du matériel. */
export const STOCK_SHORTAGE = 'Stock insuffisant';

/** « Aplemont, Louis Blanc » : les sites cochés par l'adhérent. */
export function sitesText(sites: readonly { name: string }[]): string {
  return sites.map((x) => x.name).join(', ');
}

/** « 2 cordes à simple d'Aplemont vers Louis Blanc » (décision du 12/12). */
export function moveText(m: NonNullable<PersonalReservation['moves']>[number]): string {
  const from = /^[aeiouyéèêh]/i.test(m.from.name) ? `d'${m.from.name}` : `de ${m.from.name}`;
  return `${inSentence(m.typeName, m.quantity)} ${from} vers ${m.to.name}`;
}

/** « À déplacer avant la remise : 2 cordes d'Aplemont vers Louis Blanc. » */
export function movesText(
  moves: readonly NonNullable<PersonalReservation['moves']>[number][] | undefined,
): string | undefined {
  if (!moves || moves.length === 0) return undefined;
  return `À déplacer avant la remise${COLON} ${moves.map(moveText).join(', ')}.`;
}

/** « Stock insuffisant : il manque 2 cordes à simple. » */
export function shortageText(
  shortage: readonly NonNullable<PersonalReservation['stockShortage']>[number][] | undefined,
): string | undefined {
  if (!shortage || shortage.length === 0) return undefined;
  const parts = shortage.map((x) => inSentence(x.typeName, x.missing));
  return `${STOCK_SHORTAGE}${COLON} il manque ${parts.join(', ')}.`;
}

/** « 2 casques, 1 corde à simple ». */
export function linesText(lines: PersonalReservation['lines']): string {
  return lines.map((l) => inSentence(l.typeName, l.quantity)).join(', ');
}

/**
 * Décision du 08/12 : le matériel d'une sortie perso, dans l'onglet Sorties ; une réservation
 * acceptée le montre comme une sortie officielle, « Matériel réservé ».
 */
export function personalLinesText(
  r: Pick<PersonalReservation, 'status' | 'lines' | 'createdByLoan'>,
): string {
  const lines = linesText(r.lines);
  // Décision du 12/12 : une sortie créée par un prêt n'a rien réservé, le matériel est prêté.
  if (r.createdByLoan) return `${LENT_MATERIAL}${COLON} ${lines}`;
  return r.status === 'approved' || r.status === 'fulfilled'
    ? `Matériel réservé${COLON} ${lines}`
    : lines;
}

/**
 * Q81 [VALIDÉ le 16/12] : « Non accepté : 1 casque. », ce que le responsable du matériel n'a pas
 * accepté de la demande, tel que l'API le donne (`declinedLines`).
 */
export function declinedText(
  declined: readonly NonNullable<PersonalReservation['declinedLines']>[number][] | undefined,
): string | undefined {
  if (!declined || declined.length === 0) return undefined;
  return `Non accepté${COLON} ${declined.map((l) => inSentence(l.typeName, l.quantity)).join(', ')}.`;
}

/** Le matériel d'une sortie créée par un prêt sans réservation (décision du 12/12). */
export const LENT_MATERIAL = 'Matériel prêté';

/**
 * Sous l'état, ce qui le précise : le dernier jour pour répondre (Q67), le lieu d'emprunt (Q68),
 * le motif du refus (Q68).
 */
export function statusDetail(
  r: Pick<
    PersonalReservation,
    'status' | 'expiresOn' | 'pickupSite' | 'refusalReason' | 'cancelledBy' | 'cancellationReason'
  >,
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
    case 'cancelled': {
      const by = r.cancelledBy ? ` par ${r.cancelledBy.displayName}` : '';
      return r.cancellationReason
        ? `Annulée${by}${COLON} ${r.cancellationReason}`
        : `Annulée${by}.`;
    }
  }
}
