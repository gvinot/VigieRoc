/**
 * TDB-01 : chaque indicateur ouvre la liste filtrée des équipements concernés (phase B, section 5).
 * L'adresse garde le site et la catégorie choisis sur l'accueil.
 */
import { describe, expect, it } from 'vitest';
import { indicatorHref, type Indicator } from './liens';

describe('indicatorHref', () => {
  it.each<[Indicator, string]>([
    ['inService', '/inventaire'],
    ['usable', '/inventaire?verdictFilter=usable'],
    ['notUsable', '/inventaire?verdictFilter=not_usable'],
    ['loanable', '/inventaire?verdictFilter=loanable'],
    ['onLoan', '/inventaire?availability=on_loan'],
    // Demande du 06/12 (H111) : sous le bloc « Quantités réservées ».
    ['reserved', '/inventaire?availability=reserved'],
    ['inspectionsSoon', '/inventaire?alert=inspection_soon'],
    ['openAnomalies', '/inventaire?alert=open_anomaly'],
    // N-1, N-2 et date limite dépassée ensemble, comme le total de la tuile.
    [
      'obsolescence',
      '/inventaire?alert=obsolescence_n1%2Cobsolescence_n2%2Cend_of_life_passed&sort=end_of_life',
    ],
    ['recordsIncomplete', '/inventaire?alert=record_incomplete'],
  ])('%s → %s', (indicator, href) => {
    expect(indicatorHref(indicator, {})).toBe(href);
  });

  it.each([
    [{ siteId: 's1' }, 'inService', '/inventaire?siteId=s1'],
    [
      { siteId: 's1', categoryId: 'c1' },
      'onLoan',
      '/inventaire?siteId=s1&categoryId=c1&availability=on_loan',
    ],
  ] as const)('avec le site et la catégorie de l’accueil %o, %s → %s', (scope, indicator, href) => {
    expect(indicatorHref(indicator, scope)).toBe(href);
  });
});
