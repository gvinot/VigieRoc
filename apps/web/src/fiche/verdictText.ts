/**
 * Les mots du verdict (design system, composant Verdict) : la famille visuelle, la consigne et
 * la trace. Tout se lit dans le verdict que fournit l'API, calculé par packages/domain :
 * l'écran met en mots, il ne recalcule rien.
 */
import type { EquipmentDetail } from '@app/contracts';
import type { EventType, VerdictTitle } from '@app/domain';
import { formatDate, formatDateTime, formatDaysLeft } from '../format';
import { VERDICT_LABELS } from '../labels';

/** Espace insécable avant les deux-points, comme dans les aperçus du design system. */
const COLON = ' :';

type Verdict = EquipmentDetail['verdict'];
type Restriction = Verdict['restrictions'][number];
type LoanBlocker = Verdict['loanBlockers'][number];

/** Une gravité, une forme : la famille fixe la couleur du bandeau et l'icône. */
export type VerdictFamily = 'ok' | 'proche' | 'neutre' | 'attente' | 'stop' | 'rebute';

export const VERDICT_FAMILIES: Readonly<Record<VerdictTitle, VerdictFamily>> = {
  loanable: 'ok',
  end_of_life_near: 'proche',
  usable: 'neutre',
  to_inspect: 'attente',
  to_complete: 'attente',
  immobilized: 'stop',
  end_of_life: 'stop',
  not_usable: 'stop',
  disposed: 'rebute',
};

/** La consigne repliée derrière le bouton i. */
export function verdictInstruction(eq: EquipmentDetail): string {
  const v = eq.verdict;
  switch (v.title) {
    case 'loanable':
      return 'Peut être utilisé et prêté maintenant.';
    case 'end_of_life_near':
      return v.endOfLifeNear
        ? `Prêtable, mais la date limite tombe le ${formatDate(v.endOfLifeNear.date)}${COLON} ${formatDaysLeft(v.endOfLifeNear.daysLeft)}.`
        : 'Prêtable, mais la date limite est proche.';
    case 'usable': {
      const reasons = v.loanBlockers.map((b) => loanBlockerText(b, eq));
      return reasons.length > 0
        ? `Pas prêtable${COLON} ${reasons.join(', ')}.`
        : 'Utilisable, pas prêtable.';
    }
    case 'to_inspect':
      return 'Ne pas utiliser ni prêter avant le contrôle.';
    case 'to_complete':
      return v.restrictions[0]?.kind === 'checklist_missing'
        ? `Liste de contrôle du type manquante${COLON} ne pas utiliser ni prêter.`
        : `Date limite inconnue${COLON} ne pas utiliser ni prêter.`;
    case 'immobilized':
      return 'Ne pas utiliser ni prêter.';
    case 'end_of_life':
      return `Date limite dépassée${COLON} ne pas utiliser ni prêter.`;
    case 'not_usable': {
      const immobilized = v.restrictions.some(
        (r) =>
          r.kind === 'component_not_usable' && r.components.some((c) => c.title === 'immobilized'),
      );
      return `${immobilized ? 'Composant immobilisé' : 'Composant non utilisable'}${COLON} ne pas utiliser ni prêter l'ensemble.`;
    }
    case 'disposed': {
      const approval = eq.trace.find((t) => t.eventType === 'disposal_approved');
      return approval
        ? `Retiré du service le ${formatDateTime(approval.occurredAt)}.`
        : 'Retiré du service.';
    }
  }
}

/**
 * Pourquoi un équipement est refusé dans un prêt (OPS-03, étape 1), lu dans le verdict que l'API
 * a calculé pour ce prêt : le titre s'il n'est pas utilisable, sinon les conditions de prêt qui
 * manquent. Rien si le verdict est Prêtable.
 */
export function loanRefusalReason(eq: EquipmentDetail): string | undefined {
  const v = eq.verdict;
  if (v.loanable) return undefined;
  if (!v.usable) return VERDICT_LABELS[v.title].toLowerCase();
  const reasons = v.loanBlockers.map((b) => loanBlockerText(b, eq));
  return reasons.length > 0 ? reasons.join(', ') : 'pas prêtable';
}

