import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  INSPECTION_ITEM_RESULTS,
  checklistGaps,
  effectiveStatus,
  inspectionKind,
  inspectionRefusal,
  inspectionResult,
  nextInspectionDue,
  safetyStatusAfterInspection,
  type InspectionItemResult,
  type InspectionRefusalInput,
  type SafetyState,
} from './inspection';
import { SAFETY_STATUSES, type SafetyStatus } from './statuses';

describe('RM-30 : prochaine échéance de contrôle', () => {
  it('ajoute 12 mois par défaut', () => {
    expect(nextInspectionDue(d('2026-10-12'))).toBe('2027-10-12');
  });
  it('suit la périodicité du modèle de contrôle', () => {
    expect(nextInspectionDue(d('2026-10-12'), 6)).toBe('2027-04-12');
  });
  it('un contrôle le 29 février donne une échéance au 28 février, au plus tôt', () => {
    expect(nextInspectionDue(d('2024-02-29'))).toBe('2025-02-28');
  });
});

describe('Statut effectif (phase C)', () => {
  const today = d('2026-12-02');
  const authorized = (extra: Partial<SafetyState> = {}): SafetyState => ({
    recordedStatus: 'authorized',
    inspectionRequired: true,
    nextInspectionDueOn: d('2027-10-12'),
    ...extra,
  });

  it.each([
    ['autorisé, échéance à venir', authorized(), { status: 'authorized' }],
    [
      'autorisé, échéance aujourd’hui',
      authorized({ nextInspectionDueOn: today }),
      { status: 'authorized' },
    ],
    [
      'autorisé, échéance dépassée hier',
      authorized({ nextInspectionDueOn: d('2026-12-01') }),
      { status: 'to_inspect', cause: 'inspection_overdue', dueOn: '2026-12-01' },
    ],
    [
      'autorisé, aucune échéance alors que le type exige un contrôle',
      { recordedStatus: 'authorized', inspectionRequired: true },
      { status: 'to_inspect', cause: 'inspection_missing' },
    ],
    [
      'autorisé, aucune échéance et pas de contrôle exigé',
      { recordedStatus: 'authorized', inspectionRequired: false },
      { status: 'authorized' },
    ],
    [
      'autorisé, échéance dépassée mais pas de contrôle exigé',
      authorized({ inspectionRequired: false, nextInspectionDueOn: d('2025-01-01') }),
      { status: 'authorized' },
    ],
    [
      'enregistré à contrôler (RM-26, équipement neuf)',
      { recordedStatus: 'to_inspect', inspectionRequired: true },
      { status: 'to_inspect', cause: 'recorded' },
    ],
    [
      'immobilisé, même avec une échéance dépassée',
      { ...authorized({ nextInspectionDueOn: d('2025-01-01') }), recordedStatus: 'immobilized' },
      { status: 'immobilized' },
    ],
    ['rebuté', { ...authorized(), recordedStatus: 'disposed' }, { status: 'disposed' }],
  ] as const)('%s', (_label, state, expected) => {
    expect(effectiveStatus(state as SafetyState, today)).toEqual(expected);
  });
});

describe('Q40 (validée le 29/11) : résultat d’un contrôle', () => {
  it.each([
    // réponses, résultat
    [['compliant', 'compliant', 'compliant'], 'compliant'],
    // Un point « à surveiller » laisse le contrôle conforme.
    [['compliant', 'watch', 'compliant'], 'compliant'],
    [['watch', 'watch', 'watch'], 'compliant'],
    // Seul un point non conforme le rend non conforme.
    [['compliant', 'non_compliant', 'compliant'], 'non_compliant'],
    [['watch', 'non_compliant'], 'non_compliant'],
    [['non_compliant', 'non_compliant'], 'non_compliant'],
  ] as const)('%j : %s', (answers, expected) => {
    expect(inspectionResult(answers)).toBe(expected);
  });

  it('trois réponses possibles par point, dans l’ordre de la grille (P7)', () => {
    expect(INSPECTION_ITEM_RESULTS).toEqual(['compliant', 'watch', 'non_compliant']);
  });

  it('aucune réponse ne donne de résultat : tous les points sont obligatoires', () => {
    expect(() => inspectionResult([])).toThrow();
  });
});

