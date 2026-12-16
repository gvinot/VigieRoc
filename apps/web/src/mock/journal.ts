/**
 * Ce que dit chaque ligne de l'historique (OPS-12, onglet Historique de la maquette FicheComplete ;
 * [HYPOTHÈSE H106]) : une phrase par événement, composée par l'API à partir du journal et des
 * opérations qu'il lie (emprunt, contrôle, anomalie). Avant → après pour un changement d'état ou
 * de lieu, nature d’un contrôle, emprunteur et date de retour pour un emprunt. Le motif (RM-04),
 * le mode d’accès (R22) et le résultat d’un contrôle (H110) restent des champs à part.
 *
 * Aucune règle n'est recalculée ici : la phrase lit ce que l'opération a écrit.
 */
import type { EndOfLife, LabelState, LoanMode, PhysicalCondition, SafetyStatus } from '@app/domain';
import type { EventRow, InspectionRow } from '@app/fixtures';
import { formatDate, formatDateTime, formatFiscalYear, sentence } from '../format';
import {
  EVENT_TYPE_LABELS,
  INSPECTION_KIND_LABELS,
  LOAN_MODE_LABELS,
  PHYSICAL_CONDITION_LABELS,
  SAFETY_STATUS_LABELS,
} from '../labels';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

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
  batch: 'Création en quantité, n° de série à saisir.',
};

const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

const status = (v: unknown): string | undefined =>
  typeof v === 'string' && v in SAFETY_STATUS_LABELS
    ? SAFETY_STATUS_LABELS[v as SafetyStatus]
    : undefined;

const condition = (v: unknown): string | undefined =>
  typeof v === 'string' && v in PHYSICAL_CONDITION_LABELS
    ? PHYSICAL_CONDITION_LABELS[v as PhysicalCondition]
    : undefined;

/** « État physique : Bon état → Endommagé. », ou l'état seul s'il ne change pas. */
function conditionChange(v: unknown, qualifier?: string): string | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { from, to } = v as { from?: unknown; to?: unknown };
  const after = condition(to);
  if (!after) return undefined;
  const before = condition(from);
  const label = qualifier ? `État physique ${qualifier}` : 'État physique';
  return before && before !== after
    ? `${label}${COLON} ${before} → ${after}.`
    : `${label}${COLON} ${after}.`;
}

/** « 1 point coché », « 7 points cochés » : chaque mot s'accorde. */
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

/**
 * Demande du 06/12 ([VALIDÉ le 06/12], H110) : le résultat et la prochaine échéance quittent la
 * phrase, la ligne les montre à part (`inspectionOutcome`) ; le nombre de points conformes n'est
 * plus écrit. Restent la nature, quand ce n'est pas un contrôle périodique, et les points cochés
 * d'un coup par « Tout conforme » (décision du 05/12, [RISQUE] H85).
 */
