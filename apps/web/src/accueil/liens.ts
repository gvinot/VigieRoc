/**
 * TDB-01 : chaque indicateur ouvre la liste filtrée des équipements concernés (phase B, section 5),
 * au site et à la catégorie choisis sur l'accueil. Le nombre de la tuile est le total de la liste
 * qu'elle ouvre : les filtres suivent les définitions de la phase B.
 */
import type { DashboardScope } from '../api/queries';
import { inventoryHref, type InventoryFilters } from '../inventaire/filtres';

/**
 * Les indicateurs qui ouvrent une liste. Réservés n'en ouvre pas [HYPOTHÈSE H29] : une réservation
 * porte sur des quantités par type, et ses unités ne sont choisies qu'à la remise (RM-27).
 */
export type Indicator =
  | 'inService'
  | 'usable'
  | 'notUsable'
  | 'loanable'
  | 'onLoan'
  | 'inspectionsSoon'
  | 'openAnomalies'
  | 'obsolescence'
  | 'recordsIncomplete';

const FILTERS: Readonly<Record<Indicator, InventoryFilters>> = {
  inService: {},
  usable: { verdictFilter: 'usable' },
  notUsable: { verdictFilter: 'not_usable' },
  // [HYPOTHÈSE H33] Prêtable exclut les réservés, comme le décompte.
  loanable: { verdictFilter: 'loanable' },
  onLoan: { availability: ['on_loan'] },
  inspectionsSoon: { alert: ['inspection_soon'] },
  openAnomalies: { alert: ['open_anomaly'] },
  // Phase B : N-1, N-2 ou dépassée, comme le total de la tuile. Demande du club du 05/12 : triée
  // par obsolescence la plus proche, ses groupes séparés par leur intitulé (H93).
  obsolescence: {
    alert: ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'],
    sort: 'end_of_life',
  },
  recordsIncomplete: { alert: ['record_incomplete'] },
};

export function indicatorHref(indicator: Indicator, scope: DashboardScope): string {
  return inventoryHref({
    ...(scope.siteId ? { siteId: [scope.siteId] } : {}),
    ...(scope.categoryId ? { categoryId: scope.categoryId } : {}),
    ...FILTERS[indicator],
  });
}