/** La condition de prêt qui manque, nommée dans la consigne d'un équipement Utilisable. */
function loanBlockerText(blocker: LoanBlocker, eq: EquipmentDetail): string {
  switch (blocker.kind) {
    case 'availability':
      return availabilityText(blocker.availability, eq);
    case 'loan_disabled':
      return 'prêt désactivé pour cette unité';
    case 'loan_mode':
      return blocker.mode === 'not_loanable'
        ? 'type non empruntable'
        : blocker.mode === 'official_outing'
          ? 'réservé aux sorties officielles'
          : "modalité d'emprunt du type";
    case 'attached_to_set':
      return `se prête avec l'ensemble ${blocker.parentCode}`;
    // Décision du club du 06/12 (H119).
    case 'site_not_lending':
      return 'ce site ne prête pas';
  }
}

function availabilityText(
  availability: Exclude<EquipmentDetail['availability'], 'available'>,
  eq: EquipmentDetail,
): string {
  switch (availability) {
    case 'on_loan': {
      const loan = eq.currentLoan;
      const who = loan?.borrowerName
        ? ` par ${loan.borrowerName}`
        : loan?.outingTitle
          ? ` pour ${loan.outingTitle}`
          : '';
      const due = loan?.dueOn ? `, retour prévu le ${formatDate(loan.dueOn)}` : '';
      return `emprunté${who}${due}`;
    }
    case 'reserved':
      return 'réservé';
    case 'in_maintenance':
      return 'en maintenance';
    case 'missing':
      return 'introuvable';
  }
}

export interface TraceLine {
  /** person : une décision humaine ; automatic : une règle ; valid_until : jusqu'à quand. */
  readonly kind: 'person' | 'automatic' | 'valid_until' | 'cautious';
  /** « Aussi : » devant une raison qui s'ajoute au titre. */
  readonly also?: boolean;
  /** Le nom en gras : la personne, ou « Automatique ». */
  readonly who?: string;
  readonly text: string;
  /**
   * Demande du 06/12 (H124) : la ligne ouvre la saisie des dates qui manquent. L'API ne propose
   * la saisie (`completion`) qu'avec equipment.write.
   */
  readonly completes?: true;
}

/** Les actes d'une décision humaine, tels qu'ils se lisent dans la trace. */
const EVENT_PHRASES: Readonly<Record<EventType, string>> = {
  created: 'fiche créée',
  updated: 'fiche modifiée',
  put_into_service: 'mise en service',
  inspected: 'contrôle conforme',
  anomaly_reported: 'anomalie signalée',
  immobilized: 'immobilisé',
  returned_to_service: 'remis en service',
  loaned: 'prêt enregistré',
  returned: 'retour enregistré',
  moved: 'déplacé',
  component_attached: 'composant rattaché',
  component_detached: 'composant détaché',
  component_replaced: 'composant remplacé',
  length_changed: 'longueur modifiée',
  sent_to_maintenance: 'envoyé en maintenance',
  back_from_maintenance: 'revenu de maintenance',
  declared_missing: 'déclaré introuvable',
  found: 'retrouvé',
  disposal_proposed: 'rebut proposé',
  disposal_approved: 'rebut approuvé',
  disposal_cancelled: 'rebut annulé',
  end_of_life_recalculated: 'date limite recalculée',
  corrected: 'fiche corrigée',
  label_missing: 'étiquette notée manquante',
  anomaly_closed: 'anomalie close',
};

/** Actes dont la précision (description, motif) aide à comprendre le verdict. */
const WITH_NOTE: ReadonlySet<EventType> = new Set([
  // Décision du 05/12 : les points cochés d'un coup par « Tout conforme ».
  'inspected',
  'anomaly_reported',
  'immobilized',
  'disposal_proposed',
  'sent_to_maintenance',
  'back_from_maintenance',
  'declared_missing',
  'disposal_cancelled',
]);

const MISSING_DATA_TEXT = {
  manufacture_date: 'date de fabrication non renseignée',
  first_use_date: 'date de mise en service non renseignée',
  lifespan_rule: 'aucune règle de durée de vie',
} as const;

/** La cause automatique d'une restriction ; undefined si une personne l'a décidée. */
function automaticCause(r: Restriction, eq: EquipmentDetail): string | undefined {
  switch (r.kind) {
    case 'to_inspect':
      if (r.cause === 'inspection_overdue') {
        return r.dueOn
          ? `échéance de contrôle du ${formatDate(r.dueOn)} dépassée`
          : 'échéance de contrôle dépassée';
      }
      return r.cause === 'inspection_missing' ? 'aucun contrôle enregistré' : undefined;
    case 'end_of_life_passed':
      return `date limite du ${formatDate(r.endOfLifeOn)} dépassée`;
    case 'end_of_life_undetermined':
      return r.missing.map((m) => MISSING_DATA_TEXT[m]).join(', ');
    case 'component_not_usable':
      return r.components
        .map((c) => {
          const typeName = eq.components.find((x) => x.code === c.code)?.typeName ?? 'composant';
          const state = c.title === 'end_of_life' ? 'en fin de vie' : VERDICT_LABELS[c.title];
          return `${typeName.toLowerCase()} ${c.code} ${state.toLowerCase()}`;
        })
        .join(', ');
    case 'checklist_missing':
      return 'type EPI sans liste de contrôle';
    case 'immobilized':
    case 'disposed':
      return undefined;
  }
}

