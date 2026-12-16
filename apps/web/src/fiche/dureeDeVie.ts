/**
 * Décision du 16/12 ([HYPOTHÈSE H217]) : les mots de la durée de vie d'un type, telle que l'API la
 * donne (`referenceLifespan`). Rien n'est calculé ici : les durées sont dites en clair.
 */
import type { EquipmentType } from '@app/contracts';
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
  return typeLifespanRefusal({ isPpe: true, typeHasRule: false, years }) === undefined
    ? { years }
    : { error: YEARS_ERROR };
}
