/**
 * Le tri de l'inventaire (INV-01), demandé par le club le 05/12 : identifiant par défaut, site,
 * nom du matériel ou obsolescence la plus proche. Le nom passe avant l'obsolescence (audit du club
 * du 12/12), pour que les quatre puces tiennent sur deux lignes à 390 px. Il se combine avec les filtres ; le glissement
 * depuis l'inventaire suit la liste dans cet ordre (OPS-02, décision du 04/12).
 */
import type { AlertType } from './alerts';
import { compareDates, type IsoDate } from './dates';

export const INVENTORY_SORTS = ['code', 'site', 'name', 'end_of_life'] as const;
export type InventorySort = (typeof INVENTORY_SORTS)[number];

/** Ce que le tri lit d'une ligne de l'inventaire. */
export interface SortableEquipment {
  readonly code: string;
  readonly siteName: string;
  readonly modelName: string;
  /** La date limite connue ; absente si elle est indéterminée ou s'il n'y en a pas. */
  readonly endOfLifeOn?: IsoDate | undefined;
}

const byCode = (a: SortableEquipment, b: SortableEquipment) =>
  a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
const byText = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' });

/**
 * La comparaison de deux lignes pour un tri. À égalité, l'identifiant départage, pour que l'ordre
 * ne change pas d'une lecture à l'autre.
 *
 * - Identifiant : l'ordre des codes (D-24), celui de l'inventaire jusqu'ici.
 * - Site : [HYPOTHÈSE H79] le nom du site dans l'ordre alphabétique, comme la feuille Filtres.
 * - Obsolescence la plus proche : la date limite la plus tôt d'abord, sans date à la fin
 *   (date indéterminée ou sans date limite).
 * - Nom du matériel : [HYPOTHÈSE H79] le nom du modèle, celui de la ligne, dans l'ordre
 *   alphabétique, sans tenir compte des accents ni des majuscules.
 */
export function compareForSort(
  sort: InventorySort,
): (a: SortableEquipment, b: SortableEquipment) => number {
  switch (sort) {
    case 'code':
      return byCode;
    case 'site':
      return (a, b) => byText(a.siteName, b.siteName) || byCode(a, b);
    case 'name':
      return (a, b) => byText(a.modelName, b.modelName) || byCode(a, b);
    case 'end_of_life':
      return (a, b) => {
        if (a.endOfLifeOn === undefined || b.endOfLifeOn === undefined) {
          if (a.endOfLifeOn !== b.endOfLifeOn) return a.endOfLifeOn === undefined ? 1 : -1;
          return byCode(a, b);
        }
        return compareDates(a.endOfLifeOn, b.endOfLifeOn) || byCode(a, b);
      };
  }
}

/**
 * Les groupes de l'inventaire trié par obsolescence (demande du club du 05/12), dans l'ordre de la
 * liste : date limite dépassée, obsolescence N-1, obsolescence N-2, puis les autres. La date limite
 * la plus tôt d'abord les range déjà dans cet ordre : les alertes de RM-22 partent de cette date.
 */
export const OBSOLESCENCE_GROUPS = [
  'end_of_life_passed',
  'obsolescence_n1',
  'obsolescence_n2',
  'other',
] as const;
export type ObsolescenceGroup = (typeof OBSOLESCENCE_GROUPS)[number];

/**
 * Le groupe d'une ligne, lu dans ses alertes (`equipmentAlerts`) : une date limite dépassée, puis
 * N-1, puis N-2 ; sinon, les autres (date plus lointaine, indéterminée ou sans date limite).
 */
export function obsolescenceGroup(alerts: readonly AlertType[]): ObsolescenceGroup {
  return OBSOLESCENCE_GROUPS.find((g) => g !== 'other' && alerts.includes(g)) ?? 'other';
}

/** Les lignes dans l'ordre du tri, sans changer la liste reçue. */
export function sortInventory<T extends SortableEquipment>(
  rows: readonly T[],
  sort: InventorySort,
): T[] {
  return [...rows].sort(compareForSort(sort));
}
