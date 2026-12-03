/**
 * TDB-01 : chaque indicateur ouvre la liste filtrée des équipements concernés (phase B, section 5).
 * L'adresse garde le site et la catégorie choisis sur l'accueil.
 */
import { describe, expect, it } from 'vitest';
import { indicatorHref, type Indicator } from './liens';

const obsolescence = { n1: 9, n2: 14, passed: 2, total: 25 };

describe('indicatorHref', () => {
  it.each<[Indicator, string]>([
    ['inService', '/inventaire'],
    ['usable', '/inventaire?verdictFilter=usable'],
    ['notUsable', '/inventaire?verdictFilter=not_usable'],
    ['loanable', '/inventaire?verdictFilter=loanable'],
    ['onLoan', '/inventaire?availability=on_loan'],
    ['reserved', '/inventaire?availability=reserved'],
    ['inspectionsSoon', '/inventaire?alert=inspection_soon'],
    ['openAnomalies', '/inventaire?alert=open_anomaly'],
    ['obsolescence', '/inventaire?alert=obsolescence_n1'],
    ['recordsIncomplete', '/inventaire?alert=record_incomplete'],
  ])('%s → %s', (indicator, href) => {
    expect(indicatorHref(indicator, {}, obsolescence)).toBe(href);
  });

  it.each([
    [{ n1: 9, n2: 14, passed: 2, total: 25 }, 'obsolescence_n1'],
    // [HYPOTHÈSE H29] Sans N-1, la tuile ouvre N-2.
    [{ n1: 0, n2: 14, passed: 0, total: 14 }, 'obsolescence_n2'],
    [{ n1: 0, n2: 0, passed: 0, total: 0 }, 'obsolescence_n1'],
  ])('Obsolescence %o → %s', (counts, alert) => {
    expect(indicatorHref('obsolescence', {}, counts)).toBe(`/inventaire?alert=${alert}`);
  });

  it.each([
    [{ siteId: 's1' }, 'inService', '/inventaire?siteId=s1'],
    [
      { siteId: 's1', categoryId: 'c1' },
      'onLoan',
      '/inventaire?siteId=s1&categoryId=c1&availability=on_loan',
    ],
  ] as const)('avec le site et la catégorie de l’accueil %o, %s → %s', (scope, indicator, href) => {
    expect(indicatorHref(indicator, scope, obsolescence)).toBe(href);
  });
});
