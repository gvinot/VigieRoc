/**
 * TDB-01 : chaque indicateur ouvre la liste filtrée des équipements concernés (phase B, section 5),
 * au site et à la catégorie choisis sur l'accueil.
 */
import type { DashboardSummary } from '@app/contracts';
import type { DashboardScope } from '../api/queries';
import { inventoryHref, type InventoryFilters } from '../inventaire/filtres';

export type Indicator =
  | 'inService'
  | 'usable'
  | 'notUsable'
  | 'loanable'
  | 'onLoan'
  | 'reserved'
  | 'inspectionsSoon'
  | 'openAnomalies'
  | 'obsolescence'
  | 'recordsIncomplete';

/**
 * [HYPOTHÈSE H29] Le filtre de chaque tuile. Prêtables ouvre les prêtables, sans retirer les
 * réservés comme le fait le nombre ; Réservés ouvre les équipements « réservés ». Obsolescence ouvre
 * N-1, ou N-2 s'il n'y a aucun N-1 : l'inventaire ne prend qu'une alerte à la fois.
 */
function filterOf(
  indicator: Indicator,
  obsolescence: DashboardSummary['obsolescence'],
): InventoryFilters {
  switch (indicator) {
    case 'inService':
      return {};
    case 'usable':
      return { verdictFilter: 'usable' };
    case 'notUsable':
      return { verdictFilter: 'not_usable' };
    case 'loanable':
      return { verdictFilter: 'loanable' };
    case 'onLoan':
      return { availability: 'on_loan' };
    case 'reserved':
      return { availability: 'reserved' };
    case 'inspectionsSoon':
      return { alert: 'inspection_soon' };
    case 'openAnomalies':
      return { alert: 'open_anomaly' };
    case 'obsolescence':
      return {
        alert: obsolescence.n1 === 0 && obsolescence.n2 > 0 ? 'obsolescence_n2' : 'obsolescence_n1',
      };
    case 'recordsIncomplete':
      return { alert: 'record_incomplete' };
  }
}

export function indicatorHref(
  indicator: Indicator,
  scope: DashboardScope,
  obsolescence: DashboardSummary['obsolescence'],
): string {
  return inventoryHref({
    ...(scope.siteId ? { siteId: scope.siteId } : {}),
    ...(scope.categoryId ? { categoryId: scope.categoryId } : {}),
    ...filterOf(indicator, obsolescence),
  });
}
