/**
 * Les filtres de l'inventaire sur téléphone (INV-01), d'après InventaireFiltresMobile. Ils vivent
 * dans l'adresse, pour qu'une alerte de l'accueil ouvre la liste déjà filtrée (P1) et que le retour
 * depuis une fiche la retrouve. Chaque groupe garde une seule valeur, sauf Échéances, dont l'API
 * prend plusieurs alertes.
 */
import type { EquipmentSummary } from '@app/contracts';
import {
  ALERT_TYPES,
  AVAILABILITIES,
  INVENTORY_SORTS,
  SAFETY_STATUSES,
  VERDICT_FILTERS,
  VERDICT_TITLES,
  type AlertType,
  type Availability,
  type InventorySort,
  type ObsolescenceGroup,
  type VerdictFilter,
  type SafetyStatus,
  type VerdictTitle,
} from '@app/domain';
import { alertLabel, formatCount } from '../accueil/texte';
import type { EquipmentListParams } from '../api/queries';
import { NBSP } from '../controle/texte';
import { formatDate } from '../format';
import { AVAILABILITY_LABELS, SAFETY_STATUS_LABELS, VERDICT_LABELS } from '../labels';

export interface InventoryFilters {
  readonly q?: string;
  readonly typeId?: string;
  readonly categoryId?: string;
  readonly siteId?: string;
  /** Une ou plusieurs alertes : l'équipement en porte au moins une. */
  readonly alert?: readonly AlertType[];
  readonly verdict?: VerdictTitle;
  /** [HYPOTHÈSE H33] Prêtable, Utilisable ou Non utilisable, calculé par l'API. */
  readonly verdictFilter?: VerdictFilter;
  readonly safetyStatus?: SafetyStatus;
  readonly availability?: Availability;
  /** Demande du club du 05/12 : un emprunteur qui a un emprunt en cours (borrower.read). */
  readonly borrowerId?: string;
  /**
   * Demande du club du 05/12 : le tri, absent pour l'identifiant, le tri par défaut. Ce n'est pas
   * un filtre : il ne compte pas parmi les filtres actifs, et « Effacer » le garde.
   */
  readonly sort?: Exclude<InventorySort, 'code'>;
}

const ID_KEYS = ['q', 'typeId', 'categoryId', 'siteId', 'borrowerId'] as const;

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((v) => v === value);

/** Les filtres d'une adresse ; une valeur inconnue est ignorée. */
export function readFilters(params: URLSearchParams): InventoryFilters {
  const filters: Record<string, string> = {};
  for (const key of ID_KEYS) {
    const value = params.get(key)?.trim();
    if (value) filters[key] = value;
  }
  const alert = [
    ...new Set(
      (params.get('alert') ?? '').split(',').flatMap((value) => oneOf(ALERT_TYPES, value) ?? []),
    ),
  ];
  const verdict = oneOf(VERDICT_TITLES, params.get('verdict'));
  const verdictFilter = oneOf(VERDICT_FILTERS, params.get('verdictFilter'));
  const safetyStatus = oneOf(SAFETY_STATUSES, params.get('safetyStatus'));
  const availability = oneOf(AVAILABILITIES, params.get('availability'));
  const sort = oneOf(INVENTORY_SORTS, params.get('sort'));
  return {
    ...filters,
    ...(sort && sort !== 'code' ? { sort } : {}),
    ...(alert.length > 0 ? { alert } : {}),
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
    if (Array.isArray(value) && value.length > 0) params.set(key, value.join(','));
  }
  return params;
}

/** L'adresse de l'inventaire filtré, par exemple depuis une alerte de l'accueil. */
export const inventoryHref = (filters: InventoryFilters): string => {
  const search = writeFilters(filters).toString();
  return search ? `/inventaire?${search}` : '/inventaire';
};

