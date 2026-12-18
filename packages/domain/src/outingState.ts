/**
 * Décisions du 12/12 (phase B, fin de la section 11, « Emprunts sans sortie » et « Pastilles de
 * nombre ») [VALIDÉ le 12/12] : l'état d'une sortie, officielle ou perso, lu dans sa validation
 * et dans ses emprunts ; et ce qui attend une action de l'utilisateur, selon ses permissions.
 * Ces fonctions comptent et comparent des dates : elles ne jugent aucun équipement.
 */
import type { Permission } from './access';
import { DECISION_PERMISSION } from './anomaly';
import { addDays, compareDates, earliest, type IsoDate } from './dates';
import type { PersonalReservationStatus } from './personalReservation';

/**
 * Les états d'une sortie dans l'onglet Sorties et sur sa fiche. Les cinq premiers existaient :
 * en attente de validation (sortie officielle), demandée, refusée, expirée, annulée (sortie
 * perso). Les quatre suivants viennent du 12/12 : à remettre, en cours, à récupérer, terminée.
 */
export const OUTING_STATES = [
  'awaiting_approval',
  'requested',
  'refused',
  'expired',
  'cancelled',
  'to_hand_over',
  'in_progress',
  'to_collect',
  'finished',
] as const;
export type OutingState = (typeof OUTING_STATES)[number];

/** Un emprunt de la sortie : son retour prévu, et ce qui n'est pas encore rendu. */
export interface OutingLoan {
  /** Absent pour un emprunt sans date de retour (avant RM-20 modifiée le 05/12). */
  readonly dueOn?: IsoDate | undefined;
  /** Les équipements de l'emprunt pas encore rendus. */
  readonly outstanding: number;
}

/** Ce que l'état lit d'une sortie : sa validation, ou l'état de la réservation perso, et ses emprunts. */
export type OutingStateInput =
  | {
      readonly kind: 'official';
      readonly approved: boolean;
      readonly loans: readonly OutingLoan[];
    }
  | {
      readonly kind: 'personal';
      readonly status: PersonalReservationStatus;
      readonly loans: readonly OutingLoan[];
    };

/**
 * L'état d'une sortie que le matériel a quittée, ou va quitter, lu dans ses emprunts :
 * - « À remettre » : rien encore remis ;
 * - « À récupérer » : la date de retour d'un emprunt est atteinte ou dépassée, et il n'est pas
 *   tout rendu ;
 * - « En cours » : du matériel remis, pas encore rendu, retour à venir ;
 * - « Terminée » : tout est rendu.
 * [HYPOTHÈSE H186] Un emprunt sans date de retour n'est jamais « à récupérer » : il reste « en
 * cours » tant qu'il n'est pas rendu (l'alerte « emprunt long » de RM-20 le signale déjà).
 */
export function loansState(
  loans: readonly OutingLoan[],
  today: IsoDate,
): 'to_hand_over' | 'in_progress' | 'to_collect' | 'finished' {
  if (loans.length === 0) return 'to_hand_over';
  const open = loans.filter((l) => l.outstanding > 0);
  if (open.length === 0) return 'finished';
  const due = open.some((l) => l.dueOn !== undefined && compareDates(l.dueOn, today) <= 0);
  return due ? 'to_collect' : 'in_progress';
}

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : l'état d'une sortie, officielle ou perso. Une sortie
 * officielle pas encore validée est « en attente de validation » ; une demande perso garde son
 * état (demandée, refusée, expirée, annulée). Une sortie validée, ou une réservation perso
 * acceptée ou retirée, prend l'état de ses emprunts (`loansState`).
 */
export function outingState(outing: OutingStateInput, today: IsoDate): OutingState {
  if (outing.kind === 'official') {
    return outing.approved ? loansState(outing.loans, today) : 'awaiting_approval';
  }
  switch (outing.status) {
    case 'requested':
    case 'refused':
    case 'expired':
    case 'cancelled':
      return outing.status;
    case 'approved':
    case 'fulfilled':
      return loansState(outing.loans, today);
  }
}

/**
 * [HYPOTHÈSE H187] La date de retour d'une sortie, sur l'Accueil : la plus proche des emprunts
 * qui ne sont pas tout rendus ; aucune s'ils n'ont pas de date.
 */
export function outingDueOn(loans: readonly OutingLoan[]): IsoDate | undefined {
  return earliest(
    loans.filter((l) => l.outstanding > 0).flatMap((l) => (l.dueOn ? [l.dueOn] : [])),
  );
}

// --- Les pastilles de nombre ----------------------------------------------------------------------

/** Une sortie de l'onglet Sorties, lue pour la pastille de nombre. */
export interface OutingTask {
  readonly state: OutingState;
  /** Le premier jour de la sortie. */
  readonly startOn: IsoDate;
  /** Une sortie que l'utilisateur peut accepter ou valider (`isToApprove`). */
  readonly toApprove: boolean;
}

