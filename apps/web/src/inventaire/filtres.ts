/**
 * Les filtres de l'inventaire sur téléphone (INV-01), d'après InventaireFiltresMobile. Ils vivent
 * dans l'adresse, pour qu'une alerte de l'accueil ouvre la liste déjà filtrée (P1) et que le retour
 * depuis une fiche la retrouve. Depuis le 06/12 ([VALIDÉ le 06/12], H101), un filtre prend
 * plusieurs valeurs, qui s'additionnent ; les filtres se cumulent (règle `matchesInventoryFilter`,
 * appliquée par l'API). Verdict garde un seul choix ; la catégorie vient de l'accueil, seule.
 */
import type { EquipmentSummary } from '@app/contracts';
import {
  ALERT_TYPES,
  AVAILABILITIES,
  INVENTORY_SORTS,
  isLoanSort,
  LABEL_STATES,
  NO_LOCATION,
  EFFECTIVE_SAFETY_STATUSES,
  VERDICT_FILTERS,
  VERDICT_TITLES,
  type AlertType,
  type Availability,
  type InventorySort,
  type LabelState,
  type ObsolescenceGroup,
  type VerdictFilter,
  type EffectiveSafetyStatusCode,
  type VerdictTitle,
} from '@app/domain';
import { alertLabel, formatCount } from '../accueil/texte';
import type { EquipmentListParams } from '../api/queries';
import { NBSP } from '../controle/texte';
import { formatDate, formatShortDate } from '../format';
import { AVAILABILITY_LABELS, EFFECTIVE_SAFETY_STATUS_LABELS, VERDICT_LABELS } from '../labels';

export interface InventoryFilters {
  readonly q?: string;
  readonly typeId?: readonly string[];
  /** Une seule : elle vient de l'accueil, la feuille ne la propose pas. */
  readonly categoryId?: string;
  readonly siteId?: readonly string[];
  /** Des emplacements, et NO_LOCATION pour « Sans emplacement » (demande du 06/12, H100). */
  readonly locationId?: readonly string[];
  /** Une ou plusieurs alertes : l'équipement en porte au moins une. */
  readonly alert?: readonly AlertType[];
  /** « Fin de vie proche » : avec les alertes, le filtre Échéances. */
  readonly verdict?: VerdictTitle;
  /** [HYPOTHÈSE H33] Prêtable, Utilisable ou Non utilisable, calculé par l'API ; un seul choix. */
  readonly verdictFilter?: VerdictFilter;
  /** Le statut effectif, « Non autorisé » compris (validé le 07/12). */
  readonly safetyStatus?: readonly EffectiveSafetyStatusCode[];
  readonly availability?: readonly Availability[];
  /** Demande du club du 05/12 : des emprunteurs qui ont un emprunt en cours (borrower.read). */
  readonly borrowerId?: readonly string[];
  /** Demande du 06/12 (H105) : l'état de l'étiquette QR. */
  readonly label?: readonly LabelState[];
  /**
   * Demande du club du 05/12 : le tri, absent pour l'identifiant, le tri par défaut. Ce n'est pas
   * un filtre : il ne compte pas parmi les filtres actifs, et « Effacer » le garde.
   */
  readonly sort?: Exclude<InventorySort, 'code'>;
}

/** Les filtres qui prennent plusieurs valeurs (H101). */
export type ListKey =
  | 'typeId'
  | 'siteId'
  | 'locationId'
  | 'alert'
  | 'safetyStatus'
  | 'availability'
  | 'borrowerId'
  | 'label';

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((v) => v === value);

/**
 * Les valeurs d'une liste séparée par des virgules, sans doublon. Avec `allowed`, une valeur
 * inconnue est écartée ; sans, ce sont des identifiants, que l'API vérifie.
 */
function listOf<T extends string = string>(
  params: URLSearchParams,
  key: string,
  allowed?: readonly T[],
): T[] {
  const raw = (params.get(key) ?? '').split(',').map((v) => v.trim());
  const values = raw.filter(
    (v): v is T => v !== '' && (allowed === undefined || allowed.includes(v as T)),
  );
  return [...new Set(values)];
}

