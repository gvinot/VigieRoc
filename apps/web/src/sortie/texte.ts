/**
 * Les mots des sorties officielles (P3, P4) : ce que l'API a compté, mis en phrases. L'écran ne
 * compte rien lui-même et ne juge aucun équipement.
 */
import type {
  EquipmentDetail,
  HandoverProgress,
  Outing,
  OutingReservationLine,
} from '@app/contracts';
import type { OutingState } from '@app/domain';
import { loanRefusalReason, verdictTrace } from '../fiche/verdictText';
import { formatDate, formatDateTime } from '../format';
import { VERDICT_LABELS } from '../labels';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

export const FILE_SORTIES_HREF = '/operations/sorties';
/**
 * Décision du 08/12 : le filtre « À accepter » de l'onglet Sorties, dans l'adresse, pour y revenir
 * après une décision (H174).
 */
export const TO_APPROVE_PARAM = 'a-accepter';
export const FILE_A_ACCEPTER_HREF = `${FILE_SORTIES_HREF}?${TO_APPROVE_PARAM}`;
export const NOUVELLE_SORTIE_HREF = '/sorties/nouvelle';
export const sortieHref = (id: string) => `/sorties/${id}`;
/** Q78 : la fiche d'une sortie perso. */
export const sortiePersoHref = (id: string) => `/sorties-perso/${id}`;
export const remiseHref = (id: string) => `/sorties/${id}/remise`;

/**
 * Le statut d'une sortie que le président n'a pas encore validée (demande du club du 06/12,
 * [HYPOTHÈSE H123]) : elle se réserve, sa remise attend la validation (RM-19).
 */
export const APPROVAL_PENDING = 'En attente de validation';

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : la pastille d'état d'une sortie, officielle ou perso,
 * telle que l'API la calcule (`outingState`). Les états d'avant restent ; une demande garde son
 * mot de Mon compte (« En attente d'acceptation », validé le 07/12).
 */
export const OUTING_STATE_LABELS: Readonly<Record<OutingState, string>> = {
  awaiting_approval: APPROVAL_PENDING,
  requested: 'En attente d’acceptation',
  refused: 'Refusée',
  expired: 'Expirée',
  cancelled: 'Annulée',
  to_hand_over: 'À remettre',
  in_progress: 'En cours',
  to_collect: 'À récupérer',
  finished: 'Terminée',
};

/**
 * [HYPOTHÈSE H194] Les teintes, sans nouvelle couleur (design system, Pastille) : ce qui attend
 * quelqu'un (validation, acceptation, matériel à récupérer) comme « À contrôler » ; le matériel à
 * remettre ou parti, en information ; le reste, neutre.
 */
export const OUTING_STATE_TONES: Readonly<Record<OutingState, string>> = {
  awaiting_approval: ' ep-pastille--controle',
  requested: ' ep-pastille--controle',
  to_collect: ' ep-pastille--controle',
  to_hand_over: ' ep-pastille--info',
  in_progress: ' ep-pastille--info',
  refused: '',
  expired: '',
  cancelled: '',
  finished: '',
};

/**
 * La validation, telle que l'API l'a enregistrée (validé le 07/12, [HYPOTHÈSE H145]) : validée
 * par le président lui-même (« le président, M. Garnier, le 05/12/2026 »), ou notée par
 * quelqu'un (« M. Garnier, le 05/12/2026 », puis qui l'a notée, et quand).
 */
export function approvalTexts(approval: NonNullable<Outing['approval']>): {
  approved: string;
  noted?: string;
} {
  const on = formatDate(approval.approvedOn);
  if (approval.kind === 'president') {
    return { approved: `le président, ${approval.approvedByName}, le ${on}` };
  }
  return {
    approved: `${approval.approvedByName}, le ${on}`,
    ...(approval.notedBy
      ? {
          noted: approval.notedAt
            ? `${approval.notedBy.displayName}, le ${formatDateTime(approval.notedAt)}`
            : approval.notedBy.displayName,
        }
      : {}),
  };
}

/**
 * L'état de navigation de « Voir la sortie », juste après la création : le Retour de la sortie
 * mène alors à la file des sorties, quel que soit l'écran d'où la saisie était partie (défaut
 * signalé le 06/12, H123).
 */
export const FROM_CREATION = { fromCreation: true } as const;
export function isFromCreation(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'fromCreation' in state;
}

/**
 * Le nom d'un type, accordé : « Corde à simple » → « Cordes à simple » (maquette SortieReserver).
 * Le premier mot prend la marque du pluriel, sauf s'il l'a déjà ou s'il est un sigle (DVA).
 */
export function typeName(name: string, n: number): string {
  if (n <= 1) return name;
  const [first = '', ...rest] = name.split(' ');
  const plural = /[sxz]$/i.test(first) || first === first.toUpperCase() ? first : `${first}s`;
  return [plural, ...rest].join(' ');
}

/** Un nom dans une phrase, sans sa majuscule ; un sigle la garde (DVA). */
const lower = (name: string) => name.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());

