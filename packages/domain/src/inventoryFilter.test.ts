/**
 * Les filtres de l'inventaire, modifiés le 06/12 ([VALIDÉ le 06/12], H100, H101) : au sein d'un
 * filtre, les valeurs s'additionnent ; entre filtres, elles se cumulent.
 */
import { describe, expect, it } from 'vitest';
import {
  NO_LOCATION,
  matchesInventoryFilter,
  type FilterableEquipment,
  type InventoryFilter,
} from './inventoryFilter';

const DESCARTES = 'site-descartes';
const GONNEVILLE = 'site-gonneville';
const APLEMONT = 'site-aplemont';
const MALLE = 'loc-malle-ouverture';
const COFFRE = 'loc-coffre';
const CORDE = 'type-corde';
const DEGAINE = 'type-degaine';

const base: FilterableEquipment = {
  typeId: CORDE,
  categoryId: 'cat-cordes',
  siteId: DESCARTES,
  locationId: MALLE,
  safetyStatus: 'authorized',
  availability: 'available',
  labelState: 'confirmed',
  alerts: [],
  verdict: { title: 'loanable', usable: true, loanable: true },
};

const eq = (over: Partial<FilterableEquipment>): FilterableEquipment => ({ ...base, ...over });

describe('matchesInventoryFilter', () => {
  it.each<[string, FilterableEquipment, InventoryFilter, boolean]>([
    // Sans filtre, tout passe ; une liste vide ne filtre pas.
    ['aucun filtre', base, {}, true],
    ['listes vides', base, { siteIds: [], typeIds: [], alerts: [], verdictTitles: [] }, true],

    // Au sein d'un filtre : « ou ».
    [
      'Site : Descartes ou Gonneville, à Descartes',
      base,
      { siteIds: [DESCARTES, GONNEVILLE] },
      true,
    ],
    [
      'Site : Descartes ou Gonneville, à Gonneville',
      eq({ siteId: GONNEVILLE, locationId: undefined }),
      { siteIds: [DESCARTES, GONNEVILLE] },
      true,
    ],
    [
      'Site : Descartes ou Gonneville, à Aplemont',
      eq({ siteId: APLEMONT }),
      { siteIds: [DESCARTES, GONNEVILLE] },
      false,
    ],
    [
      'Type : corde ou dégaine, une dégaine',
      eq({ typeId: DEGAINE }),
      { typeIds: [CORDE, DEGAINE] },
      true,
    ],
    [
      'Statut : à contrôler ou immobilisé, autorisé',
      base,
      { safetyStatuses: ['to_inspect', 'immobilized'] },
      false,
    ],
    [
      'Statut : à contrôler ou immobilisé, immobilisé',
      eq({ safetyStatus: 'immobilized' }),
      { safetyStatuses: ['to_inspect', 'immobilized'] },
      true,
    ],
    [
      'Disponibilité : emprunté ou introuvable, introuvable',
      eq({ availability: 'missing' }),
      { availabilities: ['on_loan', 'missing'] },
      true,
    ],
    [
      'Emprunteur : l’un ou l’autre, emprunté par le second',
      eq({ availability: 'on_loan', borrowerId: 'b2' }),
      { borrowerIds: ['b1', 'b2'] },
      true,
    ],
    ['Emprunteur choisi, rien en cours', base, { borrowerIds: ['b1'] }, false],
    ['Catégorie', base, { categoryIds: ['cat-cordes'] }, true],

    // Entre filtres : « et ».
    [
      'Site Descartes ou Gonneville et Type dégaine, une corde',
      base,
      { siteIds: [DESCARTES, GONNEVILLE], typeIds: [DEGAINE] },
      false,
    ],
    [
      'Site Descartes ou Gonneville et Type corde, une corde de Descartes',
      base,
      { siteIds: [DESCARTES, GONNEVILLE], typeIds: [CORDE] },
      true,
    ],

    // Emplacement (H100) : des emplacements et « Sans emplacement », combinés avec Site.
    ['Emplacement : Malle ouverture', base, { locationIds: [MALLE] }, true],
    ['Emplacement : Coffre, dans la Malle', base, { locationIds: [COFFRE] }, false],
    ['Sans emplacement, dans la Malle', base, { locationIds: [NO_LOCATION] }, false],
    [
      'Sans emplacement, sur le site sans emplacement',
      eq({ locationId: undefined }),
      { locationIds: [NO_LOCATION] },
      true,
    ],
    [
      'Coffre ou sans emplacement, sans emplacement',
      eq({ locationId: undefined }),
      { locationIds: [COFFRE, NO_LOCATION] },
      true,
    ],
    [
      'Site Aplemont et Emplacement Malle ouverture (Descartes) : aucun',
      base,
      { siteIds: [APLEMONT], locationIds: [MALLE] },
      false,
    ],
    [
      'Site Gonneville et Sans emplacement, à Gonneville sans emplacement',
      eq({ siteId: GONNEVILLE, locationId: undefined }),
      { siteIds: [GONNEVILLE], locationIds: [NO_LOCATION] },
      true,
    ],

    // Étiquette (H105) : à étiqueter, imprimée, confirmée.
    ['Étiquette : à étiqueter, confirmée', base, { labelStates: ['unlabeled'] }, false],
    [
      'Étiquette : à étiqueter ou imprimée, imprimée',
      eq({ labelState: 'printed' }),
      { labelStates: ['unlabeled', 'printed'] },
      true,
    ],

    // Échéances : alertes et « Fin de vie proche » s'additionnent.
    [
      'Contrôle échu ou N-1, porte N-1',
      eq({ alerts: ['obsolescence_n1'] }),
      { alerts: ['inspection_overdue', 'obsolescence_n1'] },
      true,
    ],
    ['Contrôle échu, sans alerte', base, { alerts: ['inspection_overdue'] }, false],
    [
      'Contrôle échu ou Fin de vie proche, en fin de vie proche',
      eq({ verdict: { title: 'end_of_life_near', usable: true, loanable: true } }),
      { alerts: ['inspection_overdue'], verdictTitles: ['end_of_life_near'] },
      true,
    ],
    [
      'Contrôle échu ou Fin de vie proche, contrôle échu',
      eq({ alerts: ['inspection_overdue'] }),
      { alerts: ['inspection_overdue'], verdictTitles: ['end_of_life_near'] },
      true,
    ],
    ['Fin de vie proche seule, prêtable', base, { verdictTitles: ['end_of_life_near'] }, false],

    // Verdict : un seul choix, ses valeurs s'emboîtent (H33).
    ['Verdict Utilisable, prêtable', base, { verdictFilter: 'usable' }, true],
    [
      'Verdict Prêtable, prêtable mais réservé',
      eq({ availability: 'reserved' }),
      { verdictFilter: 'loanable' },
      false,
    ],
    [
      'Verdict Non utilisable et Site Descartes, non utilisable à Descartes',
      eq({ verdict: { title: 'immobilized', usable: false, loanable: false } }),
      { verdictFilter: 'not_usable', siteIds: [DESCARTES] },
      true,
    ],
  ])('%s → %s', (_case, equipment, filter, expected) => {
    expect(matchesInventoryFilter(equipment, filter)).toBe(expected);
  });

  it('ajouter une valeur à un filtre n’enlève jamais un équipement de la liste', () => {
    const parc = [
      base,
      eq({ siteId: GONNEVILLE, locationId: undefined }),
      eq({ siteId: APLEMONT, locationId: COFFRE, typeId: DEGAINE }),
    ];
    const count = (filter: InventoryFilter) =>
      parc.filter((e) => matchesInventoryFilter(e, filter)).length;
    expect(count({ siteIds: [DESCARTES] })).toBe(1);
    expect(count({ siteIds: [DESCARTES, GONNEVILLE] })).toBe(2);
    expect(count({ siteIds: [DESCARTES, GONNEVILLE, APLEMONT] })).toBe(3);
    // Un filtre de plus ne peut que restreindre.
    expect(count({ siteIds: [DESCARTES, GONNEVILLE, APLEMONT], typeIds: [DEGAINE] })).toBe(1);
  });
});