function inspectionText(e: EventRow, ctx: JournalContext): string | undefined {
  const row = e.inspectionId ? ctx.inspection(e.inspectionId) : undefined;
  const kind = row?.kind ?? text(e.payload['kind']);
  const parts: string[] = [];
  if (kind && kind !== 'periodic' && kind in INSPECTION_KIND_LABELS) {
    parts.push(sentence(INSPECTION_KIND_LABELS[kind as keyof typeof INSPECTION_KIND_LABELS]));
  }
  if (row?.bulkCompliant && row.bulkCompliant.length > 0) {
    parts.push(`${plural(row.bulkCompliant.length, 'point coché')} d’un coup, « Tout conforme ».`);
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

const FIELD_TEXT: Readonly<Record<string, string>> = {
  manufacturedOn: 'Date de fabrication',
  firstUsedOn: 'Date de mise en service',
  purchasedOn: "Date d'achat",
};

/** RM-11 : pourquoi le n° de série manque, au journal. */
const SERIAL_MISSING_TEXT: Readonly<Record<string, string>> = {
  not_provided: 'non fourni',
  illegible: 'illisible',
  to_enter: 'à saisir',
};

/** Une date telle qu'elle a été saisie, à sa précision (RM-32) : 03/2019, ou l'année seule. */
function dateAtPrecision(date: string, precision: unknown): string {
  const shown = formatDate(date);
  if (precision === 'year') return shown.slice(6);
  if (precision === 'month') return shown.slice(3);
  return shown;
}

/**
 * Demande du 06/12 (H124) : une fiche complétée dit ce qui a été saisi, puis la date limite
 * avant → après. Décision du 16/12 : une modification dit chaque champ avant → après.
 */
function completionText(p: EventRow['payload']): string | undefined {
  const changes = p['changes'];
  if (!Array.isArray(changes) || changes.length === 0) return undefined;
  const parts = changes.flatMap((c: unknown) => {
    if (typeof c !== 'object' || c === null) return [];
    const change = c as {
      field?: unknown;
      from?: unknown;
      to?: unknown;
      precision?: unknown;
      fromPrecision?: unknown;
      fromMissing?: unknown;
      toMissing?: unknown;
    };
    // [PROPOSITION du 07/12] La modalité de l'équipement : la modalité effective avant et après.
    if (change.field === 'loanMode') {
      const mode = (v: unknown) =>
        typeof v === 'string' && v in LOAN_MODE_LABELS
          ? LOAN_MODE_LABELS[v as LoanMode]
          : undefined;
      const [from, to] = [mode(change.from), mode(change.to)];
      if (!from || !to) return [];
      const asModel = (c as { asModel?: unknown }).asModel === true ? ', comme le modèle' : '';
      return [`Modalité d'emprunt${COLON} ${from} → ${to}${asModel}.`];
    }
    // Décision du 16/12 : chaque champ modifié, avant et après ; l'historique ne s'écrase pas.
    const beforeAfter = (label: string, from: string | undefined, to: string | undefined) =>
      from ? `${label}${COLON} ${from} → ${to ?? 'aucun'}.` : `${label}${COLON} ${to ?? 'aucun'}.`;
    if (change.field === 'internalName') {
      return [beforeAfter('Nom interne', text(change.from), text(change.to))];
    }
    if (change.field === 'model') {
      return [beforeAfter('Modèle', text(change.from), text(change.to))];
    }
    if (change.field === 'serialNumber') {
      const missing = (v: unknown) => (typeof v === 'string' ? SERIAL_MISSING_TEXT[v] : undefined);
      return [
        beforeAfter(
          'N° de série',
          text(change.from) ?? missing(change.fromMissing),
          text(change.to) ?? missing(change.toMissing),
        ),
      ];
    }
    const label = typeof change.field === 'string' ? FIELD_TEXT[change.field] : undefined;
    const to = text(change.to);
    if (!label || !to) return [];
    const from = text(change.from);
    return [
      beforeAfter(
        label,
        from ? dateAtPrecision(from, change.fromPrecision) : undefined,
        dateAtPrecision(to, change.precision),
      ),
    ];
  });
  const eol = p['endOfLife'] as { from?: unknown; to?: unknown } | undefined;
  const from = endOfLifeText(eol?.from);
  const to = endOfLifeText(eol?.to);
  if (from && to && from !== to) parts.push(`Date limite${COLON} ${from} → ${to}.`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/** La phrase d'un événement ; undefined quand le libellé du type suffit. */
/** [VALIDÉ le 07/12] La nature d'une anomalie, au journal. */
const NATURE_TEXT: Readonly<Record<string, string>> = {
  damage: 'Dégât constaté.',
  event: 'Événement subi.',
  other: 'Autre nature (manquant, marquage, notice).',
};

/**
 * [VALIDÉ le 07/12] L'état physique retenu par une décision (P8) : confirmé tel que déclaré,
 * ou corrigé. `conditionCode` nomme l'équipement quand l'événement est celui d'un autre (l'ensemble
 * d'un composant).
 */
function decidedConditionText(p: EventRow['payload']): string | undefined {
  const v = p['decidedCondition'];
  if (typeof v !== 'object' || v === null) return undefined;
  const { from, to } = v as { from?: unknown; to?: unknown };
  const after = condition(to);
  if (!after) return undefined;
  const before = condition(from);
  const code = text(p['conditionCode']);
  const prefix = code ? `${code}${COLON} ` : '';
  return before && before !== after
    ? `${prefix}état physique corrigé${COLON} ${before} → ${after}.`
    : `${prefix}état physique confirmé${COLON} ${after}.`;
}

export function eventSummary(e: EventRow, ctx: JournalContext): string | undefined {
  const base = baseSummary(e, ctx);
  const decided = decidedConditionText(e.payload);
  if (!decided) return base;
  const sentenceCase = decided.charAt(0).toUpperCase() + decided.slice(1);
  return base ? `${base} ${sentenceCase}` : sentenceCase;
}

function baseSummary(e: EventRow, ctx: JournalContext): string | undefined {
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
      const nature = NATURE_TEXT[text(p['nature']) ?? ''];
      if (nature) parts.push(nature);
      const severity = text(p['severity']);
      if (severity === 'minor') parts.push('Gravité mineure.');
      if (severity === 'major') parts.push('Gravité majeure.');
      if (severity === 'critical') parts.push('Gravité critique.');
      // [VALIDÉ le 07/12] L'état physique déclaré par l'auteur de la ligne, s'il est noté.
      const condition = conditionChange(p['physicalCondition'], 'déclaré');
      if (condition) parts.push(condition);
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
      const dates = from && to ? `Date limite : ${from} → ${to}.` : undefined;
      // RM-34 (validé le 07/12) : la fin de vie levée fait passer le statut « à contrôler ».
      const safety = p['safetyStatus'] as { from?: unknown; to?: unknown } | undefined;
      const before = status(safety?.from);
      const after = status(safety?.to);
      const change = before && after ? `${before} → ${after}.` : undefined;
      return [dates, change].filter(Boolean).join(' ') || undefined;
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
      return completionText(p);
    case 'anomaly_closed': {
      // [PROPOSITION du 15/12] Q80 : rien n'est levé (RM-04).
      const kept = status(p['status']);
      return kept ? `L'équipement reste en service : ${kept}, inchangé.` : undefined;
    }
    case 'sent_to_maintenance':
    case 'declared_missing':
    case 'found':
      return undefined;
  }
}