/**
 * Q87, réponse du club du 18/12 [VALIDÉ le 18/12] : une sortie « À remettre », officielle ou perso,
 * compte dans les pastilles de nombre à partir d'une semaine avant son premier jour, pour préparer
 * le matériel. Valeur par défaut d'un réglage du club à venir sur ordinateur. Remplace H196, qui
 * ne la comptait qu'à partir de son premier jour.
 */
export const DEFAULT_HAND_OVER_LEAD_DAYS = 7;

/**
 * Q87 [VALIDÉ le 18/12] : la remise d'une sortie qui commence le `startOn` attend-elle déjà ? Oui à
 * partir de `leadDays` jours avant son premier jour (7 par défaut : le jour J − 7 compte, J − 8
 * non), et ensuite tant qu'elle est « À remettre ». Seul le nombre en dépend : la pastille d'état
 * « À remettre » de la sortie ne change pas (`outingState`).
 */
export function handOverAwaited(
  startOn: IsoDate,
  today: IsoDate,
  leadDays: number = DEFAULT_HAND_OVER_LEAD_DAYS,
): boolean {
  return compareDates(startOn, addDays(today, leadDays)) <= 0;
}

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : une sortie attend une action de l'utilisateur s'il peut
 * l'accepter (« À accepter », `isToApprove`), ou si elle est « À remettre » ou « À récupérer » et
 * qu'il prête le matériel (`loan.write`). « À récupérer » compte toujours.
 * Q87 [VALIDÉ le 18/12] : « À remettre » compte à partir d'une semaine avant le premier jour de la
 * sortie (`handOverAwaited`).
 */
export function outingNeedsAction(
  outing: OutingTask,
  permissions: readonly Permission[],
  today: IsoDate,
  leadDays: number = DEFAULT_HAND_OVER_LEAD_DAYS,
): boolean {
  if (outing.toApprove) return true;
  if (!permissions.includes('loan.write')) return false;
  if (outing.state === 'to_collect') return true;
  return outing.state === 'to_hand_over' && handOverAwaited(outing.startOn, today, leadDays);
}

/**
 * Les anomalies ouvertes attendent une décision d'une personne habilitée EPI (décision du
 * 12/12). [HYPOTHÈSE H188] Il faut aussi le droit de décider l'une des suites (P8, H45) : une
 * habilitation sans permission (le président habilité) ne compte rien.
 */
export function decidesAnomalies(permissions: readonly Permission[], qualified: boolean): boolean {
  return qualified && Object.values(DECISION_PERMISSION).some((p) => permissions.includes(p));
}

/** Ce que l'API compte pour l'utilisateur : chaque onglet d'Opérations, et leur somme. */
export interface TaskCounts {
  readonly outings: number;
  readonly anomalies: number;
  readonly inspections: number;
  /** Décision du 15/12 (Q86) : les rebuts à valider, pour qui a `disposal.approve`. */
  readonly disposals: number;
  /** La pastille de l'entrée Opérations de la barre du bas. */
  readonly total: number;
}

export interface TaskInput {
  /** Les permissions effectives du jour (`effectivePermissions`). */
  readonly permissions: readonly Permission[];
  /** Une habilitation EPI valide ce jour (`isQualifiedOn`). */
  readonly qualified: boolean;
  /** Les sorties de l'onglet Sorties, telles que l'utilisateur les voit. */
  readonly outings: readonly OutingTask[];
  /** Les anomalies ouvertes de la file. */
  readonly openAnomalies: number;
  /** Les contrôles à faire de la file, lus seulement pour qui voit l'onglet Contrôles. */
  readonly inspectionsDue: number;
  /** L'onglet Contrôles est-il ouvert à l'utilisateur (`seesInspectionQueue`) ? */
  readonly seesInspections: boolean;
  /** Les rebuts proposés qui attendent un administrateur (RM-06). */
  readonly disposalsToApprove: number;
}

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : les pastilles de nombre, ce qui attend une action de
 * l'utilisateur, selon ses permissions. Les sorties à accepter, à remettre ou à récupérer
 * (`outingNeedsAction`) ; les anomalies ouvertes, pour une personne habilitée qui décide
 * (`decidesAnomalies`) ; les contrôles à faire, avec l'onglet Contrôles (habilitation EPI valide,
 * H170). Décision de Guillaume du 15/12 (Q86) : les rebuts à valider, pour qui a
 * `disposal.approve`, comptés aussi dans le total. Le total est la pastille d'Opérations.
 */
export function taskCounts(input: TaskInput, today: IsoDate): TaskCounts {
  const outings = input.outings.filter((o) =>
    outingNeedsAction(o, input.permissions, today),
  ).length;
  const anomalies = decidesAnomalies(input.permissions, input.qualified) ? input.openAnomalies : 0;
  const inspections = input.seesInspections ? input.inspectionsDue : 0;
  const disposals = input.permissions.includes('disposal.approve') ? input.disposalsToApprove : 0;
  return {
    outings,
    anomalies,
    inspections,
    disposals,
    total: outings + anomalies + inspections + disposals,
  };
}
