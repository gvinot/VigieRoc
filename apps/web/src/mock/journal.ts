/**
 * Ce que dit chaque ligne de l'historique (OPS-12, onglet Historique de la maquette FicheComplete ;
 * [HYPOTHÈSE H106]) : une phrase par événement, composée par l'API à partir du journal et des
 * opérations qu'il lie (emprunt, contrôle, anomalie). Avant → après pour un changement d'état ou
 * de lieu, prochaine échéance pour un contrôle, emprunteur et date de retour pour un emprunt.
 * Le motif (RM-04) et le mode d'accès (R22) restent des champs à part : l'écran les ajoute.
 *
 * Aucune règle n'est recalculée ici : la phrase lit ce que l'opération a écrit.
 */
import type { EndOfLife, LabelState, SafetyStatus } from '@app/domain';
import type { EventRow, InspectionRow } from '@app/fixtures';
import { formatDate, formatDateTime, formatFiscalYear, sentence } from '../format';
import { EVENT_TYPE_LABELS, INSPECTION_KIND_LABELS, SAFETY_STATUS_LABELS } from '../labels';

/** Ce que la phrase lit autour de l'événement : l'API simulée le fournit. */
export interface JournalContext {
  /** L'emprunt lié : sa nature, sa sortie, sa date de retour et, avec borrower.read, l'emprunteur. */
  loan(id: string):
    | {
        readonly kind: 'personal' | 'official_outing';
        readonly outingTitle?: string;
        readonly dueOn?: string;
        readonly borrowerName?: string;
      }
    | undefined;
  inspection(id: string): InspectionRow | undefined;
  /** « Aplemont · Coffre », ou le site seul. */
  place(siteId: string, locationId: string | undefined): string;
  /** Un problème signalé au retour de cet équipement, pour cet emprunt (P6). */
  problemOnReturn(loanId: string, equipmentId: string): boolean;
  /** Un autre événement du journal, pour la correction qui l'annule (RM-07). */
  event(id: string): EventRow | undefined;
}

const LABEL_STATE_TEXT: Readonly<Record<LabelState, string>> = {
  unlabeled: 'sans étiquette',
  printed: 'imprimée',
  confirmed: 'confirmée',
};

const SOURCE_TEXT: Readonly<Record<string, string>> = {
  import: 'Import du registre du club.',
  purchase: 'Achat de matériel neuf.',
  unit: "Création à l'unité.",
};

const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

const status = (v: unknown): string | undefined =>
  typeof v === 'string' && v in SAFETY_STATUS_LABELS
    ? SAFETY_STATUS_LABELS[v as SafetyStatus]
    : undefined;

/** « 1 point conforme », « 11 points conformes » : chaque mot s'accorde. */
const plural = (n: number, words: string) =>
  `${String(n)} ${words
    .split(' ')
    .map((w) => `${w}${n > 1 ? 's' : ''}`)
    .join(' ')}`;

function endOfLifeText(v: unknown): string | undefined {
  if (typeof v !== 'object' || v === null || !('kind' in v)) return undefined;
  const eol = v as EndOfLife;
  switch (eol.kind) {
    case 'known':
      return formatDate(eol.date);
    case 'undetermined':
      return 'indéterminée';
    case 'none':
      return 'aucune';
  }
}

function placeOf(v: unknown, ctx: JournalContext): string | undefined {
  if (typeof v !== 'object' || v === null || !('siteId' in v)) return undefined;
  const p = v as { siteId: string; locationId?: string };
  return ctx.place(p.siteId, p.locationId);
}

