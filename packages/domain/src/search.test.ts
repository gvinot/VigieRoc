import { describe, expect, it } from 'vitest';
import { matchesSearch, searchKey } from './search';

describe('Q104 : la recherche ignore les accents et la casse (décision du 16/12)', () => {
  it.each([
    ['Sécurité', 'securite'],
    ['SÉCURITÉ', 'securite'],
    ['Corde à simple', 'corde a simple'],
    ['Mousqueton à vis', 'mousqueton a vis'],
    ['Cœur', 'coeur'],
    ['  Grigri  ', 'grigri'],
    ['BAU-00007', 'bau-00007'],
  ] as const)('« %s » se compare comme « %s »', (text, expected) => {
    expect(searchKey(text)).toBe(expected);
  });

  const fields = ['BAU-00007', 'Petzl Corax', 'Baudrier', 'Corde de sécurité'];
  it.each([
    ['securite', true],
    ['Sécurité', true],
    ['SECURITE', true],
    ['sécu', true],
    ['corax', true],
    ['bau-00007', true],
    ['', true],
    ['   ', true],
    ['grigri', false],
    ['securites', false],
  ] as const)('« %s » → %s', (query, expected) => {
    expect(matchesSearch(fields, query)).toBe(expected);
  });

  it('un champ absent ne trouve rien', () => {
    expect(matchesSearch([undefined, 'Casque'], 'casque')).toBe(true);
    expect(matchesSearch([undefined], 'casque')).toBe(false);
  });

  it('« oe » trouve « œ » et l’inverse (H229)', () => {
    expect(matchesSearch(['Nœud de huit'], 'noeud')).toBe(true);
    expect(matchesSearch(['Noeud de huit'], 'nœud')).toBe(true);
  });
});
