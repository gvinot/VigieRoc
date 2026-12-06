/**
 * Création d'un équipement (INV-03, P9 pour la suite) : identifiant (D-24), n° de série (RM-11),
 * statut de départ (RM-26), date de fabrication au mois près (RM-32) et mise en service.
 */
import {
  compareDates,
  earliestPossibleDate,
  isoDate,
  type DatePrecision,
  type IsoDate,
} from './dates';
import { formatInternalCode, parseInternalCode } from './identifiers';
import type { FirstUseStatus, SafetyStatus } from './statuses';

/**
 * D-24 : code du type et numéro unique pour tout le parc. Le nouveau numéro suit le plus grand
 * déjà attribué, rebutés compris : un numéro ne sert jamais deux fois.
 */
export function nextInternalCode(typeCode: string, existingCodes: readonly string[]): string {
  const highest = existingCodes.reduce(
    (max, code) => Math.max(max, parseInternalCode(code)?.number ?? 0),
    0,
  );
  return formatInternalCode(typeCode, highest + 1);
}

/** Un équipement du parc, vu pour RM-11. */
export interface SerialHolder {
  readonly code: string;
  readonly manufacturerId: string;
  readonly serialNumber?: string | undefined;
}

/**
 * RM-11 : le n° de série est unique par fabricant s'il est renseigné. Rend l'équipement qui le
 * porte déjà. Un n° absent n'a pas de contrôle de doublon (phase C, valeurs inconnues).
 */
export function serialDuplicate(
  serialNumber: string,
  manufacturerId: string,
  equipment: readonly SerialHolder[],
): SerialHolder | undefined {
  const serial = serialNumber.trim();
  if (serial === '') return undefined;
  return equipment.find(
    (e) => e.manufacturerId === manufacturerId && e.serialNumber?.trim() === serial,
  );
}

/**
 * RM-26 : un équipement créé démarre « à contrôler », jusqu'à son contrôle de mise en service.
 * H6 : un type sans modèle de contrôle n'en a pas ; il démarre autorisé. [PROPOSITION de Guillaume
 * du 06/12, H118] Sauf un type EPI sans liste (`ppeChecklistMissing`) : il ne démarre jamais
 * autorisé sans contrôle, et attend sa liste puis son contrôle de mise en service.
 */
export function initialSafetyStatus(
  inspectionRequired: boolean,
  checklistMissing = false,
): SafetyStatus {
  return inspectionRequired || checklistMissing ? 'to_inspect' : 'authorized';
}

/** Ce que la règle lit d'un type pour savoir s'il lui manque une liste de contrôle. */
export interface ChecklistOfType {
  readonly isPpe: boolean;
  /** Le type a son modèle de contrôle. */
  readonly hasChecklist: boolean;
  /**
   * Le type est contrôlé avec son ensemble : un point d'une liste vise ce type de composant,
   * comme le mousqueton et la sangle de la dégaine (P7, étape 5, H27).
   */
  readonly checkedWithSet: boolean;
}

/**
 * [PROPOSITION de Guillaume du 06/12, H118] Un type EPI sans liste de contrôle, qui n'est pas
 * contrôlé avec un ensemble, met ses équipements « à compléter » : ils ne sont pas utilisables
 * tant que le type n'a pas de liste. H6 (types non EPI sans modèle de contrôle) ne change pas.
 */
export function ppeChecklistMissing(type: ChecklistOfType): boolean {
  return type.isPpe && !type.hasChecklist && !type.checkedWithSet;
}

/** Pourquoi un code de type est refusé. */
export type TypeCodeRefusal = 'invalid' | 'duplicate';

/**
 * D-24 et décision du club du 06/12 (INV-03) : le code d'un type, choisi à sa création, fait trois
 * lettres majuscules et n'appartient à aucun autre type, même rebuté. Immuable ensuite : il est
 * dans l'identifiant de chaque équipement.
 */
export function typeCodeRefusal(
  code: string,
  existingCodes: readonly string[],
): TypeCodeRefusal | undefined {
  if (!/^[A-Z]{3}$/.test(code)) return 'invalid';
  return existingCodes.includes(code) ? 'duplicate' : undefined;
}

/**
 * RM-32 : une date de fabrication connue au mois près s'enregistre au premier jour du mois, avec
 * la précision « mois » ; la date limite part de là, au plus prudent.
 */
export function monthDate(year: number, month: number): IsoDate {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new RangeError(`Année impossible : ${String(year)}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Mois impossible : ${String(month)}`);
  }
  return isoDate(`${String(year)}-${String(month).padStart(2, '0')}-01`);
}

/**
 * Mise en service : vide, l'équipement n'a jamais servi et la date se fixe au premier prêt
 * (glossaire, P5) ; renseignée, il est en service depuis ce jour. Décision du 05/12 : elle se
 * saisit au mois et à l'année ; sa précision est gardée avec elle, comme celle de la fabrication
 * (RM-32), et la date limite part du premier jour du mois.
 */
export function firstUseOnCreation(
  firstUsedOn: IsoDate | undefined,
  precision: DatePrecision = 'day',
): {
  readonly firstUseStatus: FirstUseStatus;
  readonly firstUsedOn?: IsoDate;
  readonly firstUsedOnPrecision?: DatePrecision;
} {
  return firstUsedOn === undefined
    ? { firstUseStatus: 'never_used' }
    : {
        firstUseStatus: 'in_service',
        firstUsedOn: earliestPossibleDate(firstUsedOn, precision),
        firstUsedOnPrecision: precision,
      };
}

export interface CreationDates {
  readonly manufacturedOn?: IsoDate | undefined;
  readonly manufacturedOnPrecision?: DatePrecision | undefined;
  readonly firstUsedOn?: IsoDate | undefined;
  /** Au mois près depuis le 05/12 : le mois en cours est accepté (RM-32, H31). */
  readonly firstUsedOnPrecision?: DatePrecision | undefined;
  readonly purchasedOn?: IsoDate | undefined;
}

export type CreationDateRefusal =
  'manufactured_in_future' | 'first_use_in_future' | 'purchased_in_future';

/**
 * [HYPOTHÈSE H31] Comme à l'import (lignes bloquées, validé le 03/12), une date dans le futur est
 * refusée. Une date au mois près compte depuis le premier jour du mois (RM-32).
 */
export function creationDateRefusal(
  dates: CreationDates,
  today: IsoDate,
): CreationDateRefusal | undefined {
  const future = (date: IsoDate | undefined, precision: DatePrecision = 'day') =>
    date !== undefined && compareDates(earliestPossibleDate(date, precision), today) > 0;
  if (future(dates.manufacturedOn, dates.manufacturedOnPrecision)) return 'manufactured_in_future';
  if (future(dates.firstUsedOn, dates.firstUsedOnPrecision)) return 'first_use_in_future';
  if (future(dates.purchasedOn)) return 'purchased_in_future';
  return undefined;
}
