/**
 * P8 · Décider après une anomalie : les quatre décisions d'une personne habilitée (RM-05, RM-15,
 * section 4, RM-06) et la validation du rebut par un administrateur. Tables de cas.
 */
import { describe, expect, it } from 'vitest';
import {
  ANOMALY_DECISIONS,
  DECISION_OUTCOMES,
  DECISION_PERMISSION,
  backFromMaintenance,
  decisionRefusal,
  disposalTransition,
  maintenanceRefusal,
  possibleDecisions,
  replacementRefusal,
  returnToServiceRefusal,
  setStatusAfterReplacement,
  statusAfterDisposalCancellation,
  type ReplacementCandidate,
} from './anomaly';
import { AVAILABILITIES, SAFETY_STATUSES } from './statuses';

describe('Les décisions (P8, étape 2)', () => {
  it('les quatre de la phase B, puis « Clore, reste en service » (Q80, proposition du 15/12)', () => {
    expect(ANOMALY_DECISIONS).toEqual([
      'return_to_service',
      'replace_component',
      'send_to_maintenance',
      'propose_disposal',
      'close_in_service',
    ]);
  });

  it.each([
    ['return_to_service', 'returned_to_service', 'inspection.record'],
    // [HYPOTHÈSE H45] P8 : l'acteur est la personne habilitée EPI.
    ['replace_component', 'component_replaced', 'inspection.record'],
    ['send_to_maintenance', 'sent_to_maintenance', 'inspection.record'],
    // Phase B, section 7 : proposer un rebut, permission de l'éditeur.
    ['propose_disposal', 'disposal_proposed', 'disposal.propose'],
    // [PROPOSITION du 15/12] Q80 : une personne habilitée EPI.
    ['close_in_service', 'closed_in_service', 'inspection.record'],
  ] as const)('%s : décision notée %s, permission %s', (decision, outcome, permission) => {
    expect(DECISION_OUTCOMES[decision]).toBe(outcome);
    expect(DECISION_PERMISSION[decision]).toBe(permission);
  });
});

describe('Les suites possibles selon l’état (audit du club du 12/12)', () => {
  const state = (immobilized: boolean, isSet = false, attachedComponent = false) => ({
    immobilized,
    isSet,
    attachedComponent,
  });

  it.each([
    // RM-05, [VALIDÉ le 12/12] : remettre en service, seulement un équipement immobilisé.
    ['immobilisé', state(true), 'return_to_service', undefined],
    ['pas immobilisé (anomalie mineure)', state(false), 'return_to_service', 'not_immobilized'],
    ['ensemble immobilisé', state(true, true), 'return_to_service', undefined],
    // RM-15 : remplacer un composant, seulement dans un ensemble.
    ['ensemble', state(false, true), 'replace_component', undefined],
    [
      'composant rattaché, contrôlé avec son ensemble',
      state(true, true, true),
      'replace_component',
      undefined,
    ],
    ['pas un ensemble', state(true), 'replace_component', 'not_a_set'],
    // Section 4 : la maintenance, toujours.
    ['immobilisé', state(true), 'send_to_maintenance', undefined],
    ['pas immobilisé', state(false), 'send_to_maintenance', undefined],
    // [HYPOTHÈSE H47] un composant rattaché se rebute en le remplaçant.
    ['équipement seul', state(false), 'propose_disposal', undefined],
    ['ensemble', state(true, true), 'propose_disposal', undefined],
    ['composant rattaché', state(true, true, true), 'propose_disposal', 'attached_component'],
    // [PROPOSITION du 15/12] Q80 : clore, seulement un équipement non immobilisé (rien ne se lève,
    // RM-04) ; un équipement immobilisé revient par la remise en service (RM-05).
    ['pas immobilisé (anomalie mineure)', state(false), 'close_in_service', undefined],
    ['composant pas immobilisé', state(false, true, true), 'close_in_service', undefined],
    ['immobilisé', state(true), 'close_in_service', 'immobilized'],
    ['ensemble immobilisé', state(true, true), 'close_in_service', 'immobilized'],
  ] as const)('%s : %s → %s', (_label, s, decision, expected) => {
    expect(decisionRefusal(decision, s)).toBe(expected);
  });

  it.each([
    [
      'baudrier immobilisé',
      state(true),
      ['return_to_service', 'send_to_maintenance', 'propose_disposal'],
    ],
    // Une anomalie mineure laisse l'équipement utilisable : rien à remettre en service.
    [
      'baudrier pas immobilisé',
      state(false),
      ['send_to_maintenance', 'propose_disposal', 'close_in_service'],
    ],
    [
      'dégaine immobilisée',
      state(true, true),
      ['return_to_service', 'replace_component', 'send_to_maintenance', 'propose_disposal'],
    ],
    [
      'mousqueton immobilisé dans sa dégaine',
      state(true, true, true),
      ['return_to_service', 'replace_component', 'send_to_maintenance'],
    ],
    [
      'mousqueton pas immobilisé dans sa dégaine',
      state(false, true, true),
      ['replace_component', 'send_to_maintenance', 'close_in_service'],
    ],
  ] as const)('%s → %j', (_label, s, expected) => {
    expect(possibleDecisions(s)).toEqual(expected);
  });
});