/** Phase B, section 5 : les rebutés sont exclus, sauf quand on les demande. */
export function listParams(filters: InventoryFilters): EquipmentListParams {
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

/** Les tris (demande du club du 05/12), l'identifiant d'abord : c'est le défaut. */
export const SORT_LABELS: Readonly<Record<InventorySort, string>> = {
  code: 'Identifiant',
  site: 'Site',
  end_of_life: 'Obsolescence la plus proche',
  name: 'Nom du matériel',
};

/**
 * Le libellé de l'icône de tri, à droite du nombre d'équipements (demande du club du 05/12) :
 * « Trier, actuellement : identifiant ».
 */
export function sortButtonLabel(sort: InventorySort | undefined): string {
  return `Trier, actuellement${COLON_TEXT} ${SORT_LABELS[sort ?? 'code'].toLowerCase()}`;
}

/**
 * Les intitulés des groupes de l'inventaire trié par obsolescence (demande du club du 05/12,
 * [HYPOTHÈSE H93]). L'API donne le groupe de chaque ligne ; l'écran ne le calcule pas.
 */
export const OBSOLESCENCE_GROUP_LABELS: Readonly<Record<ObsolescenceGroup, string>> = {
  end_of_life_passed: 'Date limite dépassée',
  obsolescence_n1: 'Obsolescence N-1',
  obsolescence_n2: 'Obsolescence N-2',
  other: 'Autres équipements',
};

/**
 * Les lignes de la liste, avec l'intitulé de leur groupe devant la première de chacun : seulement
 * pour le tri par obsolescence, et quand la liste contient des équipements des échéances
 * d'obsolescence (date limite dépassée, N-1, N-2). Sinon, pas d'intitulé.
 */
export function withGroupHeadings<T extends Pick<EquipmentSummary, 'obsolescenceGroup'>>(
  items: readonly T[],
  sort: InventorySort | undefined,
): { readonly item: T; readonly heading?: string }[] {
  const grouped =
    sort === 'end_of_life' &&
    items.some((i) => i.obsolescenceGroup !== undefined && i.obsolescenceGroup !== 'other');
  return items.map((item, k) => {
    const group = item.obsolescenceGroup;
    const starts = grouped && group !== undefined && group !== items[k - 1]?.obsolescenceGroup;
    return starts ? { item, heading: OBSOLESCENCE_GROUP_LABELS[group] } : { item };
  });
}

/** Choisir un tri : l'identifiant revient au défaut, qui ne s'écrit pas dans l'adresse. */
export function withSort(filters: InventoryFilters, sort: InventorySort): InventoryFilters {
  const rest = withoutFilter(filters, 'sort');
  return sort === 'code' ? rest : { ...rest, sort };
}

/** « Effacer » retire les filtres et garde la recherche et le tri, qui n'en sont pas. */
export function clearedFilters(filters: InventoryFilters): InventoryFilters {
  return {
    ...(filters.q ? { q: filters.q } : {}),
    ...(filters.sort ? { sort: filters.sort } : {}),
  };
}

/** Le groupe « Verdict » de la feuille ([HYPOTHÈSE H33]). */
export const VERDICT_FILTER_LABELS: Readonly<Record<VerdictFilter, string>> = {
  loanable: 'Prêtable',
  usable: 'Utilisable',
  not_usable: 'Non utilisable',
};

// --- Échéances --------------------------------------------------------------------------------

/**
 * Le groupe Échéances : les alertes de la phase B sur les dates, dont « Emprunt en retard »
 * (priorité haute, ajoutée le 04/12), et le verdict « Fin de vie proche ». Plusieurs alertes se
 * cochent ensemble, pour que la tuile Obsolescence de l'accueil ouvre N-1, N-2 et date limite
 * dépassée (TDB-01) ; « Fin de vie proche », qui est un verdict, se coche seul.
 */
export const DEADLINES = [
  { key: 'inspection_overdue', label: 'Contrôle échu' },
  { key: 'inspection_soon', label: 'Contrôle à venir' },
  { key: 'obsolescence_n1', label: 'Obsolescence N-1' },
  { key: 'obsolescence_n2', label: 'Obsolescence N-2' },
  { key: 'end_of_life_passed', label: 'Date limite dépassée' },
  { key: 'loan_overdue', label: 'Emprunt en retard' },
  { key: 'end_of_life_near', label: 'Fin de vie proche' },
] as const;
export type Deadline = (typeof DEADLINES)[number]['key'];
type DeadlineAlert = Exclude<Deadline, 'end_of_life_near'>;

const isDeadlineAlert = (alert: AlertType): alert is DeadlineAlert =>
  DEADLINES.some((d) => d.key === alert);

/** Les échéances cochées ; une alerte venue de l'accueil qui n'en est pas une n'y figure pas. */
export function deadlinesOf(filters: InventoryFilters): Deadline[] {
  if (filters.verdict === 'end_of_life_near') return ['end_of_life_near'];
  return (filters.alert ?? []).filter(isDeadlineAlert);
}

/**
 * Cocher ou décocher une échéance. Une alerte s'ajoute aux autres échéances et retire l'alerte
 * venue de l'accueil ; « Fin de vie proche » remplace les alertes, et l'inverse.
 */
export function toggleDeadline(filters: InventoryFilters, deadline: Deadline): InventoryFilters {
  const rest = { ...filters };
  delete rest.alert;
  delete rest.verdict;
  if (deadline === 'end_of_life_near') {
    return filters.verdict === deadline ? rest : { ...rest, verdict: deadline };
  }
  const current = (filters.alert ?? []).filter(isDeadlineAlert);
  const alert = current.includes(deadline)
    ? current.filter((a) => a !== deadline)
    : [...current, deadline];
  return alert.length > 0 ? { ...rest, alert } : rest;
}

// --- Puces retirables ---------------------------------------------------------------------------

export interface ReferenceNames {
  readonly types: ReadonlyMap<string, string>;
  readonly sites: ReadonlyMap<string, string>;
  readonly categories: ReadonlyMap<string, string>;
  /** Les emprunteurs qui ont un emprunt en cours, lus avec borrower.read. */
  readonly borrowers?: ReadonlyMap<string, string>;
}

export interface ActiveFilter {
  /** Unique parmi les puces : une alerte a la sienne. */
  readonly id: string;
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
      case 'verdict':
        return filters.verdict && VERDICT_LABELS[filters.verdict];
      case 'verdictFilter':
        return filters.verdictFilter && VERDICT_FILTER_LABELS[filters.verdictFilter];
      case 'safetyStatus':
        return filters.safetyStatus && SAFETY_STATUS_LABELS[filters.safetyStatus];
      case 'availability':
        return filters.availability && AVAILABILITY_LABELS[filters.availability];
      case 'borrowerId':
        return filters.borrowerId && (names.borrowers?.get(filters.borrowerId) ?? 'Emprunteur');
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
    'borrowerId',
  ];
  return order.flatMap((key): ActiveFilter[] => {
    if (key === 'alert') {
      const alerts = filters.alert ?? [];
      return alerts.map((alert) => {
        const others = alerts.filter((a) => a !== alert);
        return {
          id: `alert:${alert}`,
          key,
          label: DEADLINES.find((d) => d.key === alert)?.label ?? alertLabel(alert, 1),
          without:
            others.length > 0 ? { ...filters, alert: others } : withoutFilter(filters, 'alert'),
        };
      });
    }
    const text = label(key);
    if (!text) return [];
    return [{ id: key, key, label: text, without: withoutFilter(filters, key) }];
  });
}

