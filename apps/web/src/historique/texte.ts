/**
 * Les mots et les icônes de l'historique (OPS-12, onglet Historique de la maquette FicheComplete ;
 * [HYPOTHÈSE H106]). La phrase de chaque ligne vient de l'API (`summary`) ; l'écran y ajoute le
 * motif (RM-04) et « Non scannée » (R22), qui sont des champs de l'événement. Rien n'est recalculé.
 */
import type { EventDto } from '@app/contracts';
import type { EventType, Permission } from '@app/domain';
import {
  ArchiveArrowUp,
  ArchiveX,
  CalendarX,
  Check,
  ClipboardCheck,
  HandHelping,
  LinkIcon,
  MessageSquareWarning,
  Move,
  OctagonX,
  Pencil,
  Play,
  Plus,
  QrCode,
  Replace,
  RotateCcw,
  Scissors,
  SearchCheck,
  SearchX,
  Undo2,
  Unlink,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { anomalieHref } from '../anomalie/texte';
import { COLON, ITEM_RESULT_LABELS } from '../controle/texte';
import { formatDate, sentence } from '../format';

/**
 * Les familles d'événements, une puce chacune (demande du 06/12, [VALIDÉ le 06/12] ; regroupement
 * [HYPOTHÈSE H110]) : chacun des 24 types du journal est dans une seule famille. L'historique
 * propose « Tous », puis les familles présentes dans le journal de l'équipement, dans cet ordre.
 * [VALIDÉ le 07/12] « Dates » devient « Fiches », « Anomalies et décisions » devient « Anomalies ».
 */
export const FAMILLES_EVENEMENTS = [
  { id: 'controles', label: 'Contrôles', types: ['inspected'] },
  {
    id: 'anomalies',
    label: 'Anomalies',
    types: [
      'anomaly_reported',
      'immobilized',
      'returned_to_service',
      'sent_to_maintenance',
      'back_from_maintenance',
      'disposal_proposed',
      'disposal_approved',
      'disposal_cancelled',
      'anomaly_closed',
    ],
  },
  { id: 'emprunts', label: 'Emprunts', types: ['loaned', 'returned'] },
  { id: 'mouvements', label: 'Mouvements', types: ['moved', 'declared_missing', 'found'] },
  {
    id: 'composants',
    label: 'Composants',
    types: ['component_attached', 'component_detached', 'component_replaced'],
  },
  { id: 'etiquettes', label: 'Étiquettes', types: ['label_missing'] },
  {
    id: 'fiche',
    label: 'Fiches',
    types: ['created', 'updated', 'put_into_service', 'length_changed', 'end_of_life_recalculated'],
  },
  { id: 'corrections', label: 'Corrections', types: ['corrected'] },
] as const satisfies readonly {
  id: string;
  label: string;
  types: readonly EventType[];
}[];
export type FamilleEvenements = (typeof FAMILLES_EVENEMENTS)[number];
export type FiltreHistorique = 'tous' | FamilleEvenements['id'];

/** Les familles dont au moins un type est au journal de l'équipement (l'API donne les types). */
export function famillesPresentes(present: readonly EventType[]): FamilleEvenements[] {
  const types = new Set(present);
  return FAMILLES_EVENEMENTS.filter((f) => f.types.some((t: EventType) => types.has(t)));
}

/** La règle du journal, derrière le bouton i du titre (maquette FicheComplete, RM-07). */
export const JOURNAL_AJOUT_SEUL =
  'Le journal ne s’efface jamais : une erreur se corrige par un événement d’annulation.';

/**
 * La ligne de date d'un contrôle conforme : « (Prochain : 12/10/2026) » après la date (H110). La
 * prochaine échéance vient de l'API, qui la lit sur le contrôle.
 */
export const prochainControle = (e: EventDto): string | undefined =>
  e.inspectionOutcome?.nextDueOn
    ? `(Prochain${COLON} ${formatDate(e.inspectionOutcome.nextDueOn)})`
    : undefined;

/** Le résultat d'un contrôle, après son auteur : « Contrôle · A. Roux · Conforme » (H110). */
export const resultatControle = (e: EventDto): string | undefined =>
  e.inspectionOutcome ? ITEM_RESULT_LABELS[e.inspectionOutcome.result] : undefined;

/**
 * L'icône de chaque type (design system, Icones). Les sens déjà au tableau gardent leur icône
 * (Contrôler, Prêter, Enregistrer le retour, Signaler une anomalie, Immobilisé, Autorisé, Rebuté,
 * Date limite calculée, Modifier, Ajouter) ; les autres y sont ajoutés le 06/12.
 */
export const EVENT_ICONS: Readonly<Record<EventType, LucideIcon>> = {
  created: Plus,
  updated: Pencil,
  put_into_service: Play,
  inspected: ClipboardCheck,
  anomaly_reported: MessageSquareWarning,
  immobilized: OctagonX,
  returned_to_service: Check,
  loaned: HandHelping,
  returned: Undo2,
  moved: Move,
  component_attached: LinkIcon,
  component_detached: Unlink,
  component_replaced: Replace,
  length_changed: Scissors,
  sent_to_maintenance: Wrench,
  back_from_maintenance: Wrench,
  declared_missing: SearchX,
  found: SearchCheck,
  disposal_proposed: ArchiveX,
  disposal_approved: ArchiveX,
  disposal_cancelled: ArchiveArrowUp,
  end_of_life_recalculated: CalendarX,
  corrected: RotateCcw,
  label_missing: QrCode,
  anomaly_closed: Check,
};

/** L'auteur de la ligne : la personne, ou « Automatique » pour un recalcul (composant Verdict). */
export const auteur = (e: EventDto): string => e.actor?.displayName ?? 'Automatique';

/** Ce qui s'est passé, puis le motif (RM-04) et, après un glissement, « Non scannée » (R22). */
export function phrase(e: EventDto): string {
  return [
    e.summary,
    e.reason ? `Motif : ${sentence(e.reason)}` : undefined,
    e.accessMode && e.accessMode !== 'scan' ? 'Non scannée.' : undefined,
  ]
    .filter((x): x is string => x !== undefined)
    .join(' ');
}

export interface LienEvenement {
  readonly href: string;
  readonly label: string;
}

/**
 * L'objet d'une ligne, quand son écran existe : le contrôle, l'anomalie (avec une permission qui
 * l'ouvre, comme la file des anomalies), ou la sortie d'un emprunt officiel. Un emprunt perso n'a
 * pas d'écran.
 */
export function lienEvenement(
  e: EventDto,
  code: string,
  permissions: readonly Permission[],
): LienEvenement | undefined {
  const controle = e.inspectionId
    ? { href: `/equipement/${code}/controles/${e.inspectionId}`, label: 'Voir le contrôle' }
    : undefined;
  const anomalie =
    e.anomalyId &&
    (permissions.includes('inspection.record') || permissions.includes('disposal.propose'))
      ? { href: anomalieHref(e.anomalyId), label: 'Voir l’anomalie' }
      : undefined;
  const sortie = e.outingId
    ? { href: `/sorties/${e.outingId}`, label: 'Voir la sortie' }
    : undefined;
  if (e.eventType === 'inspected') return controle;
  if (e.eventType === 'loaned' || e.eventType === 'returned') return sortie ?? anomalie;
  return anomalie ?? controle ?? sortie;
}
