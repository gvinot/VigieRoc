/**
 * Une série de contrôles : la sélection de l'inventaire (INV-01, « Contrôler N »), le panier ou la
 * file des contrôles à faire (« Contrôler la file »), décision du 12/12.
 * [HYPOTHÈSE H30] Les équipements se contrôlent l'un après l'autre, dans l'ordre de la liste, avec
 * le même écran que depuis la file (P7) ; à la fin, on revient à l'écran d'où part la série.
 * Contrôler en file n'est jamais un contrôle groupé : chaque fiche a sa liste de contrôle, avec la
 * progression (« 3 sur 12 ») et « Passer » ([HYPOTHÈSE H208]).
 */
export interface ControleSerie {
  /** Les identifiants à contrôler, dans l'ordre de la liste. */
  readonly codes: readonly string[];
  /** L'écran d'où part la série, où l'on revient à la fin ou en s'arrêtant. */
  readonly returnTo: string;
  /** D'où vient la série : la sélection de l'inventaire si rien n'est dit. */
  readonly source?: SerieSource;
}

export type SerieSource = 'selection' | 'basket' | 'queue';

const SOURCES: readonly unknown[] = ['selection', 'basket', 'queue'] satisfies SerieSource[];

const isSource = (value: unknown): value is SerieSource => SOURCES.includes(value);

/** La série portée par la navigation, si elle est bien formée. */
export function readSerie(state: unknown): ControleSerie | undefined {
  if (typeof state !== 'object' || state === null || !('series' in state)) return undefined;
  const series = state.series;
  if (typeof series !== 'object' || series === null) return undefined;
  if (!('codes' in series) || !('returnTo' in series)) return undefined;
  const { codes, returnTo } = series;
  if (!Array.isArray(codes) || !codes.every((c) => typeof c === 'string')) return undefined;
  if (typeof returnTo !== 'string' || !returnTo.startsWith('/')) return undefined;
  const source = 'source' in series && isSource(series.source) ? series.source : undefined;
  return { codes, returnTo, ...(source ? { source } : {}) };
}

/** Ce qui reste après l'équipement en cours ; tout, s'il n'est pas dans la série. */
export function remainingAfter(series: ControleSerie, code: string): readonly string[] {
  const index = series.codes.indexOf(code);
  return index < 0 ? series.codes : series.codes.slice(index + 1);
}

/** La progression dans la série, « 3 sur 12 » ; rien si l'équipement n'en fait pas partie. */
export function progressText(series: ControleSerie, code: string): string | undefined {
  const index = series.codes.indexOf(code);
  if (index < 0) return undefined;
  return `${String(index + 1)} sur ${String(series.codes.length)}`;
}

/** Le bouton qui quitte la série : vers l'écran d'où elle part. */
export const RETURN_LABELS: Readonly<Record<SerieSource, string>> = {
  selection: "Retour à l'inventaire",
  basket: 'Retour au panier',
  queue: 'Retour à la file',
};
