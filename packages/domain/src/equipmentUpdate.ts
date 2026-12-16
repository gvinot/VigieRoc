/**
 * Modifier l'équipement, quantité à la création et durée de vie d'un type créé sur téléphone
 * (décisions du 12/12, branche `f1/modifier-equipement`). Phase B : INV-03 « Création et
 * modification », section 11 « Quantité à la création », section 4 (RM-34).
 */
import type {
  EndOfLife,
  LifespanDurations,
  LifespanRule,
  LifespanSource,
  MissingData,
} from './lifespan';

/**
 * Décision du 12/12 (« Quantité à la création ») : sur téléphone, une quantité, 1 par défaut,
 * jusqu'à 50 ; chaque unité reçoit son code et son étiquette.
 */
export const CREATION_QUANTITY_MAX = 50;

export type CreationQuantityRefusal = 'not_integer' | 'below_one' | 'above_max';

/** La quantité à créer : un entier de 1 à 50. */
export function creationQuantityRefusal(quantity: number): CreationQuantityRefusal | undefined {
  if (!Number.isInteger(quantity)) return 'not_integer';
  if (quantity < 1) return 'below_one';
  if (quantity > CREATION_QUANTITY_MAX) return 'above_max';
  return undefined;
}

/** Ce que la règle lit d'un modèle pour en changer. */
export interface ModelForChange {
  readonly typeId: string;
  /** Un ensemble, comme la dégaine, se compose de composants rattachés (D-08). */
  readonly isSet: boolean;
}

export type ModelChangeRefusal = 'other_type' | 'set';

/**
 * [HYPOTHÈSE H216] Le modèle d'un équipement se corrige pour un autre modèle du même type :
 * l'identifiant porte le code du type et ne change jamais (D-24, RM-12). Un ensemble, ou un modèle
 * d'ensemble, garde le sien : sa composition se change sur ordinateur (H32).
 */
export function modelChangeRefusal(
  current: ModelForChange,
  next: ModelForChange,
): ModelChangeRefusal | undefined {
  if (current.isSet || next.isSet) return 'set';
  if (current.typeId !== next.typeId) return 'other_type';
  return undefined;
}

/** Ce qui situe un type pour ses règles de durée de vie. */
export interface TypeForLifespan {
  readonly typeId: string;
  readonly categoryId: string;
  /** Les modèles du type, et leur fabricant. */
  readonly models: readonly { readonly modelId: string; readonly manufacturerId: string }[];
}

/**
 * Les règles de durée de vie qui touchent un type, quelle que soit leur portée (RM-09) : la
 * sienne, celle d'un de ses fabricants pour ce type, d'un de ses modèles, ou de sa catégorie.
 * Toutes versions confondues : une règle passée compte aussi, elle dit qu'une règle existe.
 */
export function typeLifespanRules(
  rules: readonly LifespanRule[],
  type: TypeForLifespan,
): LifespanRule[] {
  return rules.filter((r) => {
    switch (r.scope.level) {
      case 'type':
        return r.scope.typeId === type.typeId;
      case 'manufacturer_type':
        return r.scope.typeId === type.typeId;
      case 'model': {
        const { modelId } = r.scope;
        return type.models.some((m) => m.modelId === modelId);
      }
      case 'category':
        return r.scope.categoryId === type.categoryId;
    }
  });
}

/**
 * [HYPOTHÈSE H217] « Donner une durée de vie » se propose sur la fiche d'un équipement dont la date
 * limite est inconnue faute de règle (RM-08), quand son type est un EPI qu'aucune règle ne touche :
 * c'est le cas d'un type créé sur téléphone (H117). Un type qui a une règle, même pour un autre
 * fabricant, se règle sur ordinateur (PAR-05).
 */
export function lifespanToChoose(input: {
  readonly isPpe: boolean;
  readonly typeHasRule: boolean;
  readonly endOfLife: EndOfLife;
}): boolean {
  const missing: readonly MissingData[] =
    input.endOfLife.kind === 'undetermined' ? input.endOfLife.missing : [];
  return input.isPpe && !input.typeHasRule && missing.includes('lifespan_rule');
}