describe('RM-05 : la remise en service exige un contrôle conforme', () => {
  it.each([
    ['aucun contrôle pour cette anomalie', undefined, 'inspection_missing'],
    [
      'le dernier contrôle est non conforme : l’anomalie reste ouverte',
      'non_compliant',
      'inspection_non_compliant',
    ],
    ['le dernier contrôle est conforme', 'compliant', undefined],
  ] as const)('%s → %s', (_label, latest, expected) => {
    expect(returnToServiceRefusal(latest)).toBe(expected);
  });
});

describe('RM-15 : remplacer un composant de l’ensemble', () => {
  const SET = 'deg-63';
  const removed = { typeId: 'MOU', parentId: SET };
  const free: ReplacementCandidate = {
    typeId: 'MOU',
    safetyStatus: 'authorized',
    availability: 'available',
    disposalOpen: false,
    openAnomaly: false,
  };

  it.each<
    [string, { typeId: string; parentId?: string }, ReplacementCandidate, string | undefined]
  >([
    ['un mousqueton libre, autorisé, disponible', removed, free, undefined],
    [
      'le composant retiré n’est pas dans cet ensemble',
      { typeId: 'MOU', parentId: 'deg-64' },
      free,
      'not_attached',
    ],
    ['le composant retiré n’est rattaché à rien', { typeId: 'MOU' }, free, 'not_attached'],
    ['le nouveau est d’un autre type', removed, { ...free, typeId: 'SAN' }, 'other_type'],
    [
      'le nouveau est rattaché à un autre ensemble',
      removed,
      { ...free, parentId: 'deg-64' },
      'attached',
    ],
    // RM-04 : un composant restreint n'entre pas dans un ensemble.
    [
      'le nouveau est à contrôler',
      removed,
      { ...free, safetyStatus: 'to_inspect' },
      'not_authorized',
    ],
    [
      'le nouveau est immobilisé',
      removed,
      { ...free, safetyStatus: 'immobilized' },
      'not_authorized',
    ],
    ['le nouveau est rebuté', removed, { ...free, safetyStatus: 'disposed' }, 'not_authorized'],
    ['le nouveau est emprunté', removed, { ...free, availability: 'on_loan' }, 'not_available'],
    [
      'le nouveau est en maintenance',
      removed,
      { ...free, availability: 'in_maintenance' },
      'not_available',
    ],
    ['un rebut du nouveau est proposé', removed, { ...free, disposalOpen: true }, 'disposal_open'],
    ['le nouveau a une anomalie ouverte', removed, { ...free, openAnomaly: true }, 'open_anomaly'],
  ])('%s → %s', (_label, from, to, expected) => {
    expect(replacementRefusal(from, SET, to)).toBe(expected);
  });

  it.each([
    // Section 4 : « contrôle conforme après remplacement de composant » ; RM-04, rien ne lève seul.
    ['authorized', 'immobilized'],
    ['to_inspect', 'immobilized'],
    ['immobilized', 'immobilized'],
    ['disposed', 'disposed'],
  ] as const)('ensemble %s : après le remplacement, %s', (before, after) => {
    expect(setStatusAfterReplacement(before)).toBe(after);
  });

  it('le résultat ne lève jamais une restriction (RM-04)', () => {
    const rank = { authorized: 0, to_inspect: 1, immobilized: 2, disposed: 3 } as const;
    for (const status of SAFETY_STATUSES) {
      expect(rank[setStatusAfterReplacement(status)]).toBeGreaterThanOrEqual(rank[status]);
    }
  });
});

