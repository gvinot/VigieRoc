import { describe, expect, it } from 'vitest';
import {
  findNeighbors,
  formatInternalCode,
  listNeighbors,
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

describe('OPS-02 : par défaut, l’emplacement de l’équipement scanné (décision du 04/12)', () => {
  const lb = 'site-louis-blanc';
  const ap = 'site-aplemont';
  const placard = 'loc-placard-sortie';
  const coffre = 'loc-coffre';
  const local = 'loc-local-materiel';
  const unit = (code: string, siteId: string, locationId?: string, disposed = false) => ({
    id: code,
    code,
    siteId,
    locationId,
    disposed,
  });
  // Aplemont : Coffre (10, 30, 50 rebuté), Local matériel (20, 40), sans emplacement (35).
  // Louis Blanc : Placard sortie (15), sans emplacement (25).
  const units: SeriesUnit[] = [
    unit('BAU-00010', ap, coffre),
    unit('BAU-00030', ap, coffre),
    unit('BAU-00050', ap, coffre, true),
    unit('BAU-00020', ap, local),
    unit('BAU-00040', ap, local),
    unit('BAU-00035', ap),
    unit('BAU-00015', lb, placard),
    unit('BAU-00025', lb),
    unit('CAS-00011', ap, coffre),
  ];
  const fromCoffre: SeriesOptions = {
    originSiteId: ap,
    originLocationId: coffre,
    includeOtherSites: false,
    showDisposed: false,
    siteOrder: [ap, lb],
  };
  const at = (code: string, opts: Partial<SeriesOptions> = {}) => {
    const current = units.find((u) => u.code === code) ?? unit(code, ap, coffre);
    const n = findNeighbors(current, units, { ...fromCoffre, ...opts });
    return {
      previous: n.previous?.code,
      next: n.next?.code,
      locations: n.otherLocationsAvailable,
      sites: n.otherSitesAvailable,
    };
  };

  it.each<[string, string, Partial<SeriesOptions>, ReturnType<typeof at>]>([
    // cas, unité, options, voisins et suites possibles
    [
      'par défaut : le Coffre seul, sans les rebutés',
      'BAU-00010',
      {},
      { previous: undefined, next: 'BAU-00030', locations: true, sites: true },
    ],
    [
      'fin du Coffre : le glissement s’arrête, les autres emplacements restent proposés',
      'BAU-00030',
      {},
      { previous: 'BAU-00010', next: undefined, locations: true, sites: true },
    ],
    [
      '« Tout voir » : le rebuté du Coffre aussi',
      'BAU-00030',
      { showDisposed: true },
      { previous: 'BAU-00010', next: 'BAU-00050', locations: true, sites: true },
    ],
    [
      'autres emplacements : après le Coffre, le reste d’Aplemont par numéro, sans emplacement compris',
      'BAU-00030',
      { includeOtherLocations: true },
      { previous: 'BAU-00010', next: 'BAU-00020', locations: false, sites: true },
    ],
    [
      'autres emplacements : dans le reste du site, l’ordre des numéros',
      'BAU-00035',
      { includeOtherLocations: true },
      { previous: 'BAU-00020', next: 'BAU-00040', locations: false, sites: true },
    ],
    [
      'fin du site : il reste Louis Blanc',
      'BAU-00040',
      { includeOtherLocations: true },
      { previous: 'BAU-00035', next: undefined, locations: false, sites: true },
    ],
    [
      'autres sites : le site d’origine passe en entier, puis Louis Blanc',
      'BAU-00040',
      { includeOtherSites: true },
      { previous: 'BAU-00035', next: 'BAU-00015', locations: false, sites: false },
    ],
    [
      'autres sites, depuis la fin du Coffre : le reste d’Aplemont d’abord',
      'BAU-00030',
      { includeOtherSites: true },
      { previous: 'BAU-00010', next: 'BAU-00020', locations: false, sites: false },
    ],
    [
      'sans emplacement : par défaut, le site entier, comme avant le 04/12',
      'BAU-00035',
      { originLocationId: undefined },
      { previous: 'BAU-00030', next: 'BAU-00040', locations: false, sites: true },
    ],
    [
      'Louis Blanc, Placard sortie : seul de son type à l’emplacement',
      'BAU-00015',
      { originSiteId: lb, originLocationId: placard },
      { previous: undefined, next: undefined, locations: true, sites: true },
    ],
  ])('%s', (_label, code, opts, expected) => {
    expect(at(code, opts)).toEqual(expected);
  });

  it('un autre type au même emplacement n’entre pas dans la série', () => {
    expect(at('CAS-00011')).toEqual({
      previous: undefined,
      next: undefined,
      locations: false,
      sites: false,
    });
  });
});

describe('OPS-02 : depuis l’inventaire, la liste filtrée (décision du 04/12)', () => {
  // Tous types confondus, dans l'ordre de la liste.
  const codes = ['BAU-00003', 'CAS-00027', 'BAU-00001', 'COR-00030'];
  it.each<[string, string, ReturnType<typeof listNeighbors>]>([
    ['le premier : pas de précédent', 'BAU-00003', { next: 'CAS-00027', position: 1, total: 4 }],
    [
      'au milieu : les voisins de la liste, d’un autre type',
      'CAS-00027',
      { previous: 'BAU-00003', next: 'BAU-00001', position: 2, total: 4 },
    ],
    ['le dernier : pas de suivant', 'COR-00030', { previous: 'BAU-00001', position: 4, total: 4 }],
    ['hors de la liste : pas de place, pas de voisin', 'BAU-00099', { total: 4 }],
  ])('%s', (_label, code, expected) => {
    expect(listNeighbors(codes, code)).toEqual(expected);
  });

  it('une liste d’un seul : « 1 sur 1 », sans voisin', () => {
    expect(listNeighbors(['BAU-00001'], 'BAU-00001')).toEqual({ position: 1, total: 1 });
  });
});
