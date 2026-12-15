/**
 * Textes des écrans de P8, tirés de ce que renvoie l'API : aucun n'est un verdict. Les choix
 * proposés suivent les permissions de l'utilisateur (phase B, section 2 : une action sans
 * permission n'apparaît pas) ; l'API vérifie de nouveau chaque décision.
 */
import type { AnomalyDecided, AnomalyDetail, AnomalySummary, Disposal } from '@app/contracts';
import {
  DECISION_PERMISSION,
  type AnomalyDecision,
  type AnomalySeverity,
  type Permission,
} from '@app/domain';
import { formatDate } from '../format';
import { ANOMALY_NATURE_LABELS, PHYSICAL_CONDITION_LABELS, SEVERITY_LABELS } from '../labels';

/** Design system, Gravite : l'échelle des anomalies (Q39). */
export const SEVERITY_CLASSES: Readonly<Record<AnomalySeverity, string>> = {
  critical: 'ep-gravite--critique',
  major: 'ep-gravite--majeure',
  minor: 'ep-gravite--mineure',
};

/** « 27/11 » : le jour et le mois, comme dans la file de la maquette AnomalieFile. */
const dayMonth = (isoDate: string) => formatDate(isoDate).slice(0, 5);

export const FILE_ANOMALIES_HREF = '/operations/anomalies';
export const FILE_REBUTS_HREF = '/operations/rebuts';
export const anomalieHref = (id: string) => `/anomalies/${id}`;
export const rebutHref = (id: string) => `/rebuts/${id}`;

/**
 * La troisième ligne d'une anomalie de la file : « Signalée par L. Petit le 27/11 · immobilisé ».
 * [HYPOTHÈSE H48] L'accord se fait au masculin, celui de l'équipement : l'API ne donne pas le genre
 * du type. Un composant nomme son ensemble.
 */
export function queueLine(item: AnomalySummary): string {
  return [
    `Signalée par ${item.reportedBy.displayName} le ${dayMonth(item.reportedOn)}`,
    item.immobilized ? 'immobilisé' : 'reste utilisable',
    ...(item.setCode ? [`dans ${item.setCode}`] : []),
  ].join(' · ');
}

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * [VALIDÉ le 07/12] La nature, et l'état physique déclaré s'il y en a un : « Dégât constaté,
 * état déclaré : Endommagé ». Rien pour une anomalie signalée avant les natures.
 */
export function natureLine(detail: AnomalyDetail): string | undefined {
  if (!detail.nature) return undefined;
  const nature = ANOMALY_NATURE_LABELS[detail.nature];
  return detail.declaredCondition
    ? `${nature}, état déclaré${COLON} ${PHYSICAL_CONDITION_LABELS[detail.declaredCondition.condition]}`
    : nature;
}

/**
 * P8 ([VALIDÉ le 07/12]) : d'où vient l'état physique proposé à la décision. « Déclaré
 * Endommagé par A. Roux : confirmez ou corrigez. », sinon l'état actuel de l'équipement.
 */
export function decisionConditionHelp(detail: AnomalyDetail): string {
  const declared = detail.declaredCondition;
  return declared
    ? `Déclaré ${PHYSICAL_CONDITION_LABELS[declared.condition]} par ${declared.declaredBy.displayName}${COLON} confirmez ou corrigez.`
    : `L'état actuel de l'équipement${COLON} confirmez ou corrigez.`;
}

/** « Signalée par A. Roux le 29/11/2026, pendant un retour » (maquette AnomalieDecision). */
export function reportedLine(detail: AnomalyDetail): string {
  const during = detail.duringReturn ? ', pendant un retour' : '';
  return `Signalée par ${detail.reportedBy.displayName} le ${formatDate(detail.reportedOn)}${during}`;
}

export interface DecisionChoice {
  readonly decision: AnomalyDecision;
  readonly label: string;
  /** Design system, Choix : on choisit en connaissant la suite. */
  readonly help: string;
  /** L'écran qui suit, sous /anomalies/{id}. */
  readonly path: string;
}

const LABELS: Readonly<Record<AnomalyDecision, string>> = {
  return_to_service: 'Remettre en service',
  replace_component: 'Remplacer un composant',
  send_to_maintenance: 'Envoyer en maintenance',
  propose_disposal: 'Proposer le rebut',
  close_in_service: 'Clore, reste en service',
};

const PATHS: Readonly<Record<AnomalyDecision, string>> = {
  return_to_service: 'remise',
  replace_component: 'composant',
  send_to_maintenance: 'maintenance',
  propose_disposal: 'rebut',
  close_in_service: 'cloture',
};

/**
 * [HYPOTHÈSE H55] Une décision bloquée par un rebut en attente, dite avant tout choix : « Le rebut
 * de CAS-00024 est proposé par C. Martin le 18/11/2026 : motif. » L'API la renvoie ; l'écran ne la
 * déduit pas.
 */
export function awaitingDisposalText(detail: AnomalyDetail): string | undefined {
  const d = detail.awaitingDisposal;
  if (!d) return undefined;
  const reason = d.reason.trim().replace(/[.\s]+$/, '');
  return (
    `Le rebut de ${d.code} est proposé par ${d.proposedBy.displayName} le ${formatDate(d.proposedOn)} : ${reason}. ` +
    "Un administrateur le valide ou le refuse d'abord ; la suite de cette anomalie se décidera ensuite."
  );
}