/**
 * La trace : la cause automatique du titre, les décisions humaines, les autres raisons
 * (« Aussi : »), jusqu'à quand le verdict tient et, le cas échéant, le calcul prudent (RM-32).
 * Deux lignes, trois au plus ; le reste va dans l'historique.
 */
export function verdictTrace(eq: EquipmentDetail): TraceLine[] {
  const v = eq.verdict;
  const automatic = (text: string, also = false, completes = false): TraceLine => ({
    kind: 'automatic',
    who: 'Automatique',
    text,
    ...(also ? { also } : {}),
    ...(completes ? { completes } : {}),
  });
  const completes = (r: Restriction | undefined) =>
    r?.kind === 'end_of_life_undetermined' && eq.completion !== undefined;
  const near = v.endOfLifeNear
    ? `date limite le ${formatDate(v.endOfLifeNear.date)}, ${formatDaysLeft(v.endOfLifeNear.daysLeft)}`
    : undefined;

  const lines: TraceLine[] = [];

  // 1. Ce qui fixe le titre, quand c'est une règle.
  const [first, ...others] = v.restrictions;
  const firstCause = first ? automaticCause(first, eq) : undefined;
  if (firstCause) lines.push(automatic(firstCause, false, completes(first)));
  if (v.title === 'end_of_life_near' && near) lines.push(automatic(near));

  // 2. Les décisions des personnes, la plus récente d'abord. Une précision déjà lue (le motif
  // d'une immobilisation qui reprend l'anomalie) n'est pas répétée.
  const notesShown = new Set<string>();
  for (const t of eq.trace) {
    const phrase =
      t.eventType === 'inspected' && v.title === 'to_inspect'
        ? 'dernier contrôle conforme'
        : t.outcome === 'refused'
          ? 'rebut refusé'
          : EVENT_PHRASES[t.eventType];
    let note = '';
    if (t.note !== undefined && WITH_NOTE.has(t.eventType) && !notesShown.has(t.note)) {
      notesShown.add(t.note);
      note = `${COLON} ${t.note}`;
    }
    lines.push({
      kind: 'person',
      who: t.actor.displayName,
      text: `${phrase} le ${formatDateTime(t.occurredAt)}${note}`,
    });
  }

  // 3. Les autres raisons, après le titre (ordre validé le 27/11).
  for (const r of others) {
    const cause = automaticCause(r, eq);
    if (cause) lines.push(automatic(cause, true, completes(r)));
  }
  if (v.title === 'usable' && near) lines.push(automatic(near, true));

  // 4. Jusqu'à quand, sauf si la date limite proche vient d'être dite.
  if (v.validUntil && !(v.endOfLifeNear && v.validUntil.by === 'end_of_life')) {
    const by =
      v.validUntil.by === 'inspection'
        ? 'date du prochain contrôle'
        : v.validUntil.componentCode
          ? `date limite de ${v.validUntil.componentCode}`
          : 'date limite';
    lines.push({
      kind: 'valid_until',
      text: `Valable jusqu'au ${formatDate(v.validUntil.date)}, ${by}`,
    });
  }

  // 5. RM-32 : une date limite tirée d'une date imprécise est calculée au plus prudent.
  const eol = eq.endOfLife;
  const eolShown =
    v.title === 'end_of_life' ||
    v.endOfLifeNear !== undefined ||
    v.validUntil?.by === 'end_of_life';
  if (eolShown && eol.kind === 'known' && eol.earliestAssumed && eol.boundBy !== 'component') {
    const of = eol.boundBy === 'first_use' ? 'de mise en service' : 'de fabrication';
    const known =
      eol.earliestAssumed === 'year'
        ? `Seule l'année ${of} est connue`
        : `Seuls le mois et l'année ${of} sont connus`;
    lines.push({ kind: 'cautious', text: `${known}${COLON} date calculée au plus prudent` });
  }

  return lines.slice(0, 3);
}
