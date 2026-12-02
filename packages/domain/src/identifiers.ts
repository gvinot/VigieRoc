/**
 * Identifiant interne et unité voisine.
 *
 * D-24 : l'identifiant est le code du type (3 lettres) suivi d'un numéro unique pour tout le parc,
 * par exemple BAU-00042. Il ne change jamais, même si le type change (RM-12). Le QR du club ne
 * contient que ce code.
 *
 * OPS-02 (validé le 29/11) : depuis la fiche rapide, on glisse vers l'unité voisine du même type.
 */

const CODE = /^([A-Z]{3})-(\d{5,})$/;
const LOOSE = /^([A-Z]{3})[\s-]*(\d{1,})$/;

export interface InternalCode {
  readonly typeCode: string;
  readonly number: number;
}

/** Lit un identifiant au format exact « BAU-00042 ». */
export function parseInternalCode(code: string): InternalCode | undefined {
  const match = CODE.exec(code);
  if (!match) return undefined;
  const [, typeCode, digits] = match;
  if (typeCode === undefined || digits === undefined) return undefined;
  return { typeCode, number: Number(digits) };
}

/** Écrit un identifiant : code du type et numéro sur au moins 5 chiffres. */
export function formatInternalCode(typeCode: string, number: number): string {
  if (!/^[A-Z]{3}$/.test(typeCode) || !Number.isInteger(number) || number < 1) {
    throw new RangeError(`Identifiant impossible : ${typeCode} ${String(number)}`);
  }
  return `${typeCode}-${String(number).padStart(5, '0')}`;
}

/**
 * Saisie manuelle du code (OPS-01) : accepte « bau 142 », « BAU142 » ou « BAU-00142 » et rend
 * « BAU-00142 ». Rend undefined si la saisie ne ressemble pas à un identifiant.
 */
export function normalizeTypedCode(input: string): string | undefined {
  const match = LOOSE.exec(input.trim().toUpperCase());
  if (!match) return undefined;
  const [, typeCode, digits] = match;
  if (typeCode === undefined || digits === undefined || Number(digits) < 1) return undefined;
  return formatInternalCode(typeCode, Number(digits));
}

/** Une unité candidate au glissement. */
export interface SeriesUnit {
  readonly id: string;
  readonly code: string;
  readonly siteId: string;
  readonly disposed: boolean;
}

export interface SeriesOptions {
  /** Site de l'équipement d'où part la série : il passe en premier. */
  readonly originSiteId: string;
  /** « Inclure les autres sites » : après le site d'origine, continuer sur les autres. */
  readonly includeOtherSites: boolean;
  /** « Tout voir » : montrer aussi les rebutés. */
  readonly showDisposed: boolean;
  /** Ordre des autres sites ; à défaut, l'ordre de leurs identifiants. */
  readonly siteOrder?: readonly string[];
}

export interface Neighbors {
  /** Glisser vers la droite (Q36). */
  readonly previous?: SeriesUnit;
  /** Glisser vers la gauche (Q36). */
  readonly next?: SeriesUnit;
  /** Sans l'option « Inclure les autres sites », il reste des unités de ce type ailleurs. */
  readonly otherSitesAvailable: boolean;
}

/**
 * OPS-02 : unités voisines dans la série.
 *
 * - Même code de type ; numéro immédiatement inférieur ou supérieur parmi les unités existantes.
 *   La numérotation étant unique pour tout le parc, BAU-00143 peut ne pas exister : la suivante
 *   est alors, par exemple, BAU-00150.
 * - Par défaut : le site d'origine, sans les rebutés (Q37, validé le 29/11).
 * - « Inclure les autres sites » : à la fin de la série du site, on continue sur les autres sites.
 * - « Tout voir » : les rebutés aussi.
 * - Au premier et au dernier de la série, le glissement s'arrête (pas de boucle).
 *
 * L'équipement courant peut être absent de la série (un rebuté ouvert par la recherche) : ses
 * voisins se calculent quand même, à sa place dans l'ordre.
 */
export function findNeighbors(
  current: SeriesUnit,
  units: readonly SeriesUnit[],
  options: SeriesOptions,
): Neighbors {
  const parsedCurrent = parseInternalCode(current.code);
  if (!parsedCurrent) throw new RangeError(`Identifiant invalide : ${current.code}`);

  const others = [...new Set(units.map((u) => u.siteId))]
    .filter((s) => s !== options.originSiteId)
    .sort((a, b) => {
      const order = options.siteOrder ?? [];
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== ib) return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib);
      return a < b ? -1 : a > b ? 1 : 0;
    });
  const siteRank = (siteId: string) =>
    siteId === options.originSiteId ? 0 : 1 + others.indexOf(siteId);

  const key = (u: SeriesUnit, number: number): [number, number] => [siteRank(u.siteId), number];
  const compare = (a: [number, number], b: [number, number]) => a[0] - b[0] || a[1] - b[1];

  const sameType = units.flatMap((u) => {
    const parsed = parseInternalCode(u.code);
    if (!parsed || parsed.typeCode !== parsedCurrent.typeCode || u.id === current.id) return [];
    if (u.disposed && !options.showDisposed) return [];
    return [{ unit: u, key: key(u, parsed.number) }];
  });

  const inSeries = sameType.filter(
    (x) => options.includeOtherSites || x.unit.siteId === options.originSiteId,
  );
  const here = key(current, parsedCurrent.number);

  let previous: (typeof inSeries)[number] | undefined;
  let next: (typeof inSeries)[number] | undefined;
  for (const x of inSeries) {
    const c = compare(x.key, here);
    if (c < 0 && (!previous || compare(x.key, previous.key) > 0)) previous = x;
    if (c > 0 && (!next || compare(x.key, next.key) < 0)) next = x;
  }

  const otherSitesAvailable =
    !options.includeOtherSites && sameType.some((x) => x.unit.siteId !== options.originSiteId);

  return {
    ...(previous ? { previous: previous.unit } : {}),
    ...(next ? { next: next.unit } : {}),
    otherSitesAvailable,
  };
}
