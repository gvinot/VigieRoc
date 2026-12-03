/**
 * Les filtres de l'inventaire sur téléphone (INV-01), d'après InventaireFiltresMobile. Ils vivent
 * dans l'adresse, pour qu'une alerte de l'accueil ouvre la liste déjà filtrée (P1) et que le retour
 * depuis une fiche la retrouve. Chaque groupe garde une seule valeur : l'API en prend une par filtre.
 */
import type { EquipmentListQuery, EquipmentSummary } from '@app/contracts';
import {
  ALERT_TYPES,
  AVAILABILITIES,
  SAFETY_STATUSES,
  VERDICT_FILTERS,
  VERDICT_TITLES,
  type AlertType,
  type Availability,
  type VerdictFilter,
  type SafetyStatus,
  type VerdictTitle,
} from '@app/domain';
import { alertLabel, formatCount } from '../accueil/texte';
import { formatDate } from '../format';
import { AVAILABILITY_LABELS, SAFETY_STATUS_LABELS, VERDICT_LABELS } from '../labels';

export interface InventoryFilters {
  readonly q?: string;
  readonly typeId?: string;
  readonly categoryId?: string;
  readonly siteId?: string;
  readonly alert?: AlertType;
  readonly verdict?: VerdictTitle;
  /** [HYPOTHÈSE H33] Prêtable, Utilisable ou Non utilisable, calculé par l'API. */
  readonly verdictFilter?: VerdictFilter;
  readonly safetyStatus?: SafetyStatus;
  readonly availability?: Availability;
}

const ID_KEYS = ['q', 'typeId', 'categoryId', 'siteId'] as const;

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((v) => v === value);

/** Les filtres d'une adresse ; une valeur inconnue est ignorée. */
export function readFilters(params: URLSearchParams): InventoryFilters {
  const filters: Record<string, string> = {};
  for (const key of ID_KEYS) {
    const value = params.get(key)?.trim();
    if (value) filters[key] = value;
  }
  const alert = oneOf(ALERT_TYPES, params.get('alert'));
  const verdict = oneOf(VERDICT_TITLES, params.get('verdict'));
  const verdictFilter = oneOf(VERDICT_FILTERS, params.get('verdictFilter'));
  const safetyStatus = oneOf(SAFETY_STATUSES, params.get('safetyStatus'));
  const availability = oneOf(AVAILABILITIES, params.get('availability'));
  return {
    ...filters,
    ...(alert ? { alert } : {}),
    ...(verdict ? { verdict } : {}),
    ...(verdictFilter ? { verdictFilter } : {}),
    ...(safetyStatus ? { safetyStatus } : {}),
    ...(availability ? { availability } : {}),
  };
}

export function writeFilters(filters: InventoryFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' && value !== '') params.set(key, value);
  }
  return params;
}

/** L'adresse de l'inventaire filtré, par exemple depuis une alerte de l'accueil. */
export const inventoryHref = (filters: InventoryFilters): string => {
  const search = writeFilters(filters).toString();
  return search ? `/inventaire?${search}` : '/inventaire';
};

type ListParams = Omit<EquipmentListQuery, 'cursor' | 'limit'>;

/** Phase B, section 5 : les rebutés sont exclus, sauf quand on les demande. */
export function listParams(filters: InventoryFilters): ListParams {
  const includeDisposed = filters.safetyStatus === 'disposed' || filters.verdict === 'disposed';
  return { ...filters, includeDisposed };
}

/** Les filtres sans l'un d'eux. */
export function withoutFilter(
  filters: InventoryFilters,
  key: keyof InventoryFilters,
): InventoryFilters {
  return Object.fromEntries(Object.entries(filters).filter(([k]) => k !== key));
}

/** Le groupe « Verdict » de la feuille ([HYPOTHÈSE H33]). */
export const VERDICT_FILTER_LABELS: Readonly<Record<VerdictFilter, string>> = {
  loanable: 'Prêtable',
  usable: 'Utilisable',
  not_usable: 'Non utilisable',
};

// --- Échéances --------------------------------------------------------------------------------

/**
 * Le groupe Échéances de la maquette : trois alertes de la phase B et le verdict « Fin de vie
 * proche ». Une seule à la fois.
 */
