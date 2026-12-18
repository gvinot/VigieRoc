import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS, type Permission } from './access';
import {
  BASKET_ACTIONS,
  basketActions,
  moveRefusal,
  remainingInBasket,
  type MoveState,
} from './basket';

describe('Décision du 12/12 : les actions groupées du panier, selon les permissions', () => {
  it.each([
    // profil, permissions, habilité, actions
    [
      'administrateur habilité',
      ROLE_PERMISSIONS.administrator,
      true,
      ['loan', 'return', 'hand_over', 'move', 'print_labels', 'inspect'],
    ],
    [
      'responsable du matériel habilité',
      ROLE_PERMISSIONS.equipment_manager,
      true,
      ['loan', 'return', 'hand_over', 'move', 'print_labels', 'inspect'],
    ],
    // Contrôler demande une habilitation EPI valide ce jour, pas seulement la permission.
    [
      'responsable du matériel sans habilitation',
      ROLE_PERMISSIONS.equipment_manager,
      false,
      ['loan', 'return', 'hand_over', 'move', 'print_labels'],
    ],
    // Q93 (18/12) : l'encadrant imprime les étiquettes (`label.print`).
    [
      'encadrant habilité',
      ROLE_PERMISSIONS.instructor,
      true,
      ['loan', 'return', 'hand_over', 'move', 'print_labels', 'inspect'],
    ],
    // H197 : sans action groupée, pas de panier.
    ['président habilité', ROLE_PERMISSIONS.president, true, []],
    ['trésorier', ROLE_PERMISSIONS.treasurer, false, []],
    ['adhérent', ROLE_PERMISSIONS.member, false, []],
  ] as const)('%s : %j', (_label, permissions, qualified, expected) => {
    expect(basketActions(permissions, qualified)).toEqual(expected);
  });

  it.each([
    // permission seule, habilité, action
    ['loan.write', false, ['loan', 'return', 'hand_over']],
    ['movement.write', false, ['move']],
    ['label.print', false, ['print_labels']],
    // Q93 : modifier les équipements ne suffit plus pour imprimer.
    ['equipment.write', false, []],
    ['inspection.record', true, ['inspect']],
    ['inspection.record', false, []],
  ] as const)('%s, habilité %s : %j', (permission, qualified, expected) => {
    expect(basketActions([permission as Permission], qualified)).toEqual(expected);
  });

  it('les actions gardent l’ordre de l’écran', () => {
    expect(basketActions(ROLE_PERMISSIONS.administrator, true)).toEqual([...BASKET_ACTIONS]);
  });
});

describe('OPS-10 : ce qui empêche un mouvement', () => {
  const base: MoveState = {
    safetyStatus: 'authorized',
    availability: 'available',
    attached: false,
    siteId: 'aplemont',
    locationId: 'coffre',
  };
  const ailleurs = { siteId: 'louis-blanc' };

  it.each([
    // cas, état, destination, refus
    ['disponible, vers un autre site', {}, ailleurs, undefined],
    ['réservé', { availability: 'reserved' }, ailleurs, undefined],
    // Comme l'action « Déplacer » de la fiche : en maintenance, il se déplace.
    ['en maintenance', { availability: 'in_maintenance' }, ailleurs, undefined],
    ['immobilisé', { safetyStatus: 'immobilized' }, ailleurs, undefined],
    ['à contrôler', { safetyStatus: 'to_inspect' }, ailleurs, undefined],
    ['rebuté', { safetyStatus: 'disposed' }, ailleurs, 'disposed'],
    ['composant rattaché', { attached: true }, ailleurs, 'attached_component'],
    ['emprunté', { availability: 'on_loan' }, ailleurs, 'on_loan'],
    // Le premier refus l'emporte : rebuté avant emprunté.
    [
      'rebuté et emprunté',
      { safetyStatus: 'disposed', availability: 'on_loan' },
      ailleurs,
      'disposed',
    ],
    // H198 : déjà à ce lieu.
    ['même site, même emplacement', {}, { siteId: 'aplemont', locationId: 'coffre' }, 'same_place'],
    ['même site, autre emplacement', {}, { siteId: 'aplemont', locationId: 'mur' }, undefined],
    ['même site, sans emplacement', {}, { siteId: 'aplemont' }, undefined],
    [
      'sans emplacement, vers le même site sans emplacement',
      { locationId: undefined },
      { siteId: 'aplemont' },
      'same_place',
    ],
    // Sans destination (la fiche), seuls les trois premiers refus comptent.
    ['sans destination', {}, undefined, undefined],
    ['sans destination, emprunté', { availability: 'on_loan' }, undefined, 'on_loan'],
  ] as const)('%s : %s', (_label, change, target, expected) => {
    expect(moveRefusal({ ...base, ...change }, target)).toBe(expected);
  });
});

describe('Décision du 12/12 : ce qui reste au panier après une action', () => {
  it.each([
    // panier, traités, reste
    [['A', 'B', 'C'], ['A', 'C'], ['B']],
    [['A', 'B', 'C'], ['A', 'B', 'C'], []],
    [['A', 'B', 'C'], [], ['A', 'B', 'C']],
    // Un équipement traité hors du panier n'y était pas : rien ne change.
    [['A', 'B'], ['Z'], ['A', 'B']],
    // L'ordre du panier reste.
    [['C', 'A', 'B'], ['A'], ['C', 'B']],
  ] as const)('%j moins %j : %j', (basket, processed, expected) => {
    expect(remainingInBasket(basket, processed)).toEqual(expected);
  });
});
