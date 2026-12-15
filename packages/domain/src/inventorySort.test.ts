import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  INVENTORY_SORTS,
  OBSOLESCENCE_GROUPS,
  obsolescenceGroup,
  sortInventory,
  type SortableEquipment,
} from './inventorySort';

const row = (
  code: string,
  siteName: string,
  modelName: string,
  endOfLifeOn?: string,
): SortableEquipment => ({
  code,
  siteName,
  modelName,
  ...(endOfLifeOn ? { endOfLifeOn: d(endOfLifeOn) } : {}),
});

const rows = [
  row('COR-00030', 'Louis Blanc', 'Corde 9,8 mm', '2030-01-01'),
  row('BAU-00012', 'Saint Jo', 'baudrier Ascent'),
  row('BAU-00002', 'Aplemont', 'Baudrier Ascent', '2027-05-01'),
  row('CAS-00020', 'Aplemont', 'Casque Élios', '2027-05-01'),
  row('MOU-00040', 'Descartes', 'Mousqueton droit'),
  row('CAS-00021', 'Louis Blanc', 'Casque Elios', '2026-12-20'),
];

describe('Tri de l’inventaire (demande du club du 05/12)', () => {
  it.each([
    ['code', ['BAU-00002', 'BAU-00012', 'CAS-00020', 'CAS-00021', 'COR-00030', 'MOU-00040']],
    // Site, puis identifiant.
    ['site', ['BAU-00002', 'CAS-00020', 'MOU-00040', 'CAS-00021', 'COR-00030', 'BAU-00012']],
    // La date limite la plus tôt d'abord, sans date à la fin ; à égalité, l'identifiant.
    ['end_of_life', ['CAS-00021', 'BAU-00002', 'CAS-00020', 'COR-00030', 'BAU-00012', 'MOU-00040']],
    // Nom du matériel, sans accents ni majuscules ; à égalité, l'identifiant.
    ['name', ['BAU-00002', 'BAU-00012', 'CAS-00020', 'CAS-00021', 'COR-00030', 'MOU-00040']],
  ] as const)('%s : %o', (sort, expected) => {
    expect(sortInventory(rows, sort).map((r) => r.code)).toEqual(expected);
  });

  it('ne change pas la liste reçue', () => {
    const before = rows.map((r) => r.code);
    sortInventory(rows, 'site');
    expect(rows.map((r) => r.code)).toEqual(before);
  });

  it('quatre tris, l’identifiant d’abord : c’est le tri par défaut ; le nom avant l’obsolescence (12/12)', () => {
    expect(INVENTORY_SORTS).toEqual(['code', 'site', 'name', 'end_of_life']);
  });
});

describe('Groupes de l’inventaire trié par obsolescence (demande du club du 05/12)', () => {
  it.each([
    // alertes de la ligne, groupe
    [['end_of_life_passed', 'inspection_overdue'], 'end_of_life_passed'],
    [['inspection_soon', 'obsolescence_n1'], 'obsolescence_n1'],
    [['obsolescence_n2', 'record_incomplete'], 'obsolescence_n2'],
    [['inspection_overdue'], 'other'],
    [['record_incomplete'], 'other'],
    [[], 'other'],
  ] as const)('%o : %s', (alerts, group) => {
    expect(obsolescenceGroup(alerts)).toBe(group);
  });

  it('l’ordre des groupes est celui de la liste : dépassée, N-1, N-2, les autres', () => {
    expect(OBSOLESCENCE_GROUPS).toEqual([
      'end_of_life_passed',
      'obsolescence_n1',
      'obsolescence_n2',
      'other',
    ]);
  });
});