export const DEADLINES = [
  { key: 'inspection_overdue', label: 'Contrôle échu' },
  { key: 'inspection_soon', label: 'Contrôle à venir' },
  { key: 'end_of_life_passed', label: 'Date limite dépassée' },
  { key: 'end_of_life_near', label: 'Fin de vie proche' },
] as const;
export type Deadline = (typeof DEADLINES)[number]['key'];

export function deadlineOf(filters: InventoryFilters): Deadline | undefined {
  if (filters.verdict === 'end_of_life_near') return 'end_of_life_near';
  return DEADLINES.find((d) => d.key !== 'end_of_life_near' && d.key === filters.alert)?.key;
}

/** Choisir une échéance remplace l'alerte et le verdict en cours ; rien les retire. */
export function withDeadline(
  filters: InventoryFilters,
  deadline: Deadline | undefined,
): InventoryFilters {
  const rest = { ...filters };
  delete rest.alert;
  delete rest.verdict;
  if (deadline === undefined) return rest;
  return deadline === 'end_of_life_near'
    ? { ...rest, verdict: deadline }
    : { ...rest, alert: deadline };
}

// --- Puces retirables ---------------------------------------------------------------------------

export interface ReferenceNames {
  readonly types: ReadonlyMap<string, string>;
  readonly sites: ReadonlyMap<string, string>;
  readonly categories: ReadonlyMap<string, string>;
}

export interface ActiveFilter {
  readonly key: keyof InventoryFilters;
  readonly label: string;
  /** Les filtres sans celui-ci. */
  readonly without: InventoryFilters;
}

/** Les filtres en cours, dans l'ordre de la feuille ; la recherche reste dans son champ. */
export function activeFilters(filters: InventoryFilters, names: ReferenceNames): ActiveFilter[] {
  const label = (key: keyof InventoryFilters): string | undefined => {
    switch (key) {
      case 'typeId':
        return filters.typeId && (names.types.get(filters.typeId) ?? 'Type');
      case 'categoryId':
        return filters.categoryId && (names.categories.get(filters.categoryId) ?? 'Catégorie');
      case 'siteId':
        return filters.siteId && (names.sites.get(filters.siteId) ?? 'Site');
      case 'alert': {
        if (!filters.alert) return undefined;
        const deadline = DEADLINES.find((d) => d.key === filters.alert);
        return deadline?.label ?? alertLabel(filters.alert, 1);
      }
      case 'verdict':
        return filters.verdict && VERDICT_LABELS[filters.verdict];
      case 'verdictFilter':
        return filters.verdictFilter && VERDICT_FILTER_LABELS[filters.verdictFilter];
      case 'safetyStatus':
        return filters.safetyStatus && SAFETY_STATUS_LABELS[filters.safetyStatus];
      case 'availability':
        return filters.availability && AVAILABILITY_LABELS[filters.availability];
      default:
        return undefined;
    }
  };
  const order: (keyof InventoryFilters)[] = [
    'typeId',
    'categoryId',
    'siteId',
    'verdictFilter',
    'alert',
    'verdict',
    'safetyStatus',
    'availability',
  ];
  return order.flatMap((key) => {
    const text = label(key);
    if (!text) return [];
    return [{ key, label: text, without: withoutFilter(filters, key) }];
  });
}

// --- Textes de la liste ---------------------------------------------------------------------------

/** « 1 612 équipements, hors rebutés » : le total que donne l'API. */
export function countText(total: number, includeDisposed: boolean): string {
  const text = `${formatCount(total)} équipement${total > 1 ? 's' : ''}`;
  return includeDisposed ? text : `${text}, hors rebutés`;
}

/**
 * La deuxième ligne : site et emplacement, la disponibilité si l'équipement n'est pas disponible,
 * et la date échue quand la liste est filtrée sur « Contrôle échu ».
 */
export function placeText(item: EquipmentSummary, filters: InventoryFilters): string {
  const parts: string[] = [item.siteName];
  if (item.locationName) parts.push(item.locationName);
  if (item.availability !== 'available') {
    parts.push(AVAILABILITY_LABELS[item.availability].toLowerCase());
  }
  if (filters.alert === 'inspection_overdue' && item.nextInspectionDueOn) {
    parts.push(`échu le ${formatDate(item.nextInspectionDueOn)}`);
  }
  return parts.join(' · ');
}
