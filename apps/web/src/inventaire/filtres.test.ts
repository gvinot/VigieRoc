/**
 * Les filtres de l'inventaire sur téléphone (INV-01), d'après InventaireFiltresMobile : lus dans
 * l'adresse, envoyés à l'API tels quels, et rendus en puces retirables. L'API filtre ; l'écran ne
 * décide d'aucun verdict.
 */
import type { EquipmentSummary } from '@app/contracts';
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  countText,
  deadlinesOf,
  filterText,
  inventoryHref,
  listParams,
  listSeriesText,
  locationGroups,
  placeText,
  readFilters,
  sortButtonLabel,
  toggleDeadline,
  toggleSite,
  toggleValue,
  withGroupHeadings,
  writeFilters,
  type InventoryFilters,
} from './filtres';

describe('readFilters et writeFilters : l’adresse garde les filtres', () => {
  it.each<[string, InventoryFilters]>([
    ['', {}],
    ['?q=BAU-00118', { q: 'BAU-00118' }],
    ['?alert=inspection_overdue&siteId=s1', { alert: ['inspection_overdue'], siteId: ['s1'] }],
    // Demande du 06/12 (H101) : plusieurs valeurs par filtre, séparées par des virgules.
    ['?siteId=s1,s2', { siteId: ['s1', 's2'] }],
    ['?locationId=l1,none', { locationId: ['l1', 'none'] }],
    ['?label=unlabeled,printed,perdue', { label: ['unlabeled', 'printed'] }],
    ['?borrowerId=b1,b2', { borrowerId: ['b1', 'b2'] }],
    ['?safetyStatus=to_inspect,immobilized', { safetyStatus: ['to_inspect', 'immobilized'] }],
    // Validé le 07/12 : « Non autorisé », le statut effectif calculé, se filtre aussi.
    ['?safetyStatus=not_authorized,authorized', { safetyStatus: ['not_authorized', 'authorized'] }],
    // Plusieurs alertes, séparées par des virgules ; une valeur inconnue ou répétée est ignorée.
    [
      '?alert=obsolescence_n1,obsolescence_n2,end_of_life_passed',
      { alert: ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'] },
    ],
    ['?alert=obsolescence_n1,peut-etre,obsolescence_n1', { alert: ['obsolescence_n1'] }],
    ['?verdict=end_of_life_near', { verdict: 'end_of_life_near' }],
    ['?verdictFilter=not_usable', { verdictFilter: 'not_usable' }],
    ['?verdictFilter=peut-etre', {}],
    [
      '?safetyStatus=disposed&availability=missing',
      { safetyStatus: ['disposed'], availability: ['missing'] },
    ],
    ['?typeId=t1&categoryId=c1', { typeId: ['t1'], categoryId: 'c1' }],
    // Une valeur inconnue est ignorée plutôt que d'envoyer une demande refusée.
    ['?alert=peut-etre&verdict=oui&safetyStatus=x&availability=y', {}],
    ['?q=%20%20', {}],
    ['?alert=,', {}],
  ])('« %s »', (search, filters) => {
    const read = readFilters(new URLSearchParams(search));
    expect(read).toEqual(filters);
    expect(readFilters(writeFilters(read))).toEqual(filters);
  });

  it('les alertes s’écrivent séparées par des virgules', () => {
    expect(inventoryHref({ alert: ['obsolescence_n1', 'end_of_life_passed'] })).toBe(
      '/inventaire?alert=obsolescence_n1%2Cend_of_life_passed',
    );
  });
});

describe('listParams : ce que l’API reçoit', () => {
  it.each<[InventoryFilters, ReturnType<typeof listParams>]>([
    [{}, { includeDisposed: false }],
    [
      { q: 'casque', siteId: ['s1', 's2'] },
      { q: 'casque', siteId: ['s1', 's2'], includeDisposed: false },
    ],
    // Phase B, section 5 : les rebutés sont exclus, sauf si on les demande.
    [{ safetyStatus: ['disposed'] }, { safetyStatus: ['disposed'], includeDisposed: true }],
    [
      { safetyStatus: ['to_inspect', 'disposed'] },
      { safetyStatus: ['to_inspect', 'disposed'], includeDisposed: true },
    ],
    [{ verdict: 'disposed' }, { verdict: 'disposed', includeDisposed: true }],
    [{ alert: ['open_anomaly'] }, { alert: ['open_anomaly'], includeDisposed: false }],
    [{ verdictFilter: 'loanable' }, { verdictFilter: 'loanable', includeDisposed: false }],
  ])('%o', (filters, params) => {
    expect(listParams(filters)).toEqual(params);
  });
});

describe('Échéances : des alertes et le verdict « Fin de vie proche », qui s’additionnent', () => {
  it.each<[InventoryFilters, string[]]>([
    [{}, []],
    [{ alert: ['inspection_overdue'] }, ['inspection_overdue']],
    [
      { alert: ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'] },
      ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'],
    ],
    [{ verdict: 'end_of_life_near' }, ['end_of_life_near']],
    [
      { alert: ['inspection_overdue'], verdict: 'end_of_life_near' },
      ['inspection_overdue', 'end_of_life_near'],
    ],
    // Une alerte venue de l'accueil qui n'est pas une échéance.
    [{ alert: ['open_anomaly'] }, []],
    [{ alert: ['open_anomaly', 'inspection_soon'] }, ['inspection_soon']],
    [{ verdict: 'loanable' }, []],
  ])('%o → %o', (filters, deadlines) => {
    expect(deadlinesOf(filters)).toEqual(deadlines);
  });

  it.each<[InventoryFilters, Parameters<typeof toggleDeadline>[1], InventoryFilters]>([
    [{ siteId: ['s1'] }, 'inspection_overdue', { siteId: ['s1'], alert: ['inspection_overdue'] }],
    // Cocher une deuxième alerte l'ajoute ; la décocher la retire.
    [
      { alert: ['obsolescence_n1'] },
      'obsolescence_n2',
      { alert: ['obsolescence_n1', 'obsolescence_n2'] },
    ],
    [
      { alert: ['obsolescence_n1', 'obsolescence_n2'] },
      'obsolescence_n1',
      { alert: ['obsolescence_n2'] },
    ],
    [{ alert: ['inspection_soon'], typeId: ['t1'] }, 'inspection_soon', { typeId: ['t1'] }],
    // Depuis le 06/12 (H101), « Fin de vie proche » s'ajoute aux alertes, et l'inverse.
    [
      { alert: ['inspection_overdue'] },
      'end_of_life_near',
      { alert: ['inspection_overdue'], verdict: 'end_of_life_near' },
    ],
    [
      { verdict: 'end_of_life_near' },
      'inspection_soon',
      { verdict: 'end_of_life_near', alert: ['inspection_soon'] },
    ],
    [
      { alert: ['inspection_soon'], verdict: 'end_of_life_near' },
      'end_of_life_near',
      { alert: ['inspection_soon'] },
    ],
    [{ verdict: 'end_of_life_near' }, 'end_of_life_near', {}],
    // Cocher une échéance retire l'alerte venue de l'accueil.
    [{ alert: ['open_anomaly'] }, 'end_of_life_passed', { alert: ['end_of_life_passed'] }],
  ])('%o, puis %s → %o', (filters, deadline, next) => {
    expect(toggleDeadline(filters, deadline)).toEqual(next);
  });
});

const names = {
  types: new Map([
    ['t1', 'Baudrier'],
    ['t2', 'Corde à simple'],
  ]),
  sites: new Map([
    ['s1', 'Aplemont'],
    ['s2', 'Descartes'],
  ]),
  categories: new Map([['c1', 'EPI']]),
  locations: new Map([['l1', 'Descartes · Malle ouverture']]),
};

describe('activeFilters : les puces retirables, comme dans InventaireSelectionMobile', () => {
  it.each<[InventoryFilters, string[]]>([
    [{}, []],
    [{ q: 'casque' }, []],
    [
      { typeId: ['t1'], siteId: ['s1'], alert: ['inspection_overdue'] },
      ['Baudrier', 'Aplemont', 'Contrôle échu'],
    ],
    // Une puce par alerte.
    [
      { alert: ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'] },
      ['Obsolescence N-1', 'Obsolescence N-2', 'Date limite dépassée'],
    ],
    [{ categoryId: 'c1', verdict: 'end_of_life_near' }, ['EPI', 'Fin de vie proche']],
    [{ alert: ['open_anomaly'] }, ['Anomalie ouverte']],
    [{ verdict: 'loanable' }, ['Prêtable']],
    [{ verdictFilter: 'usable', siteId: ['s1'] }, ['Aplemont', 'Utilisable']],
    [{ verdictFilter: 'not_usable' }, ['Non utilisable']],
    [{ safetyStatus: ['to_inspect'], availability: ['on_loan'] }, ['À contrôler', 'Emprunté']],
    [{ safetyStatus: ['not_authorized'] }, ['Non autorisé']],
    // Un identifiant que les référentiels ne connaissent pas encore reste retirable.
    [{ typeId: ['inconnu'] }, ['Type']],
    // Demande du 06/12 : une puce par valeur (H101), l'emplacement avec son site (H100),
    // l'étiquette (H105).
    [{ siteId: ['s1', 's2'] }, ['Aplemont', 'Descartes']],
    [{ locationId: ['l1', 'none'] }, ['Descartes · Malle ouverture', 'Sans emplacement']],
    [
      { label: ['unlabeled', 'printed', 'confirmed'] },
      ['À étiqueter', 'Étiquette imprimée', 'Étiquette confirmée'],
    ],
    [
      { label: ['printed'], siteId: ['s2'], locationId: ['l1'], typeId: ['t2'] },
      ['Corde à simple', 'Descartes', 'Descartes · Malle ouverture', 'Étiquette imprimée'],
    ],
  ])('%o → %o', (filters, labels) => {
    expect(activeFilters(filters, names).map((f) => f.label)).toEqual(labels);
  });

  it('retirer une puce enlève son filtre, et lui seul', () => {
    const filters: InventoryFilters = { q: 'bau', typeId: ['t1'], alert: ['inspection_overdue'] };
    const [type, deadline] = activeFilters(filters, names);
    expect(type?.without).toEqual({ q: 'bau', alert: ['inspection_overdue'] });
    expect(deadline?.without).toEqual({ q: 'bau', typeId: ['t1'] });
  });

  it('retirer la puce d’un site garde les autres sites (H101)', () => {
    const chips = activeFilters({ siteId: ['s1', 's2'] }, names);
    expect(chips.map((c) => c.without)).toEqual([{ siteId: ['s2'] }, { siteId: ['s1'] }]);
    expect(chips.map((c) => c.value)).toEqual(['s1', 's2']);
  });

  it('retirer la puce d’une alerte garde les autres', () => {
    const filters: InventoryFilters = { alert: ['obsolescence_n1', 'end_of_life_passed'] };
    const chips = activeFilters(filters, names);
    expect(chips.map((c) => c.without)).toEqual([
      { alert: ['end_of_life_passed'] },
      { alert: ['obsolescence_n1'] },
    ]);
    expect(new Set(chips.map((c) => c.id)).size).toBe(2);
  });
});

const NNBSP = String.fromCharCode(0x202f);

describe('countText : le nombre que donne l’API', () => {
  it.each<[number, boolean, string]>([
    [1612, false, `1${NNBSP}612 équipements, hors rebutés`],
    [1, false, '1 équipement, hors rebutés'],
    [0, false, '0 équipement, hors rebutés'],
    [3, true, '3 équipements'],
  ])('%i, rebutés inclus : %s → %s', (total, includeDisposed, text) => {
    expect(countText(total, includeDisposed)).toBe(text);
  });
});

const item = (over: Partial<EquipmentSummary>): EquipmentSummary => ({
  id: 'e1',
  code: 'BAU-00118',
  typeId: 't1',
  typeCode: 'BAU',
  typeName: 'Baudrier',
  modelName: 'Baudrier réglable, taille M',
  siteId: 's1',
  siteName: 'Aplemont',
  locationName: 'Armoire 2',
  safetyStatus: { status: 'authorized' },
  availability: 'available',
  verdict: { title: 'loanable', usable: true, loanable: true },
  alerts: [],
  labelState: 'confirmed',
  ...over,
});

describe('placeText : la deuxième ligne, d’après InventaireMobile et InventaireSelectionMobile', () => {
  it.each<[Partial<EquipmentSummary>, InventoryFilters, string]>([
    [{}, {}, 'Aplemont · Armoire 2'],
    [{ locationName: undefined }, {}, 'Aplemont'],
    [{ availability: 'on_loan' }, {}, 'Aplemont · Armoire 2 · emprunté'],
    [{ availability: 'missing' }, {}, 'Aplemont · Armoire 2 · introuvable'],
    // Avec le filtre « Contrôle échu », la date échue.
    [
      { nextInspectionDueOn: isoDate('2026-10-12'), alerts: ['inspection_overdue'] },
      { alert: ['inspection_overdue'] },
      'Aplemont · Armoire 2 · échu le 12/10/2026',
    ],
    [
      { nextInspectionDueOn: isoDate('2026-10-12'), alerts: ['inspection_overdue'] },
      {},
      'Aplemont · Armoire 2',
    ],
    // H70 : un emprunt en retard donne sa date de retour prévue, filtré ou non.
    [
      { availability: 'on_loan', loanDueOn: isoDate('2026-11-28'), alerts: ['loan_overdue'] },
      {},
      'Aplemont · Armoire 2 · emprunté · retour le 28/11/26',
    ],
    // À temps aussi, la date de retour prévue s'affiche (réponse du club du 05/12, H81), « retour
    // le » depuis la deuxième demande du 05/12.
    [
      { availability: 'on_loan', loanDueOn: isoDate('2026-12-14'), alerts: [] },
      { alert: ['loan_overdue'] },
      'Aplemont · Armoire 2 · emprunté · retour le 14/12/26',
    ],
    [
      { availability: 'on_loan', loanDueOn: isoDate('2026-12-14'), alerts: [] },
      {},
      'Aplemont · Armoire 2 · emprunté · retour le 14/12/26',
    ],
    // Demande du club du 06/12 (H121) : la date en JJ/MM/AA, puis l'emprunteur si l'API le donne
    // (borrower.read) ; sans emplacement, la ligne s'en passe.
    [
      {
        availability: 'on_loan',
        locationName: 'Coffre',
        loanDueOn: isoDate('2026-12-12'),
        loanBorrowerShortName: 'L. Bernard',
      },
      {},
      'Aplemont · Coffre · emprunté · retour le 12/12/26 · L. Bernard',
    ],
    [
      {
        availability: 'on_loan',
        locationName: undefined,
        loanDueOn: isoDate('2026-12-12'),
        loanBorrowerShortName: 'L. Bernard',
      },
      {},
      'Aplemont · emprunté · retour le 12/12/26 · L. Bernard',
    ],
    // Sans la permission de l'annuaire, l'API ne le donne pas : la ligne s'arrête à la date.
    [
      { availability: 'on_loan', locationName: 'Coffre', loanDueOn: isoDate('2026-12-12') },
      {},
      'Aplemont · Coffre · emprunté · retour le 12/12/26',
    ],
  ])('%o, filtres %o → %s', (over, filters, text) => {
    expect(placeText(item(over), filters)).toBe(text);
  });
});

describe('listSeriesText : la place d’une fiche ouverte depuis l’inventaire (OPS-02, 04/12)', () => {
  it.each<
    [string, { position?: number; total: number }, Parameters<typeof readFilters>[0], string]
  >([
    [
      'un filtre de site et une échéance',
      { position: 3, total: 12 },
      new URLSearchParams('siteId=s1&alert=inspection_overdue'),
      '3 sur 12 · Filtre : Aplemont, Contrôle échu',
    ],
    [
      'deux sites et un type (H101)',
      { position: 2, total: 5 },
      new URLSearchParams('siteId=s1,s2&typeId=t2'),
      '2 sur 5 · Filtre : Corde à simple, Aplemont ou Descartes',
    ],
    [
      'deux échéances, dont Fin de vie proche',
      { position: 1, total: 4 },
      new URLSearchParams('alert=inspection_overdue&verdict=end_of_life_near'),
      '1 sur 4 · Filtre : Contrôle échu ou Fin de vie proche',
    ],
    [
      'une recherche',
      { position: 1, total: 2 },
      new URLSearchParams('q=bau'),
      '1 sur 2 · Filtre : « bau »',
    ],
    [
      'sans filtre',
      { position: 40, total: 1612 },
      new URLSearchParams(),
      "40 sur 1 612 · Tout l'inventaire",
    ],
    [
      'sortie de la liste',
      { total: 11 },
      new URLSearchParams('safetyStatus=immobilized'),
      'Plus dans la liste de 11 · Filtre : Immobilisé',
    ],
  ])('%s', (_label, place, params, text) => {
    expect(listSeriesText(place, readFilters(params), names)).toBe(text);
  });
});

describe('Le tri sort des filtres (demande du club du 05/12, [HYPOTHÈSE H92])', () => {
  it.each([
    [undefined, 'Trier, actuellement : identifiant'],
    ['site', 'Trier, actuellement : site'],
    ['end_of_life', 'Trier, actuellement : obsolescence la plus proche'],
    ['name', 'Trier, actuellement : nom du matériel'],
  ] as const)('%s : « %s »', (sort, label) => {
    expect(sortButtonLabel(sort).replace(/\s/g, ' ')).toBe(label);
  });
});

describe('Les intitulés des groupes, triée par obsolescence ([HYPOTHÈSE H93])', () => {
  const rows = (...groups: (EquipmentSummary['obsolescenceGroup'] | undefined)[]) =>
    groups.map((g, k) => item({ code: `BAU-0000${String(k + 1)}`, obsolescenceGroup: g }));
  const headings = (list: ReturnType<typeof withGroupHeadings>) => list.map((r) => r.heading ?? '');

  it('un intitulé devant la première ligne de chaque groupe, que l’API donne', () => {
    expect(
      headings(
        withGroupHeadings(
          rows('end_of_life_passed', 'obsolescence_n1', 'obsolescence_n1', 'other', 'other'),
          'end_of_life',
        ),
      ),
    ).toEqual(['Date limite dépassée', 'Obsolescence N-1', '', 'Autres équipements', '']);
  });

  it('un groupe absent n’a pas d’intitulé', () => {
    expect(headings(withGroupHeadings(rows('obsolescence_n2', 'other'), 'end_of_life'))).toEqual([
      'Obsolescence N-2',
      'Autres équipements',
    ]);
  });

  it.each([
    ['aucune ligne des échéances d’obsolescence', rows('other', 'other'), 'end_of_life'],
    ['un autre tri', rows('end_of_life_passed', 'other'), 'site'],
    ['le tri par défaut', rows('end_of_life_passed', 'other'), undefined],
  ] as const)('pas d’intitulé : %s', (_label, list, sort) => {
    expect(headings(withGroupHeadings(list, sort))).toEqual(['', '']);
  });
});

describe('Plusieurs valeurs par filtre (demande du 06/12, H100, H101)', () => {
  it('cocher ajoute la valeur, décocher la retire ; plus de valeur, plus de filtre', () => {
    const one = toggleValue({}, 'siteId', 's1');
    expect(one).toEqual({ siteId: ['s1'] });
    const two = toggleValue(one, 'siteId', 's2');
    expect(two).toEqual({ siteId: ['s1', 's2'] });
    expect(toggleValue(two, 'siteId', 's1')).toEqual({ siteId: ['s2'] });
    expect(toggleValue(one, 'siteId', 's1')).toEqual({});
  });

  const sites = [
    { id: 's1', locations: [{ id: 'l-coffre' }] },
    { id: 's2', locations: [{ id: 'l1' }] },
    { id: 's3', locations: [] },
  ];

  it('Emplacement montre les emplacements des sites choisis, ou de tous ; pas les sites sans emplacement', () => {
    expect(locationGroups(sites, {}).map((s) => s.id)).toEqual(['s1', 's2']);
    expect(locationGroups(sites, { siteId: ['s2', 's3'] }).map((s) => s.id)).toEqual(['s2']);
  });

  it('décocher un site retire ses emplacements cochés, pas « Sans emplacement »', () => {
    const filters: InventoryFilters = {
      siteId: ['s1', 's2'],
      locationId: ['l-coffre', 'l1', 'none'],
    };
    expect(toggleSite(filters, 's1', sites)).toEqual({
      siteId: ['s2'],
      locationId: ['l1', 'none'],
    });
    expect(toggleSite({ siteId: ['s1'], locationId: ['l-coffre'] }, 's2', sites)).toEqual({
      siteId: ['s1', 's2'],
      locationId: ['l-coffre'],
    });
    // Plus aucun site choisi : tous les emplacements redeviennent visibles, rien n'est retiré.
    expect(toggleSite({ siteId: ['s1'], locationId: ['l1'] }, 's1', sites)).toEqual({
      locationId: ['l1'],
    });
  });

  it('le filtre en mots : « ou » au sein d’un filtre, virgules entre filtres', () => {
    expect(
      filterText({ siteId: ['s1', 's2'], label: ['unlabeled', 'printed'], typeId: ['t1'] }, names),
    ).toEqual(['Baudrier', 'Aplemont ou Descartes', 'À étiqueter ou Étiquette imprimée']);
  });
});
