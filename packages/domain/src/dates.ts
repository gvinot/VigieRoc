/**
 * Dates calendaires sans heure ni fuseau, au format ISO « AAAA-MM-JJ ».
 *
 * Les règles métier ne manipulent que des jours : une date limite, une échéance de contrôle,
 * une date de fabrication. Travailler sur des chaînes « AAAA-MM-JJ » évite tout décalage de fuseau
 * entre le téléphone, le navigateur et le serveur.
 */

declare const isoDateBrand: unique symbol;

/** Date calendaire « AAAA-MM-JJ », vérifiée. */
export type IsoDate = string & { readonly [isoDateBrand]: true };

/** Précision réelle d'une date saisie (phase C, manufactured_on_precision). */
export const DATE_PRECISIONS = ['day', 'month', 'year'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parts(value: string): [number, number, number] | undefined {
  const match = ISO_DATE.exec(value);
  if (!match) return undefined;
  const [, y, m, d] = match;
  return [Number(y), Number(m), Number(d)];
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Vrai si la chaîne est une date calendaire réelle au format « AAAA-MM-JJ ». */
export function isIsoDate(value: string): value is IsoDate {
  const p = parts(value);
  if (!p) return false;
  const [year, month, day] = p;
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Vérifie et type une date ; lève une erreur si elle n'existe pas (2026-02-30, 2026-1-5…). */
export function isoDate(value: string): IsoDate {
  if (!isIsoDate(value)) throw new RangeError(`Date invalide : « ${value} »`);
  return value;
}

function toDayNumber(date: IsoDate): number {
  const [y, m, d] = parts(date) ?? [0, 0, 0];
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

function fromDayNumber(dayNumber: number): IsoDate {
  return new Date(dayNumber * MS_PER_DAY).toISOString().slice(0, 10) as IsoDate;
}

/** Ajoute (ou retire) des jours. */
export function addDays(date: IsoDate, days: number): IsoDate {
  return fromDayNumber(toDayNumber(date) + days);
}

/**
 * Ajoute (ou retire) des mois. Si le jour n'existe pas dans le mois d'arrivée, on prend le dernier
 * jour de ce mois : la date la plus tôt, donc la plus prudente (31 janvier + 1 mois = 28 ou 29 février).
 */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = parts(date) ?? [0, 0, 0];
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const day = Math.min(d, daysInMonth(year, month));
  return isoDate(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  );
}

/** Nombre de jours de `from` à `to` : positif si `to` est après `from`. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** Négatif si a est avant b, zéro si égales, positif si a est après b. */
export function compareDates(a: IsoDate, b: IsoDate): number {
  return toDayNumber(a) - toDayNumber(b);
}

/** La plus tôt des dates, ou undefined pour une liste vide. */
export function earliest(dates: readonly IsoDate[]): IsoDate | undefined {
  let best: IsoDate | undefined;
  for (const date of dates) if (best === undefined || compareDates(date, best) < 0) best = date;
  return best;
}

/**
 * RM-32 : une date connue au mois ou à l'année près est ramenée au premier jour de la période,
 * l'hypothèse qui avance la date limite plutôt que de la retarder.
 */
export function earliestPossibleDate(date: IsoDate, precision: DatePrecision): IsoDate {
  const [y, m] = parts(date) ?? [0, 0, 0];
  const yyyy = String(y).padStart(4, '0');
  if (precision === 'year') return isoDate(`${yyyy}-01-01`);
  if (precision === 'month') return isoDate(`${yyyy}-${String(m).padStart(2, '0')}-01`);
  return date;
}
