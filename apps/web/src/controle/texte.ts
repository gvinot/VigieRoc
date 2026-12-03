/**
 * Les mots du contrôle (P7) : réponses d'un point, état physique, file des contrôles à faire. Les
 * libellés viennent des maquettes OPS-07 et OPS-11, et du glossaire (phase B, section 1).
 */
import type { InspectionDueItem } from '@app/contracts';
import type { InspectionItemResult, PhysicalCondition } from '@app/domain';
import { formatDate } from '../format';

/** Espace insécable, dans les guillemets et avant les deux-points (design system, Rédaction). */
export const NBSP = String.fromCharCode(0xa0);
export const COLON = `${NBSP}:`;

/** Les trois réponses d'un point, dans l'ordre de la grille (maquette OPS-07). */
export const ITEM_RESULT_LABELS: Readonly<Record<InspectionItemResult, string>> = {
  compliant: 'Conforme',
  watch: 'À surveiller',
  non_compliant: 'Non conforme',
};

/** L'état physique en puces, comme la maquette OPS-07 et le glossaire : « Bon », pas « Bon état ». */
export const PHYSICAL_CONDITION_CHOICES: Readonly<Record<PhysicalCondition, string>> = {
  new: 'Neuf',
  good: 'Bon',
  worn: 'Usé',
  damaged: 'Endommagé',
  unusable: "Hors d'usage",
};

/** « 1 point », « 2 points ». */
export const countPoints = (n: number) => `${String(n)} point${n > 1 ? 's' : ''}`;

/** Pourquoi l'équipement est dans la file des contrôles à faire. */
export function dueText(item: InspectionDueItem): string {
  const why = ((): string => {
    switch (item.cause) {
      case 'inspection_overdue':
        return `Échéance du ${formatDate(item.dueOn ?? '')} dépassée`;
      case 'commissioning':
        return 'Contrôle de mise en service';
      case 'inspection_missing':
        return 'Aucun contrôle enregistré';
      case 'recorded':
        return 'Contrôle demandé';
      case 'after_repair':
        return 'Contrôle après réparation';
    }
  })();
  // Q22 : le contrôle sera refusé tant que la liste de points du type manque.
  return item.checklistAvailable ? why : `${why} · liste de points à venir (Q22)`;
}