describe('Section 4 : envoyer en maintenance', () => {
  it.each(AVAILABILITIES.map((a) => [a, a === 'available' ? undefined : 'not_available'] as const))(
    'disponibilité %s → %s',
    (availability, expected) => {
      expect(maintenanceRefusal(availability)).toBe(expected);
    },
  );
});

describe('H46 : le retour de maintenance (section 4)', () => {
  it.each([
    // statut, EPI qui se contrôle, statut au retour, anomalie rouverte
    ['immobilized', true, 'immobilized', true],
    ['immobilized', false, 'immobilized', true],
    ['authorized', true, 'to_inspect', false],
    ['authorized', false, 'authorized', false],
    ['to_inspect', true, 'to_inspect', false],
    ['to_inspect', false, 'to_inspect', false],
    ['disposed', true, 'disposed', false],
  ] as const)(
    '%s, EPI contrôlé : %s → disponible, %s ; anomalie rouverte : %s',
    (safetyStatus, inspectedPpe, expected, reopenAnomaly) => {
      expect(
        backFromMaintenance({ availability: 'in_maintenance', safetyStatus, inspectedPpe }),
      ).toEqual({ availability: 'available', safetyStatus: expected, reopenAnomaly });
    },
  );

  it.each([
    // ensemble, composant de l'anomalie, statut de l'ensemble au retour, anomalie rouverte
    ['authorized', 'immobilized', 'to_inspect', true],
    ['immobilized', 'immobilized', 'immobilized', true],
    ['authorized', 'authorized', 'to_inspect', false],
    ['to_inspect', 'to_inspect', 'to_inspect', false],
  ] as const)(
    'RM-29 : ensemble %s, composant %s → ensemble %s ; anomalie rouverte : %s',
    (safetyStatus, componentStatus, expected, reopenAnomaly) => {
      expect(
        backFromMaintenance({
          availability: 'in_maintenance',
          safetyStatus,
          inspectedPpe: true,
          componentStatus,
        }),
      ).toEqual({ availability: 'available', safetyStatus: expected, reopenAnomaly });
    },
  );

  it.each(AVAILABILITIES.filter((a) => a !== 'in_maintenance'))(
    'disponibilité %s : pas en maintenance, refusé',
    (availability) => {
      expect(
        backFromMaintenance({ availability, safetyStatus: 'authorized', inspectedPpe: true }),
      ).toEqual({ refusal: 'not_in_maintenance' });
    },
  );

  it('RM-04 : le retour ne lève jamais un statut', () => {
    const order = ['authorized', 'to_inspect', 'immobilized', 'disposed'];
    for (const safetyStatus of SAFETY_STATUSES) {
      for (const inspectedPpe of [true, false]) {
        const back = backFromMaintenance({
          availability: 'in_maintenance',
          safetyStatus,
          inspectedPpe,
        });
        if ('refusal' in back) throw new Error('refus inattendu');
        expect(order.indexOf(back.safetyStatus)).toBeGreaterThanOrEqual(
          order.indexOf(safetyStatus),
        );
      }
    }
  });
});

describe('RM-06 : le rebut proposé, validé, refusé ou annulé', () => {
  it.each([
    ['proposed', 'approve', 'approved'],
    ['proposed', 'refuse', 'refused'],
    ['approved', 'cancel', 'cancelled'],
    // Seul un rebut proposé se valide ou se refuse ; seul un rebut validé s'annule.
    ['proposed', 'cancel', undefined],
    ['approved', 'approve', undefined],
    ['approved', 'refuse', undefined],
    ['refused', 'approve', undefined],
    ['refused', 'cancel', undefined],
    ['cancelled', 'approve', undefined],
    ['cancelled', 'cancel', undefined],
  ] as const)('%s, puis %s → %s', (status, action, expected) => {
    expect(disposalTransition(status, action)).toBe(expected);
  });

  it.each([
    // Section 4 : « Rebuté → statut précédent », par annulation motivée.
    ['immobilized', 'immobilized'],
    ['authorized', 'authorized'],
    ['to_inspect', 'to_inspect'],
    // [HYPOTHÈSE H47] Statut précédent inconnu : immobilisé, le plus restrictif hors rebut (RM-04).
    [undefined, 'immobilized'],
    ['disposed', 'immobilized'],
  ] as const)('annulé, statut avant le rebut %s → %s', (previous, expected) => {
    expect(statusAfterDisposalCancellation(previous)).toBe(expected);
  });
});
