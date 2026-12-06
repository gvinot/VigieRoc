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
import { sentence } from '../format';

/** Les puces de la maquette : un seul choix à la fois. */
export const FILTRES_HISTORIQUE = [
  { id: 'tous', label: 'Tous les événements', types: undefined },
  { id: 'controles', label: 'Contrôles', types: ['inspected'] },
  { id: 'emprunts', label: 'Emprunts', types: ['loaned', 'returned'] },
  { id: 'corrections', label: 'Corrections', types: ['corrected'] },
] as const satisfies readonly {
  id: string;
  label: string;
  types: readonly EventType[] | undefined;
}[];
export type FiltreHistorique = (typeof FILTRES_HISTORIQUE)[number]['id'];

/** La phrase sous les puces (maquette FicheComplete, RM-07). */
export const JOURNAL_AJOUT_SEUL =
  'Le journal ne s’efface jamais : une erreur se corrige par un événement d’annulation.';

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