/** La durée de vie qu'un type peut prêter : ses durées et leur source. */
export interface ReferenceLifespan {
  readonly source: LifespanSource;
  readonly durations: LifespanDurations | 'unlimited';
}

const sameDurations = (a: LifespanRule['durations'], b: LifespanRule['durations']) =>
  a === 'unlimited' || b === 'unlimited'
    ? a === b
    : a.fromManufactureMonths === b.fromManufactureMonths &&
      a.storageMonths === b.storageMonths &&
      a.fromFirstUseMonths === b.fromFirstUseMonths;

/**
 * [HYPOTHÈSE H217] « Comme un type existant » : un type EPI prête sa durée de vie quand toutes ses
 * règles valides ce jour-là, à toute portée propre au type (le type, un fabricant pour ce type, un
 * de ses modèles), disent la même chose, durées et source. Sinon, ses modèles n'ont pas tous la
 * même durée de vie : il n'est pas proposé. Les règles d'une catégorie ne comptent pas : elles ne
 * disent rien du type.
 */
export function referenceLifespan(
  rulesOfType: readonly LifespanRule[],
  validOn: (rule: LifespanRule) => boolean,
): ReferenceLifespan | undefined {
  const own = rulesOfType.filter((r) => r.scope.level !== 'category' && validOn(r));
  const first = own[0];
  if (!first) return undefined;
  const agree = own.every(
    (r) => r.source === first.source && sameDurations(r.durations, first.durations),
  );
  return agree ? { source: first.source, durations: first.durations } : undefined;
}

/**
 * [HYPOTHÈSE H217] La durée saisie d'après la notice : un nombre entier d'années, de 1 à 50.
 * [VALIDÉ le 16/12, Q99] Depuis la fabrication, depuis la première utilisation, ou les deux, comme
 * sur les notices (« 15 ans après la fabrication et 10 ans d'utilisation ») ; avec les deux, la
 * date limite est la plus proche (RM-08, `computeEndOfLife`). Le stockage avant usage, une portée
 * plus fine et les versions restent sur ordinateur (PAR-05).
 */
export const TYPE_LIFESPAN_MAX_YEARS = 50;

/** Les années lues sur la notice : l'une, l'autre ou les deux. */
export interface NoticeLifespanYears {
  readonly fromManufactureYears?: number | undefined;
  readonly fromFirstUseYears?: number | undefined;
}

export type TypeLifespanRefusal = 'not_ppe' | 'has_rule' | 'years_missing' | 'years_invalid';

const validYears = (years: number | undefined) =>
  years === undefined ||
  (Number.isInteger(years) && years >= 1 && years <= TYPE_LIFESPAN_MAX_YEARS);

export function typeLifespanRefusal(input: {
  readonly isPpe: boolean;
  readonly typeHasRule: boolean;
  /** Absente quand la durée vient d'un type existant. */
  readonly notice?: NoticeLifespanYears | undefined;
}): TypeLifespanRefusal | undefined {
  if (!input.isPpe) return 'not_ppe';
  if (input.typeHasRule) return 'has_rule';
  const { notice } = input;
  if (notice === undefined) return undefined;
  if (notice.fromManufactureYears === undefined && notice.fromFirstUseYears === undefined) {
    return 'years_missing';
  }
  if (!validYears(notice.fromManufactureYears) || !validYears(notice.fromFirstUseYears)) {
    return 'years_invalid';
  }
  return undefined;
}

/** Les durées de la règle écrite d'après la notice, en mois comme toute règle (phase C). */
export function noticeLifespanDurations(notice: NoticeLifespanYears): LifespanDurations {
  return {
    ...(notice.fromManufactureYears === undefined
      ? {}
      : { fromManufactureMonths: notice.fromManufactureYears * 12 }),
    ...(notice.fromFirstUseYears === undefined
      ? {}
      : { fromFirstUseMonths: notice.fromFirstUseYears * 12 }),
  };
}