describe('P7 : une réponse par point de la liste du type, tous obligatoires', () => {
  /** Les cinq points du baudrier, par leur ordre. */
  const ITEMS = [1, 2, 3, 4, 5];

  it.each([
    ['les cinq points, dans l’ordre', [1, 2, 3, 4, 5], { missing: [], unknown: [], repeated: [] }],
    [
      'les cinq points, dans le désordre',
      [5, 3, 1, 2, 4],
      { missing: [], unknown: [], repeated: [] },
    ],
    ['deux points sans réponse', [1, 2, 4], { missing: [3, 5], unknown: [], repeated: [] }],
    [
      'un point qui n’est pas dans la liste',
      [1, 2, 3, 4, 5, 6],
      { missing: [], unknown: [6], repeated: [] },
    ],
    ['un point répondu deux fois', [1, 2, 2, 3, 4, 5], { missing: [], unknown: [], repeated: [2] }],
    ['aucune réponse', [], { missing: [1, 2, 3, 4, 5], unknown: [], repeated: [] }],
  ] as const)('%s', (_label, answered, expected) => {
    expect(checklistGaps(ITEMS, answered)).toEqual(expected);
  });
});

describe('P7 : un équipement qui ne peut pas être contrôlé', () => {
  const ok: InspectionRefusalInput = {
    hasTemplate: true,
    checklistSize: 5,
    isComponent: false,
    recordedStatus: 'to_inspect',
  };

  it.each([
    ['un baudrier à contrôler, avec sa liste de cinq points', ok, undefined],
    [
      'un baudrier autorisé : contrôle avant l’échéance',
      { ...ok, recordedStatus: 'authorized' },
      undefined,
    ],
    // Q22 : la grille officielle manque ; l'application n'invente aucun critère.
    ['un type dont la liste de points est vide (Q22)', { ...ok, checklistSize: 0 }, 'no_checklist'],
    // H6 : un type sans modèle de contrôle n'a jamais de contrôle (raquettes, DVA).
    [
      'un type sans modèle de contrôle (H6)',
      { ...ok, hasTemplate: false, checklistSize: 0 },
      'no_template',
    ],
    // H6 et P7 : un composant est contrôlé avec son ensemble.
    ['un composant rattaché à son ensemble', { ...ok, isComponent: true }, 'component'],
    // La remise en service passe par la décision après l'anomalie (P8).
    ['un équipement immobilisé', { ...ok, recordedStatus: 'immobilized' }, 'immobilized'],
    // RM-06 : le rebut est terminal.
    ['un équipement rebuté', { ...ok, recordedStatus: 'disposed' }, 'disposed'],
  ] as const)('%s : %s', (_label, input, expected) => {
    expect(inspectionRefusal(input)).toBe(expected);
  });
});

describe('P7, section 4 et RM-10 : statut de sécurité après un contrôle', () => {
  it.each([
    // résultat, statuts des composants, statut après
    ['compliant', [], 'authorized'],
    ['non_compliant', [], 'immobilized'],
    // RM-10 : le statut d'un ensemble est le plus restrictif de ses composants.
    ['compliant', ['authorized', 'authorized', 'authorized'], 'authorized'],
    ['compliant', ['authorized', 'to_inspect', 'authorized'], 'to_inspect'],
    ['compliant', ['authorized', 'immobilized', 'to_inspect'], 'immobilized'],
    // Un composant rebuté encore rattaché : l'ensemble est immobilisé, pas rebuté (RM-06).
    ['compliant', ['authorized', 'disposed', 'authorized'], 'immobilized'],
    ['non_compliant', ['authorized', 'authorized', 'authorized'], 'immobilized'],
    ['non_compliant', ['immobilized', 'authorized', 'authorized'], 'immobilized'],
  ] as const)('%s, composants %j : %s', (result, components, expected) => {
    expect(safetyStatusAfterInspection(result, components)).toBe(expected);
  });

  /** Du moins au plus restrictif. */
  const RANK: Readonly<Record<SafetyStatus, number>> = {
    authorized: 0,
    to_inspect: 1,
    immobilized: 2,
    disposed: 3,
  };

  it('RM-04 : un composant restreint n’est jamais levé par le contrôle de son ensemble', () => {
    for (const result of ['compliant', 'non_compliant'] as const) {
      for (const a of SAFETY_STATUSES) {
        for (const b of SAFETY_STATUSES) {
          const after = safetyStatusAfterInspection(result, [a, b]);
          const worst = Math.min(Math.max(RANK[a], RANK[b]), RANK.immobilized);
          expect(RANK[after]).toBeGreaterThanOrEqual(worst);
        }
      }
    }
  });

  it('RM-04 : seul un contrôle conforme rend « Autorisé »', () => {
    const answers: InspectionItemResult[][] = [['non_compliant'], ['watch', 'non_compliant']];
    for (const a of answers) {
      expect(safetyStatusAfterInspection(inspectionResult(a), [])).not.toBe('authorized');
    }
  });
});

describe('Nature du contrôle (phase C)', () => {
  it.each([
    ['jamais contrôlé conforme : mise en service', undefined, 'commissioning'],
    ['une échéance connue : périodique', d('2026-10-12'), 'periodic'],
  ] as const)('%s', (_label, due, expected) => {
    expect(inspectionKind(due)).toBe(expected);
  });
});