/** Les filtres d'une adresse ; une valeur inconnue est ignorée. */
export function readFilters(params: URLSearchParams): InventoryFilters {
  const q = params.get('q')?.trim();
  const categoryId = params.get('categoryId')?.trim();
  const lists = {
    typeId: listOf(params, 'typeId'),
    siteId: listOf(params, 'siteId'),
    locationId: listOf(params, 'locationId'),
    alert: listOf(params, 'alert', ALERT_TYPES),
    safetyStatus: listOf(params, 'safetyStatus', EFFECTIVE_SAFETY_STATUSES),
    availability: listOf(params, 'availability', AVAILABILITIES),
    borrowerId: listOf(params, 'borrowerId'),
    label: listOf(params, 'label', LABEL_STATES),
  };
  const verdict = oneOf(VERDICT_TITLES, params.get('verdict'));
  const verdictFilter = oneOf(VERDICT_FILTERS, params.get('verdictFilter'));
  const sort = oneOf(INVENTORY_SORTS, params.get('sort'));
  return {
    ...(q ? { q } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...Object.fromEntries(Object.entries(lists).filter(([, values]) => values.length > 0)),
    ...(sort && sort !== 'code' ? { sort } : {}),
    ...(verdict ? { verdict } : {}),
    ...(verdictFilter ? { verdictFilter } : {}),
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
  const includeDisposed =
    (filters.safetyStatus?.includes('disposed') ?? false) || filters.verdict === 'disposed';
  return { ...filters, includeDisposed };
}

/** Cocher ou décocher une valeur d'un filtre à plusieurs valeurs (H101). */
export function toggleValue(
  filters: InventoryFilters,
  key: ListKey,
  value: string,
): InventoryFilters {
  const current: readonly string[] = filters[key] ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  return next.length > 0 ? { ...filters, [key]: next } : withoutFilter(filters, key);
}

/** Un site et ses emplacements, tels que les donne l'API (GET /sites). */
export interface SiteLocations {
  readonly id: string;
  readonly locations: readonly { readonly id: string }[];
}

/**
 * Cocher ou décocher un site (H100). Les emplacements cochés des sites qui ne sont plus choisis
 * sont retirés : la feuille ne les montre plus, ils ne doivent pas filtrer en silence.
 */
export function toggleSite(
  filters: InventoryFilters,
  siteId: string,
  sites: readonly SiteLocations[],
): InventoryFilters {
  const next = toggleValue(filters, 'siteId', siteId);
  const chosen = next.siteId ?? [];
  if (chosen.length === 0 || !next.locationId) return next;
  const kept = new Set(
    sites.filter((s) => chosen.includes(s.id)).flatMap((s) => s.locations.map((l) => l.id)),
  );
  const locationId = next.locationId.filter((l) => l === NO_LOCATION || kept.has(l));
  return locationId.length > 0 ? { ...next, locationId } : withoutFilter(next, 'locationId');
}

/**
 * Les sites dont la feuille montre les emplacements (H100) : les sites choisis, ou tous ; un site
 * sans emplacement n'a pas de groupe.
 */
export function locationGroups<S extends SiteLocations>(
  sites: readonly S[],
  filters: InventoryFilters,
): S[] {
  const chosen = filters.siteId ?? [];
  return sites.filter(
    (s) => s.locations.length > 0 && (chosen.length === 0 || chosen.includes(s.id)),
  );
}

/** Le groupe « Étiquette » de la feuille (demande du 06/12, H105). */
export const LABEL_FILTER_LABELS: Readonly<Record<LabelState, string>> = {
  unlabeled: 'À étiqueter',
  printed: 'Imprimée',
  confirmed: 'Confirmée',
};

/** Les mêmes valeurs dans une puce, hors de leur groupe : le mot « étiquette » les situe. */
const LABEL_CHIP_LABELS: Readonly<Record<LabelState, string>> = {
  unlabeled: 'À étiqueter',
  printed: 'Étiquette imprimée',
  confirmed: 'Étiquette confirmée',
};

/** « Sans emplacement », dans la feuille et dans sa puce. */
export const NO_LOCATION_LABEL = 'Sans emplacement';

/** Les filtres sans l'un d'eux. */
export function withoutFilter(
  filters: InventoryFilters,
  key: keyof InventoryFilters,
): InventoryFilters {
  return Object.fromEntries(Object.entries(filters).filter(([k]) => k !== key));
}

/**
 * Les tris (demande du club du 05/12), l'identifiant d'abord : c'est le défaut. Décision du 12/12 :
 * Sortie et Emprunteur, en sections.
 */
export const SORT_LABELS: Readonly<Record<InventorySort, string>> = {
  code: 'Identifiant',
  site: 'Site',
  end_of_life: 'Obsolescence la plus proche',
  name: 'Nom du matériel',
  outing: 'Sortie',
  borrower: 'Emprunteur',
};

/** Décision du 12/12 : la section des équipements qui ne sont pas empruntés, en fin de liste. */
export const NOT_ON_LOAN_LABEL = 'Non emprunté';

/** Les tris proposés : « Emprunteur » seulement avec `borrower.read` (décision du 12/12). */
export function availableSorts(permissions: readonly string[]): InventorySort[] {
  return INVENTORY_SORTS.filter((s) => s !== 'borrower' || permissions.includes('borrower.read'));
}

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
  // Demande du 07/12 : « Obsolète », plus « Date limite dépassée » (H152).
  end_of_life_passed: 'Obsolète',
  obsolescence_n1: 'Obsolescence N-1',
  obsolescence_n2: 'Obsolescence N-2',
  other: 'Autres équipements',
};

/**
 * Les lignes de la liste, avec l'intitulé de leur groupe devant la première de chacun : pour le
 * tri par obsolescence, quand la liste contient des équipements des échéances d'obsolescence
 * (date limite dépassée, N-1, N-2) ; pour les tris Sortie et Emprunteur (décision du 12/12), la
 * section que l'API donne à chaque ligne, puis « Non emprunté ». Sinon, pas d'intitulé.
 * `headingKey` distingue deux sections de même titre.
 */
export function withGroupHeadings<
  T extends Pick<EquipmentSummary, 'obsolescenceGroup' | 'loanSection'>,
>(
  items: readonly T[],
  sort: InventorySort | undefined,
): { readonly item: T; readonly heading?: string; readonly headingKey?: string }[] {
  if (sort && isLoanSort(sort)) {
    const key = (i: T | undefined) => (i?.loanSection ? `s-${i.loanSection.id}` : 'none');
    return items.map((item, k) => {
      const headingKey = key(item);
      if (k > 0 && headingKey === key(items[k - 1])) return { item };
      return { item, heading: item.loanSection?.title ?? NOT_ON_LOAN_LABEL, headingKey };
    });
  }
  const grouped =
    sort === 'end_of_life' &&
    items.some((i) => i.obsolescenceGroup !== undefined && i.obsolescenceGroup !== 'other');
  return items.map((item, k) => {
    const group = item.obsolescenceGroup;
    const starts = grouped && group !== undefined && group !== items[k - 1]?.obsolescenceGroup;
    return starts
      ? { item, heading: OBSOLESCENCE_GROUP_LABELS[group], headingKey: group }
      : { item };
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
  // Demande du 07/12 (H152) : l'alerte « date limite dépassée » s'affiche « Obsolète ».
  { key: 'end_of_life_passed', label: 'Obsolète' },
  { key: 'loan_overdue', label: 'Emprunt en retard' },
  { key: 'end_of_life_near', label: 'Fin de vie proche' },
] as const;
export type Deadline = (typeof DEADLINES)[number]['key'];
type DeadlineAlert = Exclude<Deadline, 'end_of_life_near'>;

const isDeadlineAlert = (alert: AlertType): alert is DeadlineAlert =>
  DEADLINES.some((d) => d.key === alert);

/** Les échéances cochées ; une alerte venue de l'accueil qui n'en est pas une n'y figure pas. */
export function deadlinesOf(filters: InventoryFilters): Deadline[] {
  const alerts: Deadline[] = (filters.alert ?? []).filter(isDeadlineAlert);
  return filters.verdict === 'end_of_life_near' ? [...alerts, 'end_of_life_near'] : alerts;
}

/**
 * Cocher ou décocher une échéance. Depuis le 06/12 (H101), toutes s'additionnent, « Fin de vie
 * proche » comprise ; une alerte venue de l'accueil, qui n'est pas une échéance, est retirée.
 */
export function toggleDeadline(filters: InventoryFilters, deadline: Deadline): InventoryFilters {
  const rest = { ...filters };
  delete rest.alert;
  const alerts = (filters.alert ?? []).filter(isDeadlineAlert);
  if (deadline === 'end_of_life_near') {
    delete rest.verdict;
    const next = filters.verdict === deadline ? rest : { ...rest, verdict: deadline };
    return alerts.length > 0 ? { ...next, alert: alerts } : next;
  }
  const alert = alerts.includes(deadline)
    ? alerts.filter((a) => a !== deadline)
    : [...alerts, deadline];
  return alert.length > 0 ? { ...rest, alert } : rest;
}

// --- Puces retirables ---------------------------------------------------------------------------

export interface ReferenceNames {
  readonly types: ReadonlyMap<string, string>;
  readonly sites: ReadonlyMap<string, string>;
  readonly categories: ReadonlyMap<string, string>;
  /** Les emplacements, nommés avec leur site : « Aplemont · Coffre » (H100). */
  readonly locations?: ReadonlyMap<string, string>;
  /** Les emprunteurs qui ont un emprunt en cours, lus avec borrower.read. */
  readonly borrowers?: ReadonlyMap<string, string>;
}

/** Les noms des puces, depuis les référentiels de l'API. */
export function referenceNames(
  types: readonly { id: string; name: string; categoryId: string; categoryName: string }[],
  sites: readonly {
    id: string;
    name: string;
    locations: readonly { id: string; name: string }[];
  }[],
  borrowers: readonly { id: string; firstName: string; lastName: string }[] = [],
): ReferenceNames {
  return {
    types: new Map(types.map((t) => [t.id, t.name])),
    sites: new Map(sites.map((s) => [s.id, s.name])),
    categories: new Map(types.map((t) => [t.categoryId, t.categoryName])),
    locations: new Map(
      sites.flatMap((s) => s.locations.map((l) => [l.id, `${s.name} · ${l.name}`] as const)),
    ),
    borrowers: new Map(borrowers.map((b) => [b.id, `${b.firstName} ${b.lastName}`])),
  };
}

/** Le filtre d'une puce : Échéances réunit ses alertes et « Fin de vie proche ». */
export type FilterGroup =
  Exclude<keyof InventoryFilters, 'q' | 'sort' | 'alert' | 'verdict'> | 'deadlines';

export interface ActiveFilter {
  /** Unique parmi les puces : chaque valeur a la sienne. */
  readonly id: string;
  readonly group: FilterGroup;
  /** La valeur retirée par la puce : un site, un emplacement… */
  readonly value?: string;
  readonly label: string;
  /** Les filtres sans cette valeur. */
  readonly without: InventoryFilters;
}

/**
 * Les filtres en cours, une puce par valeur, dans l'ordre de la feuille (H101) ; la recherche
 * reste dans son champ.
 */
export function activeFilters(filters: InventoryFilters, names: ReferenceNames): ActiveFilter[] {
  const chips: ActiveFilter[] = [];
  const list = (key: ListKey, group: FilterGroup, label: (value: string) => string) => {
    for (const value of filters[key] ?? []) {
      chips.push({
        id: `${key}:${value}`,
        group,
        value,
        label: label(value),
        without: toggleValue(filters, key, value),
      });
    }
  };
  const single = (key: 'categoryId' | 'verdictFilter', label: string | undefined) => {
    if (label) chips.push({ id: key, group: key, label, without: withoutFilter(filters, key) });
  };
  list('typeId', 'typeId', (v) => names.types.get(v) ?? 'Type');
  single(
    'categoryId',
    filters.categoryId && (names.categories.get(filters.categoryId) ?? 'Catégorie'),
  );
  list('siteId', 'siteId', (v) => names.sites.get(v) ?? 'Site');
  list('locationId', 'locationId', (v) =>
    v === NO_LOCATION ? NO_LOCATION_LABEL : (names.locations?.get(v) ?? 'Emplacement'),
  );
  single('verdictFilter', filters.verdictFilter && VERDICT_FILTER_LABELS[filters.verdictFilter]);
  list(
    'alert',
    'deadlines',
    (v) => DEADLINES.find((d) => d.key === v)?.label ?? alertLabel(v as AlertType, 1),
  );
  if (filters.verdict) {
    chips.push({
      id: 'verdict',
      group: 'deadlines',
      label: VERDICT_LABELS[filters.verdict],
      without: withoutFilter(filters, 'verdict'),
    });
  }
  list(
    'safetyStatus',
    'safetyStatus',
    (v) => EFFECTIVE_SAFETY_STATUS_LABELS[v as EffectiveSafetyStatusCode],
  );
  list('availability', 'availability', (v) => AVAILABILITY_LABELS[v as Availability]);
  list('borrowerId', 'borrowerId', (v) => names.borrowers?.get(v) ?? 'Emprunteur');
  list('label', 'label', (v) => LABEL_CHIP_LABELS[v as LabelState]);
  return chips;
}

/**
 * Le filtre en mots (H101) : les valeurs d'un même filtre jointes par « ou », les filtres par des
 * virgules. « Descartes ou Gonneville-la-Mallet, Corde à simple ».
 */
export function filterText(filters: InventoryFilters, names: ReferenceNames): string[] {
  const groups = new Map<FilterGroup, string[]>();
  for (const chip of activeFilters(filters, names)) {
    groups.set(chip.group, [...(groups.get(chip.group) ?? []), chip.label]);
  }
  return [...groups.values()].map((labels) => labels.join(' ou '));
}

// --- Fiche ouverte depuis la liste ---------------------------------------------------------------

/**
 * La place d'une fiche ouverte depuis l'inventaire, et le filtre qui fait la liste (OPS-02,
 * décision du 04/12) : « 3 sur 12 · Filtre : Louis Blanc ou Aplemont, Contrôle échu » ; les
 * valeurs d'un même filtre se joignent par « ou » (H101). La recherche se cite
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
    ...filterText(filters, names),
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
 * la deuxième demande du club du 05/12. Demande du club du 06/12 ([HYPOTHÈSE H121]) : la date de
 * retour en JJ/MM/AA, puis l'emprunteur « P. Nom » quand l'API le donne (borrower.read, section 7) :
 * « Aplemont · Coffre · emprunté · retour le 12/12/26 · L. Bernard ».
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
    parts.push(`retour le ${formatShortDate(item.loanDueOn)}`);
  }
  if (item.availability === 'on_loan' && item.loanBorrowerShortName) {
    parts.push(item.loanBorrowerShortName);
  }
  return parts.join(' · ');
}
