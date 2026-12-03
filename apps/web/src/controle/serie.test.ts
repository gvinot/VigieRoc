/** La série de contrôles lancée depuis la sélection de l'inventaire ([HYPOTHÈSE H30]). */
import { describe, expect, it } from 'vitest';
import { readSerie, remainingAfter, type ControleSerie } from './serie';

describe('readSerie : la série portée par la navigation', () => {
  const ok: ControleSerie = { codes: ['BAU-00011', 'BAU-00015'], returnTo: '/inventaire?alert=x' };
  it.each<[string, unknown, ControleSerie | undefined]>([
    ['bien formée', { access: 'search', series: ok }, ok],
    ['absente', { access: 'search' }, undefined],
    ['sans état', null, undefined],
    ['codes invalides', { series: { codes: [1], returnTo: '/inventaire' } }, undefined],
    ['retour hors de l’application', { series: { codes: [], returnTo: 'https://x' } }, undefined],
    ['retour manquant', { series: { codes: ['BAU-00011'] } }, undefined],
  ])('%s', (_case, state, expected) => {
    expect(readSerie(state)).toEqual(expected);
  });
});

describe('remainingAfter : les contrôles qui restent', () => {
  const series: ControleSerie = { codes: ['A', 'B', 'C'], returnTo: '/inventaire' };
  it.each<[string, string[]]>([
    ['A', ['B', 'C']],
    ['B', ['C']],
    ['C', []],
    ['Z', ['A', 'B', 'C']],
  ])('après %s : %o', (code, rest) => {
    expect(remainingAfter(series, code)).toEqual(rest);
  });
});