// --- Fiche ouverte depuis la liste ---------------------------------------------------------------

/**
 * La place d'une fiche ouverte depuis l'inventaire, et le filtre qui fait la liste (OPS-02,
 * décision du 04/12) : « 3 sur 12 · Filtre : Contrôle échu, Louis Blanc ». La recherche se cite
 * entre guillemets ; sans filtre, « Tout l'inventaire ». Un tri autre que l'identifiant suit
 * (« · tri : site »). L'API donne la place ; un équipement sorti de la liste n'en a plus.
 */
export function listSeriesText(
  place: { readonly position?: number | undefined; readonly total: number },
  filters: InventoryFilters,
  names: ReferenceNames,
): string {
  const labels = [
    ...(filters.q ? [`«${NBSP}${filters.q}${NBSP}»`] : []),
    ...activeFilters(filters, names).map((f) => f.label),
  ];
  const scope = labels.length > 0 ? `Filtre : ${labels.join(', ')}` : "Tout l'inventaire";
  const where =
    place.position !== undefined
      ? `${formatCount(place.position)} sur ${formatCount(place.total)}`
      : `Plus dans la liste de ${formatCount(place.total)}`;
  // Demande du club du 05/12 : le glissement suit la liste dans l'ordre du tri, qui se dit.
  const sorted = filters.sort
    ? ` · tri${COLON_TEXT} ${SORT_LABELS[filters.sort].toLowerCase()}`
    : '';
  return `${where} · ${scope}${sorted}`;
}

// --- Textes de la liste ---------------------------------------------------------------------------

/**
 * « 1 612 équipements, hors rebutés » : le total que donne l'API. Un autre tri que l'identifiant
 * s'ajoute : « · tri : site ».
 */
export function countText(total: number, includeDisposed: boolean, sort?: InventorySort): string {
  const text = `${formatCount(total)} équipement${total > 1 ? 's' : ''}`;
  const counted = includeDisposed ? text : `${text}, hors rebutés`;
  return sort && sort !== 'code'
    ? `${counted} · tri${COLON_TEXT} ${SORT_LABELS[sort].toLowerCase()}`
    : counted;
}

const COLON_TEXT = `${NBSP}:`;

/**
 * La deuxième ligne : site et emplacement, la disponibilité si l'équipement n'est pas disponible,
 * la date échue quand la liste est filtrée sur « Contrôle échu », et la date de retour prévue de
 * tout équipement emprunté (demande du club du 05/12, qui étend H70), dite « retour le » depuis
 * la deuxième demande du club du 05/12.
 */
export function placeText(item: EquipmentSummary, filters: InventoryFilters): string {
  const parts: string[] = [item.siteName];
  if (item.locationName) parts.push(item.locationName);
  if (item.availability !== 'available') {
    parts.push(AVAILABILITY_LABELS[item.availability].toLowerCase());
  }
  if (filters.alert?.includes('inspection_overdue') && item.nextInspectionDueOn) {
    parts.push(`échu le ${formatDate(item.nextInspectionDueOn)}`);
  }
  // Demande du club du 05/12 : tout équipement emprunté donne sa date de retour prévue, en retard
  // ou non, filtré ou non (H70 étendue) ; « retour le », plus court, sur la ligne seulement.
  if (item.availability === 'on_loan' && item.loanDueOn) {
    parts.push(`retour le ${formatDate(item.loanDueOn)}`);
  }
  return parts.join(' · ');
}