/** « Conforme. Prochaine échéance le 12/10/2026. 7 points conformes. » */
function inspectionText(e: EventRow, ctx: JournalContext): string | undefined {
  const row = e.inspectionId ? ctx.inspection(e.inspectionId) : undefined;
  const kind = row?.kind ?? text(e.payload['kind']);
  const result = row?.result ?? text(e.payload['result']);
  const nextDueOn = row?.nextDueOn ?? text(e.payload['nextDueOn']);
  const parts: string[] = [];
  if (kind && kind !== 'periodic' && kind in INSPECTION_KIND_LABELS) {
    parts.push(sentence(INSPECTION_KIND_LABELS[kind as keyof typeof INSPECTION_KIND_LABELS]));
  }
  if (result === 'compliant') {
    parts.push('Conforme.');
    if (nextDueOn) parts.push(`Prochaine échéance le ${formatDate(nextDueOn)}.`);
  } else if (result === 'non_compliant') {
    parts.push('Non conforme.');
  }
  if (row) {
    const count = (r: string) => row.results.filter((p) => p.result === r).length;
    const counts = [
      count('compliant') > 0 && plural(count('compliant'), 'point conforme'),
      count('watch') > 0 && `${plural(count('watch'), 'point')} à surveiller`,
      count('non_compliant') > 0 &&
        (count('non_compliant') > 1
          ? `${String(count('non_compliant'))} points non conformes`
          : '1 point non conforme'),
    ].filter((c): c is string => typeof c === 'string');
    if (counts.length > 0) parts.push(sentence(counts.join(', ')));
    // Décision du 05/12 : les points cochés d'un coup se lisent au journal ([RISQUE] H85).
    if (row.bulkCompliant && row.bulkCompliant.length > 0) {
      parts.push(
        `${plural(row.bulkCompliant.length, 'point coché')} d’un coup, « Tout conforme ».`,
      );
    }
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/** La phrase d'un événement ; undefined quand le libellé du type suffit. */
export function eventSummary(e: EventRow, ctx: JournalContext): string | undefined {
  const p = e.payload;
  const loan = e.loanId ? ctx.loan(e.loanId) : undefined;
  const outing = loan?.outingTitle ? `sortie « ${loan.outingTitle} »` : undefined;
  switch (e.eventType) {
    case 'created': {
      const parts = [SOURCE_TEXT[text(p['source']) ?? '']];
      const setCode = text(p['setCode']);
      if (setCode) parts.push(`Composant de ${setCode}.`);
      const last = text(p['lastKnownInspectionOn']);
      if (last) parts.push(`Dernier contrôle connu le ${formatDate(last)}.`);
      const joined = parts.filter(Boolean).join(' ');
      return joined || undefined;
    }
    case 'put_into_service':
      return loan ? 'Première utilisation, à son premier emprunt.' : undefined;
    case 'inspected':
      return inspectionText(e, ctx);
    case 'anomaly_reported': {
      const parts: string[] = [];
      const description = text(p['description']);
      if (description) parts.push(sentence(description));
      const severity = text(p['severity']);
      if (severity === 'minor') parts.push('Gravité mineure.');
      if (severity === 'major') parts.push('Gravité majeure.');
      if (severity === 'critical') parts.push('Gravité critique.');
      if (e.loanId) parts.push('Signalée au retour.');
      return parts.length > 0 ? parts.join(' ') : undefined;
    }
    case 'immobilized': {
      const setCode = text(p['setCode']);
      return setCode ? `Avec son ensemble ${setCode}.` : undefined;
    }
    case 'returned_to_service': {
      const from = status(p['from']);
      return from ? `${from} → Autorisé.` : undefined;
    }
    case 'loaned': {
      if (!loan) return undefined;
      const who = [
        loan.borrowerName,
        outing ?? 'sortie perso',
        loan.dueOn ? `retour prévu le ${formatDate(loan.dueOn)}` : 'sans date de retour',
      ].filter((x): x is string => x !== undefined);
      const first = who.join(', ');
      const parts = [sentence(first.charAt(0).toUpperCase() + first.slice(1))];
      const missing = p['participationMissing'];
      if (typeof missing === 'object' && missing !== null && 'fiscalYear' in missing) {
        const year = missing.fiscalYear;
        if (typeof year === 'number') {
          parts.push(`Participation de l'exercice ${formatFiscalYear(year)} manquante.`);
        }
      }
      return parts.join(' ');
    }
    case 'returned': {
      const how =
        e.loanId && ctx.problemOnReturn(e.loanId, e.equipmentId)
          ? 'Rendu avec un problème signalé.'
          : 'Rendu sans remarque.';
      const from = outing
        ? `Emprunt de la ${outing}.`
        : loan?.borrowerName
          ? `Emprunt de ${loan.borrowerName}.`
          : undefined;
      return from ? `${how} ${from}` : how;
    }
    case 'moved': {
      const from = placeOf(p['from'], ctx);
      const to = placeOf(p['to'], ctx);
      return from && to ? `${from} → ${to}.` : undefined;
    }
    case 'component_attached': {
      const setCode = text(p['setCode']);
      return setCode ? `Rattaché à ${setCode}.` : undefined;
    }
    case 'component_detached': {
      const setCode = text(p['setCode']);
      return setCode ? `Détaché de ${setCode}.` : undefined;
    }
    case 'component_replaced': {
      const removed = text(p['removedCode']);
      const added = text(p['addedCode']);
      if (!removed || !added) return undefined;
      const outcome = text(p['removedOutcome']);
      const after =
        outcome === 'disposal'
          ? ` ${removed} est proposé au rebut.`
          : outcome === 'reassigned'
            ? ` ${removed} reste au parc, à réaffecter.`
            : '';
      return `${removed} remplacé par ${added}.${after}`;
    }
    case 'length_changed': {
      const { fromM, toM } = p;
      return typeof fromM === 'number' && typeof toM === 'number'
        ? `${String(fromM)} m → ${String(toM)} m.`
        : undefined;
    }
    case 'back_from_maintenance': {
      const from = status(p['from']);
      const to = status(p['to']);
      return from && to ? `${from} → ${to}.` : 'De nouveau disponible.';
    }
    case 'disposal_proposed':
      return 'Un administrateur doit valider le rebut.';
    case 'disposal_approved': {
      const from = status(p['from']);
      return from ? `${from} → Rebuté.` : 'Rebuté.';
    }
    case 'disposal_cancelled': {
      if (p['outcome'] === 'refused') return 'Rebut refusé par un administrateur.';
      const to = status(p['to']);
      return to ? `Rebut annulé : Rebuté → ${to}.` : undefined;
    }
    case 'end_of_life_recalculated': {
      const from = endOfLifeText(p['from']);
      const to = endOfLifeText(p['to']);
      return from && to ? `Date limite : ${from} → ${to}.` : undefined;
    }
    case 'corrected': {
      const target = e.correctsEventId ? ctx.event(e.correctsEventId) : undefined;
      return target
        ? `Annule « ${EVENT_TYPE_LABELS[target.eventType]} » du ${formatDateTime(target.occurredAt)}.`
        : undefined;
    }
    case 'label_missing': {
      const from = text(p['from']);
      const state = from && from in LABEL_STATE_TEXT ? LABEL_STATE_TEXT[from as LabelState] : '';
      return state
        ? `Étiquette ${state} notée manquante : l'équipement revient dans « À étiqueter ».`
        : "L'équipement revient dans « À étiqueter ».";
    }
    case 'updated':
    case 'sent_to_maintenance':
    case 'declared_missing':
    case 'found':
      return undefined;
  }
}
