import { describe, expect, it } from 'vitest';
import {
  findNeighbors,
  formatInternalCode,
  normalizeTypedCode,
  parseInternalCode,
  type SeriesOptions,
  type SeriesUnit,
} from './identifiers';

describe('D-24 : identifiant interne', () => {
  it('lit et écrit BAU-00042', () => {
    expect(parseInternalCode('BAU-00042')).toEqual({ typeCode: 'BAU', number: 42 });
    expect(formatInternalCode('BAU', 42)).toBe('BAU-00042');
    expect(formatInternalCode('DEG', 123456)).toBe('DEG-123456');
  });
  it.each(['bau-00042', 'BAU-42', 'BA-00042', 'BAU00042', ''])('refuse %s', (code) => {
    expect(parseInternalCode(code)).toBeUndefined();
  });
  it('refuse d’écrire un identifiant impossible', () => {
    expect(() => formatInternalCode('Bau', 1)).toThrow(RangeError);
    expect(() => formatInternalCode('BAU', 0)).toThrow(RangeError);
  });
  it.each([
    ['bau 142', 'BAU-00142'],
    ['BAU142', 'BAU-00142'],
    [' BAU-00142 ', 'BAU-00142'],
    ['cas-88', 'CAS-00088'],
  ])('saisie manuelle « %s » → %s', (input, code) => {
    expect(normalizeTypedCode(input)).toBe(code);
  });
  it.each(['142', 'BAU', 'BAU-0', 'BAUD-142', 'BAU-14A'])(
    'saisie manuelle « %s » refusée',
    (input) => {
      expect(normalizeTypedCode(input)).toBeUndefined();
    },
  );
});

describe('OPS-02 : unité voisine', () => {
  const lb = 'site-louis-blanc';
  const ap = 'site-aplemont';
  const unit = (code: string, siteId = lb, disposed = false): SeriesUnit => ({
    id: code,
    code,
    siteId,
    disposed,
  });
  const units = [
    unit('BAU-00140'),
    unit('BAU-00141'),
    unit('BAU-00142'),
    unit('BAU-00145', lb, true),
    unit('BAU-00150'),
    unit('BAU-00143', ap),
    unit('BAU-00160', ap),
    unit('CAS-00144'),
  ];
  const byDefault: SeriesOptions = {
    originSiteId: lb,
    includeOtherSites: false,
    showDisposed: false,
  };
  const at = (code: string, opts: Partial<SeriesOptions> = {}) => {
    const current = units.find((u) => u.code === code) ?? unit(code);
    const n = findNeighbors(current, units, { ...byDefault, ...opts });
    return { previous: n.previous?.code, next: n.next?.code, other: n.otherSitesAvailable };
  };

  it('par défaut : même type, même site, sans les rebutés ; le numéro suivant peut sauter', () => {
    expect(at('BAU-00142')).toEqual({ previous: 'BAU-00141', next: 'BAU-00150', other: true });
  });

  it('s’arrête au premier et au dernier de la série', () => {
    expect(at('BAU-00140')).toMatchObject({ previous: undefined, next: 'BAU-00141' });
    expect(at('BAU-00150')).toMatchObject({ previous: 'BAU-00142', next: undefined });
  });

  it('« Tout voir » montre aussi les rebutés', () => {
    expect(at('BAU-00142', { showDisposed: true })).toMatchObject({ next: 'BAU-00145' });
  });

  it('« Inclure les autres sites » : après Louis Blanc, continuer sur Aplemont', () => {
    expect(at('BAU-00150', { includeOtherSites: true })).toEqual({
      previous: 'BAU-00142',
      next: 'BAU-00143',
      other: false,
    });
    // Sur Aplemont, la série continue dans l'ordre des numéros, puis s'arrête.
    expect(at('BAU-00143', { includeOtherSites: true, originSiteId: lb })).toMatchObject({
      previous: 'BAU-00150',
      next: 'BAU-00160',
    });
  });

  it('signale qu’il reste des unités ailleurs seulement si c’est vrai', () => {
    expect(at('BAU-00143', { originSiteId: ap })).toEqual({
      previous: undefined,
      next: 'BAU-00160',
      other: true,
    });
    expect(at('CAS-00144')).toEqual({ previous: undefined, next: undefined, other: false });
  });

  it('suit l’ordre des sites demandé', () => {
    const third = 'site-troisieme';
    const all = [...units, unit('BAU-00100', third)];
    const n = findNeighbors(unit('BAU-00150'), all, {
      ...byDefault,
      includeOtherSites: true,
      siteOrder: [third, ap],
    });
    expect(n.next?.code).toBe('BAU-00100');
  });

  it('un rebuté ouvert par la recherche a quand même des voisins', () => {
    expect(at('BAU-00145')).toMatchObject({ previous: 'BAU-00142', next: 'BAU-00150' });
  });
});