/** Le même nom, dans une phrase : « 4 baudriers ». */
export const inSentence = (name: string, n: number) => `${String(n)} ${lower(typeName(name, n))}`;

/** « Du 06/12 au 07/12/2026 », ou « Le 06/12/2026 » pour une sortie d'un jour. */
export function periodText(startOn: string, endOn: string): string {
  if (startOn === endOn) return `Le ${formatDate(startOn)}`;
  const start = formatDate(startOn);
  const sameYear = startOn.slice(0, 4) === endOn.slice(0, 4);
  return `Du ${sameYear ? start.slice(0, 5) : start} au ${formatDate(endOn)}`;
}

/** « Du 06/12 au 07/12/2026 · responsable P. Lemoine » (maquettes SortieReserver, RemiseSortie). */
export function outingLine(outing: Pick<Outing, 'startOn' | 'endOn' | 'leader'>): string {
  return `${periodText(outing.startOn, outing.endOn)} · responsable ${outing.leader.displayName}`;
}

/**
 * Demande du club du 05/12 : la période de chaque réservation, dans la liste des sorties.
 * « Réservé du 01/12 au 07/12/2026 » ; plusieurs périodes se suivent, la plus tôt d'abord.
 */
export function reservationPeriodsText(
  lines: readonly Pick<OutingReservationLine, 'startOn' | 'endOn'>[],
): string | undefined {
  const periods = [...new Set(lines.map((l) => `${l.startOn}|${l.endOn}`))].sort();
  if (periods.length === 0) return undefined;
  const texts = periods.map((p) => {
    const [startOn = '', endOn = ''] = p.split('|');
    return lower(periodText(startOn, endOn));
  });
  return `Réservé ${texts.join(', ')}`;
}

/**
 * Sous un type à réserver : « 7 disponibles », ou le manque si la quantité demandée dépasse ce
 * que l'API compte (« 6 disponibles : il en manque 2 »).
 */
export function availabilityText(available: number, requested: number): string {
  const text = `${String(available)} disponible${available > 1 ? 's' : ''}`;
  return requested > available
    ? `${text}${COLON} il en manque ${String(requested - available)}`
    : text;
}

/**
 * Le même type ailleurs, sur la période : « 4 baudriers sont disponibles à Louis Blanc sur la
 * période. »
 */
export function elsewhereText(
  name: string,
  elsewhere: readonly { siteName: string; available: number }[],
): string | undefined {
  if (elsewhere.length === 0) return undefined;
  const [only, ...more] = elsewhere;
  if (only && more.length === 0) {
    const verb = only.available > 1 ? 'sont disponibles' : 'est disponible';
    return `${inSentence(name, only.available)} ${verb} à ${only.siteName} sur la période.`;
  }
  const parts = elsewhere.map((e) => `${inSentence(name, e.available)} à ${e.siteName}`);
  return `Sur la période, ${parts.join(', ')}.`;
}

