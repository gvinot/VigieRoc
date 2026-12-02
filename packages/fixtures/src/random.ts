/**
 * Hasard reproductible et identifiants uuid v7 (D-20) : le même jour donne le même jeu.
 */

/** Générateur pseudo-aléatoire mulberry32 : rapide, reproductible, suffisant pour une démo. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * uuid v7 (RFC 9562) : 48 bits d'horodatage en millisecondes, la version 7, la variante 10,
 * puis du hasard. Triés dans l'ordre de création, comme ceux de PostgreSQL 18.
 */
export function uuidv7(ms: number, random: () => number): string {
  const hex = (length: number) => {
    let s = '';
    for (let i = 0; i < length; i++) s += Math.floor(random() * 16).toString(16);
    return s;
  };
  const time = Math.max(0, Math.floor(ms)).toString(16).padStart(12, '0').slice(-12);
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}