/**
 * Les suites que l'utilisateur peut choisir (P8, étape 2), et une ligne pour celles qui sont sans
 * objet (design system, Choix). Les suites possibles selon l'état viennent de l'API
 * (`possibleDecisions`, audit du club du 12/12) : l'écran ne les déduit pas, il dit seulement
 * pourquoi une suite permise n'est pas proposée. Q39 : après une anomalie critique, le rebut vient
 * en premier. Un rebut en attente bloque toutes les suites : aucune n'est proposée (H55).
 */
export function decisionChoices(
  detail: AnomalyDetail,
  permissions: readonly Permission[],
): { choices: DecisionChoice[]; notes: string[] } {
  if (detail.awaitingDisposal) return { choices: [], notes: [] };
  const { equipment, target } = detail;
  const code = equipment.code;
  const allowed = (d: AnomalyDecision) => permissions.includes(DECISION_PERMISSION[d]);
  const notes: string[] = [];
  const withoutObject = (d: AnomalyDecision): string => {
    switch (d) {
      case 'return_to_service':
        return `Remettre en service : sans objet, ${code} n'est pas immobilisé.`;
      case 'replace_component':
        return `Remplacer un composant : sans objet, ${code} n'est pas un ensemble.`;
      case 'send_to_maintenance':
        return `Envoyer en maintenance : sans objet.`;
      case 'propose_disposal':
        // [HYPOTHÈSE H47] Un composant rattaché se rebute en le remplaçant.
        return `Proposer le rebut : ${code} est un composant de ${equipment.parent?.code ?? target.code} ; remplacez-le, en le rebutant.`;
      case 'close_in_service':
        return `Clore, reste en service : sans objet, ${code} est immobilisé.`;
    }
  };
  const help = (d: AnomalyDecision): string => {
    switch (d) {
      case 'return_to_service':
        return 'Exige un contrôle conforme et un motif.';
      case 'replace_component':
        return `${detail.set?.code ?? target.code} garde son identifiant ; sa date limite est recalculée.`;
      case 'send_to_maintenance':
        // RM-29 : un composant part avec son ensemble.
        if (target.code !== code) {
          return `${target.code} part avec ses composants, sans être prêtable jusqu'à son retour.`;
        }
        return equipment.safetyStatus.status === 'immobilized'
          ? `${code} reste immobilisé jusqu'à son retour.`
          : `${code} n'est pas prêtable jusqu'à son retour.`;
      case 'propose_disposal':
        return 'Un administrateur devra valider.';
      case 'close_in_service':
        // [PROPOSITION du 15/12] Q80 : rien n'est levé (RM-04).
        return `L'anomalie est close avec un motif ; le statut de ${code} ne change pas.`;
    }
  };
  const order: AnomalyDecision[] =
    detail.severity === 'critical'
      ? [
          'propose_disposal',
          'return_to_service',
          'close_in_service',
          'replace_component',
          'send_to_maintenance',
        ]
      : [
          'return_to_service',
          'close_in_service',
          'replace_component',
          'send_to_maintenance',
          'propose_disposal',
        ];
  const choices = order.filter(allowed).flatMap((decision): DecisionChoice[] => {
    if (!detail.possibleDecisions.includes(decision)) {
      notes.push(withoutObject(decision));
      return [];
    }
    return [{ decision, label: LABELS[decision], help: help(decision), path: PATHS[decision] }];
  });
  return { choices, notes };
}

const OUTCOME_LABELS: Readonly<Record<NonNullable<AnomalyDetail['decision']>, string>> = {
  returned_to_service: 'remis en service',
  component_replaced: 'composant remplacé',
  sent_to_maintenance: 'envoyé en maintenance',
  disposal_proposed: 'rebut proposé',
  closed_in_service: 'close, reste en service',
};

/** Une anomalie déjà décidée : « Déjà décidée : rebut proposé, par C. Martin le 18/11/2026. » */
export function decidedLine(detail: AnomalyDetail): string | undefined {
  if (detail.status === 'open' || !detail.decision) return undefined;
  const by = detail.decidedBy ? `, par ${detail.decidedBy.displayName}` : '';
  const on = detail.decidedOn ? ` le ${formatDate(detail.decidedOn)}` : '';
  return `Déjà décidée : ${OUTCOME_LABELS[detail.decision]}${by}${on}.`;
}

/** Le titre de la confirmation, d'après la décision que l'API a enregistrée. */
export function decidedTitle(result: AnomalyDecided): string {
  const { anomaly, equipment } = result;
  switch (anomaly.decision) {
    case 'returned_to_service':
      return `${equipment.code} est remis en service`;
    case 'component_replaced':
      return anomaly.note ?? 'Composant remplacé';
    case 'sent_to_maintenance':
      return `${equipment.code} part en maintenance`;
    case 'disposal_proposed':
      return `Rebut de ${equipment.code} proposé`;
    case 'closed_in_service':
      return `Anomalie close, ${equipment.code} reste en service`;
    case undefined:
      return 'Décision enregistrée';
  }
}

/** « Proposé par C. Martin le 29/11 » : la deuxième ligne d'un rebut de la file. */
export function proposedLine(d: Disposal): string {
  return `Proposé par ${d.proposedBy.displayName} le ${dayMonth(d.proposedOn)}`;
}

/** « Majeure, signalée le 29/11/2026 » (maquette RebutValidation). */
export function disposalAnomalyLine(d: Disposal): string | undefined {
  if (!d.anomaly) return undefined;
  const severity = d.anomaly.severity ? `${SEVERITY_LABELS[d.anomaly.severity]}, s` : 'S';
  return `${severity}ignalée le ${formatDate(d.anomaly.reportedOn)}`;
}
