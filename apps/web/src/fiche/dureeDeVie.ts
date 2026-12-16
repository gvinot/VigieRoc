/**
 * Décision du 16/12 ([HYPOTHÈSE H217]) : les mots de la durée de vie d'un type, telle que l'API la
 * donne (`referenceLifespan`), et la saisie de « Donner une durée de vie ». Rien n'est calculé
 * ici : les durées sont dites en clair, la date limite est celle que l'API renvoie.
 */
import type { EquipmentType, TypeLifespanCreate } from '@app/contracts';
import { typeLifespanRefusal, TYPE_LIFESPAN_MAX_YEARS } from '@app/domain';

type Durations = NonNullable<EquipmentType['referenceLifespan']>['durations'];

/** « 10 ans », « 18 mois », « 1 an ». */
function months(n: number): string {
  if (n % 12 !== 0) return `${String(n)} mois`;
  const years = n / 12;
  return `${String(years)} an${years > 1 ? 's' : ''}`;
}

/**
 * « 10 ans depuis la fabrication », « illimitée », ou chaque durée de la règle, la fabrication
 * d'abord : « 10 ans depuis la fabrication, 5 ans depuis la mise en service ».
 */
export function lifespanText(durations: Durations): string {
  if (durations === 'unlimited') return 'illimitée';
  return [
    durations.fromManufactureMonths !== undefined
      ? `${months(durations.fromManufactureMonths)} depuis la fabrication`
      : undefined,
    durations.storageMonths !== undefined
      ? `${months(durations.storageMonths)} de stockage avant usage`
      : undefined,
    durations.fromFirstUseMonths !== undefined
      ? `${months(durations.fromFirstUseMonths)} depuis la mise en service`
      : undefined,
  ]
    .filter(Boolean)
    .join(', ');
}

const YEARS_ERROR = `Écrivez un nombre entier d'années, de 1 à ${String(TYPE_LIFESPAN_MAX_YEARS)}.`;

/**
 * Le nombre d'années saisi, ou le message à dire sous le champ ; la règle est celle de l'API
 * (`typeLifespanRefusal`), qui vérifie de nouveau.
 */
export function parseYears(text: string): { years: number } | { error: string } {
  const value = text.trim();
  if (!/^\d+$/.test(value)) return { error: YEARS_ERROR };
  const years = Number(value);
  return typeLifespanRefusal({
    isPpe: true,
    typeHasRule: false,
    notice: { fromManufactureYears: years },
  }) === undefined
    ? { years }
    : { error: YEARS_ERROR };
}

/**
 * [VALIDÉ le 16/12, Q99] D'où compte la durée de la notice : la fabrication, la première
 * utilisation, ou les deux (« 15 ans après la fabrication et 10 ans d'utilisation »).
 */
export type LifespanCount = 'manufacture' | 'first_use' | 'both';

export interface LifespanDraft {
  readonly mode: 'like' | 'notice';
  readonly likeTypeId: string;
  readonly count: LifespanCount;
  readonly manufactureYears: string;
  readonly firstUseYears: string;
}

export const EMPTY_LIFESPAN: LifespanDraft = {
  mode: 'like',
  likeTypeId: '',
  count: 'manufacture',
  manufactureYears: '',
  firstUseYears: '',
};

export type LifespanField = 'likeTypeId' | 'manufactureYears' | 'firstUseYears';
export type LifespanErrors = Partial<Record<LifespanField, string>>;

/** Les messages qui restent quand des champs changent. */
export function withoutErrors(
  errors: LifespanErrors,
  touched: readonly LifespanField[],
): LifespanErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([k]) => !touched.includes(k as LifespanField)),
  );
}

/** Les champs d'années que montre le choix « depuis ». */
export function yearFields(count: LifespanCount): ('manufactureYears' | 'firstUseYears')[] {
  if (count === 'manufacture') return ['manufactureYears'];
  if (count === 'first_use') return ['firstUseYears'];
  return ['manufactureYears', 'firstUseYears'];
}

/**
 * Le corps à envoyer, ou les messages à dire sous les champs. `optional` : à la création d'un type
 * ([HYPOTHÈSE H221]), rien de saisi veut dire « pas de durée de vie pour l'instant » ; sur la
 * fiche, la durée est demandée.
 */
export function lifespanBody(
  draft: LifespanDraft,
  optional: boolean,
): { body: TypeLifespanCreate | undefined } | { errors: LifespanErrors } {
  if (draft.mode === 'like') {
    if (draft.likeTypeId) return { body: { likeTypeId: draft.likeTypeId } };
    return optional ? { body: undefined } : { errors: { likeTypeId: 'Choisissez un type.' } };
  }
  const fields = yearFields(draft.count);
  if (optional && fields.every((f) => draft[f].trim() === '')) return { body: undefined };
  const errors: LifespanErrors = {};
  const years: Partial<Record<'manufactureYears' | 'firstUseYears', number>> = {};
  for (const f of fields) {
    const parsed = parseYears(draft[f]);
    if ('error' in parsed) errors[f] = parsed.error;
    else years[f] = parsed.years;
  }
  if (Object.keys(errors).length > 0) return { errors };
  return {
    body: {
      source: 'manufacturer_notice',
      ...(years.manufactureYears === undefined
        ? {}
        : { fromManufactureYears: years.manufactureYears }),
      ...(years.firstUseYears === undefined ? {} : { fromFirstUseYears: years.firstUseYears }),
    },
  };
}