/** Une ligne réservée : « 6, Aplemont », « 8, Aplemont · 2 manquent » (maquette SortieReservee). */
export function reservedText(line: OutingReservationLine): string {
  const base = `${String(line.quantity)}, ${line.siteName}`;
  return line.missing > 0
    ? `${base} · ${String(line.missing)} manque${line.missing > 1 ? 'nt' : ''}`
    : base;
}

/** « Matériel remis · 42 sur 46 ». */
export function progressTitle(label: string, done: number, total: number): string {
  return `${label} · ${String(done)} sur ${String(total)}`;
}

/**
 * « 4 sur 6 ». Q75 (12/12) : un type prêté sans être réservé ne se compte pas « 3 sur 0 », mais
 * « 3 prêtés, non réservés » ; à la remise d'une sortie officielle, « 3 remis, non réservés »
 * ([HYPOTHÈSE H183]).
 */
export const progressCount = (
  p: Pick<HandoverProgress, 'handedOver' | 'reserved'>,
  done: 'prêtés' | 'remis' = 'remis',
) =>
  p.reserved === 0
    ? p.handedOver > 1
      ? `${String(p.handedOver)} ${done}, non réservés`
      : `${String(p.handedOver)} ${done === 'prêtés' ? 'prêté' : 'remis'}, non réservé`
    : `${String(p.handedOver)} sur ${String(p.reserved)}`;

/**
 * Ce qui manque à la remise (Q41), et si c'est ce qui manquait déjà à la réservation : « 2
 * baudriers manquent, comme signalé à la réservation. » Rien si tout y est.
 */
export function handoverShortageText(
  progress: readonly HandoverProgress[],
  reservations: readonly OutingReservationLine[],
): string | undefined {
  const missing = progress.filter((p) => p.missing > 0);
  if (missing.length === 0) return undefined;
  const parts = missing.map((p) => inSentence(p.typeName, p.missing));
  const list =
    parts.length === 1
      ? parts.join('')
      : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1) ?? ''}`;
  const total = missing.reduce((n, p) => n + p.missing, 0);
  const asReserved = missing.every(
    (p) =>
      reservations.filter((r) => r.typeId === p.typeId).reduce((n, r) => n + r.missing, 0) ===
      p.missing,
  );
  return `${list} manque${total > 1 ? 'nt' : ''}${asReserved ? ', comme signalé à la réservation' : ''}.`;
}

/** « 2 baudriers », pour la ligne « Manquent » de la remise enregistrée. */
export function shortagesText(shortages: readonly { typeName: string; quantity: number }[]) {
  return shortages.map((s) => inSentence(s.typeName, s.quantity)).join(', ');
}

/**
 * Pourquoi un équipement est refusé à la remise, lu dans le verdict que l'API a calculé pour une
 * sortie officielle : « À contrôler : aucun contrôle enregistré. »
 */
export function refusalReason(eq: EquipmentDetail): string {
  const v = eq.verdict;
  if (v.usable) {
    const reason = loanRefusalReason(eq) ?? 'pas prêtable';
    return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;
  }
  const cause = verdictTrace(eq).find((l) => l.kind === 'automatic' && !l.also);
  return `${VERDICT_LABELS[v.title]}${cause ? `${COLON} ${cause.text}` : ''}.`;
}

/** « 3 autres cordes à simple prêtables à Aplemont. » (maquette RemiseRefus) */
export function remainingText(name: string, remaining: number, siteName: string): string {
  if (remaining === 0) return `Plus de ${lower(typeName(name, 2))} prêtables à ${siteName}.`;
  const s = remaining > 1 ? 's' : '';
  return `${String(remaining)} autre${s} ${lower(typeName(name, remaining))} prêtable${s} à ${siteName}.`;
}

/**
 * Le retrait prévu : les sites de la réservation. Aucune source ne fixe de date de retrait : il
 * n'y en a pas tant que le club n'a pas dit s'il veut une règle ([QUESTION] Q54).
 */
export function pickupText(outing: Pick<Outing, 'reservations'>): string | undefined {
  const sites = [...new Set(outing.reservations.map((r) => r.siteName))];
  return sites.length === 0 ? undefined : sites.join(', ');
}
