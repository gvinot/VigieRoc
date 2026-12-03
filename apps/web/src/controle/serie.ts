/**
 * Une série de contrôles lancée depuis la sélection de l'inventaire (INV-01, « Contrôler N »).
 * [HYPOTHÈSE H30] Les équipements cochés se contrôlent l'un après l'autre, dans l'ordre de la
 * liste, avec le même écran que depuis la file (P7) ; à la fin, on revient à l'inventaire filtré.
 */
export interface ControleSerie {
  /** Les identifiants cochés, dans l'ordre de la liste. */
  readonly codes: readonly string[];
  /** L'inventaire filtré d'où part la série. */
  readonly returnTo: string;
}

/** La série portée par la navigation, si elle est bien formée. */
export function readSerie(state: unknown): ControleSerie | undefined {
  if (typeof state !== 'object' || state === null || !('series' in state)) return undefined;
  const series = state.series;
  if (typeof series !== 'object' || series === null) return undefined;
  if (!('codes' in series) || !('returnTo' in series)) return undefined;
  const { codes, returnTo } = series;
  if (!Array.isArray(codes) || !codes.every((c) => typeof c === 'string')) return undefined;
  if (typeof returnTo !== 'string' || !returnTo.startsWith('/')) return undefined;
  return { codes, returnTo };
}

/** Ce qui reste après l'équipement en cours ; tout, s'il n'est pas dans la série. */
export function remainingAfter(series: ControleSerie, code: string): readonly string[] {
  const index = series.codes.indexOf(code);
  return index < 0 ? series.codes : series.codes.slice(index + 1);
}
