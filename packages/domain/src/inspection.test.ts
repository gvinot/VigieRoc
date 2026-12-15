import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import { ANOMALY_NATURES } from './returns';
import {
  INSPECTION_ITEM_RESULTS,
  INSPECTION_KINDS,
  allowedPhysicalConditions,
  appliedChecklist,
  checklistGaps,
  componentStatusAfterInspection,
  inspectionDueStatus,
  inspectionDateRefusal,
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

describe('Statut enregistré lu avec l’échéance de contrôle (phase C)', () => {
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
    expect(inspectionDueStatus(state as SafetyState, today)).toEqual(expected);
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
    openAnomaly: false,
    forAnomaly: false,
    disposalProposed: false,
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
    // [HYPOTHÈSE H20] Avec une anomalie ouverte, la remise en service passe par la décision (P8).
    [
      'un équipement immobilisé, avec une anomalie ouverte',
      { ...ok, recordedStatus: 'immobilized', openAnomaly: true },
      'immobilized',
    ],
    // P8 : le contrôle que demande la remise en service, lié à l'anomalie (RM-05).
    [
      'un équipement immobilisé, contrôlé pour son anomalie',
      { ...ok, recordedStatus: 'immobilized', openAnomaly: true, forAnomaly: true },
      undefined,
    ],
    // Section 4 : « contrôle conforme après réparation ou remplacement de composant ».
    [
      'un équipement immobilisé sans anomalie ouverte (après un remplacement)',
      { ...ok, recordedStatus: 'immobilized' },
      undefined,
    ],
    [
      'un contrôle pour une anomalie qui n’est plus ouverte',
      { ...ok, recordedStatus: 'immobilized', forAnomaly: true },
      'anomaly_not_open',
    ],
    // RM-06 : le rebut proposé attend un administrateur ; un contrôle ne le contourne pas (H47).
    [
      'un immobilisé dont le rebut est proposé (S12)',
      { ...ok, recordedStatus: 'immobilized', disposalProposed: true },
      'disposal_proposed',
    ],
    [
      'un rebut proposé, même pour une anomalie ouverte',
      { ...ok, openAnomaly: true, forAnomaly: true, disposalProposed: true },
      'disposal_proposed',
    ],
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

describe('P7, étape 5 : la liste d’une dégaine couvre ses trois composants', () => {
  const MOU = { order: 1, label: 'Doigt', componentTypeId: 'MOU' };
  const MOU2 = { order: 2, label: 'Corps', componentTypeId: 'MOU' };
  const SAN = { order: 3, label: 'Sangle', componentTypeId: 'SAN' };
  const OWN = { order: 1, label: 'Calotte' };
  const bolt = { id: 'm1', typeId: 'MOU' };
  const rope = { id: 'm2', typeId: 'MOU' };
  const sling = { id: 's1', typeId: 'SAN' };

  it.each([
    ['sans composant : la liste du type, telle quelle', [OWN], [], [[1, 'Calotte', undefined]]],
    [
      'chaque mousqueton reçoit les points du mousqueton, puis la sangle les siens',
      [MOU, MOU2, SAN],
      [bolt, rope, sling],
      [
        [1, 'Doigt', 'm1'],
        [2, 'Corps', 'm1'],
        [3, 'Doigt', 'm2'],
        [4, 'Corps', 'm2'],
        [5, 'Sangle', 's1'],
      ],
    ],
    [
      'les points de l’équipement d’abord, dans l’ordre du modèle',
      [SAN, { ...OWN, order: 4 }],
      [sling],
      [
        [1, 'Calotte', undefined],
        [2, 'Sangle', 's1'],
      ],
    ],
    [
      'sans sangle rattachée, ses points ne s’appliquent pas',
      [MOU, SAN],
      [bolt],
      [[1, 'Doigt', 'm1']],
    ],
    ['un modèle sans point reste vide (Q22)', [], [bolt, rope, sling], []],
  ] as const)('%s', (_label, items, components, expected) => {
    expect(
      appliedChecklist(items, components).map((p) => [p.order, p.label, p.componentId]),
    ).toEqual(expected);
  });

  it.each([
    // statut enregistré du composant, réponses à ses points, statut après
    ['authorized', ['compliant', 'compliant'], 'authorized'],
    ['authorized', ['compliant', 'watch'], 'authorized'],
    ['authorized', ['compliant', 'non_compliant'], 'immobilized'],
    ['to_inspect', ['non_compliant'], 'immobilized'],
    // RM-04 et H21 : un contrôle conforme de l’ensemble ne lève rien.
    ['immobilized', ['compliant'], 'immobilized'],
    ['to_inspect', ['compliant'], 'to_inspect'],
    // RM-06 : un rebuté le reste.
    ['disposed', ['non_compliant'], 'disposed'],
    ['authorized', [], 'authorized'],
  ] as const)('composant %s, réponses %j : %s', (recorded, answers, expected) => {
    expect(componentStatusAfterInspection(recorded, answers)).toBe(expected);
  });
});

describe('Nature du contrôle (phase C)', () => {
  it.each([
    ['jamais contrôlé conforme : mise en service', undefined, 'authorized', false, 'commissioning'],
    ['une échéance connue : périodique', d('2026-10-12'), 'authorized', false, 'periodic'],
    [
      'à contrôler, échéance dépassée : périodique',
      d('2026-10-12'),
      'to_inspect',
      false,
      'periodic',
    ],
    // P8 : le contrôle que demande la remise en service.
    [
      'pour une anomalie ouverte : après anomalie',
      d('2026-10-12'),
      'immobilized',
      true,
      'after_anomaly',
    ],
    // Section 4 : immobilisé sans anomalie ouverte, après un remplacement de composant.
    [
      'immobilisé, sans anomalie : après réparation',
      d('2026-10-12'),
      'immobilized',
      false,
      'after_repair',
    ],
  ] as const)('%s', (_label, due, recordedStatus, forAnomaly, expected) => {
    expect(inspectionKind({ nextInspectionDueOn: due, recordedStatus, forAnomaly })).toBe(expected);
  });
});

describe('Date du contrôle (décision du 05/12)', () => {
  const today = d('2026-12-05');
  it.each([
    // date, nature, mise en service, précision, dernier contrôle, refus
    ['2026-12-05', 'periodic', undefined, undefined, undefined, undefined],
    // Modifiable vers le passé.
    ['2026-11-20', 'periodic', '2024-03-10', 'day', '2025-11-20', undefined],
    // Jamais dans le futur.
    ['2026-12-06', 'periodic', undefined, undefined, undefined, 'in_future'],
    ['2026-12-06', 'commissioning', undefined, undefined, undefined, 'in_future'],
    // Pas avant la mise en service.
    ['2024-03-09', 'periodic', '2024-03-10', 'day', undefined, 'before_first_use'],
    ['2024-03-10', 'periodic', '2024-03-10', 'day', undefined, undefined],
    // Mise en service au mois près : le mois compte depuis son premier jour (RM-32, H84).
    ['2024-03-01', 'periodic', '2024-03-01', 'month', undefined, undefined],
    ['2024-02-29', 'periodic', '2024-03-01', 'month', undefined, 'before_first_use'],
    // H84 : le contrôle de mise en service précède d'ordinaire la première utilisation.
    ['2024-02-29', 'commissioning', '2024-03-10', 'day', undefined, undefined],
    // Après une anomalie ou une réparation : comparé à la mise en service, comme le périodique.
    ['2024-03-09', 'after_anomaly', '2024-03-10', 'day', undefined, 'before_first_use'],
    ['2024-03-09', 'after_repair', '2024-03-10', 'day', undefined, 'before_first_use'],
    // Pas avant le dernier contrôle ; le même jour est accepté.
    ['2026-11-19', 'periodic', undefined, undefined, '2026-11-20', 'before_last_inspection'],
    ['2026-11-20', 'periodic', undefined, undefined, '2026-11-20', undefined],
    ['2026-11-19', 'commissioning', undefined, undefined, '2026-11-20', 'before_last_inspection'],
    // Le futur l'emporte sur les autres raisons.
    ['2026-12-06', 'periodic', '2027-01-01', 'day', '2026-12-10', 'in_future'],
  ] as const)(
    '%s (%s), mise en service %s au %s près, dernier contrôle %s : %s',
    (inspectedOn, kind, firstUsedOn, precision, lastInspectedOn, refusal) => {
      expect(
        inspectionDateRefusal({
          inspectedOn: d(inspectedOn),
          today,
          kind,
          ...(firstUsedOn ? { firstUsedOn: d(firstUsedOn) } : {}),
          ...(precision ? { firstUsedOnPrecision: precision } : {}),
          ...(lastInspectedOn ? { lastInspectedOn: d(lastInspectedOn) } : {}),
        }),
      ).toBe(refusal);
    },
  );

  // Q60, répondue le 05/12 : jamais avant la date de fabrication connue ([HYPOTHÈSE H91]).
  it.each([
    // date, nature, fabrication, précision, mise en service, refus
    // Le contrôle de mise en service s'antidate avant la mise en service (Q60), pas avant la
    // fabrication.
    ['2024-02-29', 'commissioning', '2024-01-15', 'day', '2024-03-10', undefined],
    ['2024-01-14', 'commissioning', '2024-01-15', 'day', '2024-03-10', 'before_manufacture'],
    ['2024-01-15', 'commissioning', '2024-01-15', 'day', undefined, undefined],
    // Les mêmes règles pour les autres natures : la fabrication passe avant la mise en service.
    ['2024-01-14', 'periodic', '2024-01-15', 'day', '2024-03-10', 'before_manufacture'],
    ['2024-01-14', 'after_anomaly', '2024-01-15', 'day', undefined, 'before_manufacture'],
    // Fabrication au mois ou à l'année près : depuis le premier jour (RM-32).
    ['2024-01-01', 'commissioning', '2024-01-01', 'month', undefined, undefined],
    ['2023-12-31', 'commissioning', '2024-01-01', 'month', undefined, 'before_manufacture'],
    ['2024-01-01', 'commissioning', '2024-01-01', 'year', undefined, undefined],
    ['2023-12-31', 'commissioning', '2024-01-01', 'year', undefined, 'before_manufacture'],
    // Fabrication inconnue (RM-08) : rien à comparer.
    ['2000-01-01', 'commissioning', undefined, undefined, undefined, undefined],
  ] as const)(
    '%s (%s), fabrication %s au %s près, mise en service %s : %s',
    (inspectedOn, kind, manufacturedOn, precision, firstUsedOn, refusal) => {
      expect(
        inspectionDateRefusal({
          inspectedOn: d(inspectedOn),
          today,
          kind,
          ...(manufacturedOn ? { manufacturedOn: d(manufacturedOn) } : {}),
          ...(precision ? { manufacturedOnPrecision: precision } : {}),
          ...(firstUsedOn ? { firstUsedOn: d(firstUsedOn) } : {}),
        }),
      ).toBe(refusal);
    },
  );

  it('RM-30 : la prochaine échéance part de la date du contrôle, pas du jour de la saisie', () => {
    expect(nextInspectionDue(d('2026-11-20'), 12)).toBe('2027-11-20');
  });
});

describe('État physique d’un contrôle (réponse du club du 05/12 ; Q69, répondue le 07/12)', () => {
  it.each([
    // Conforme : Neuf, Bon ou Usé ; Endommagé et Hors d'usage imposent un contrôle non conforme
    // (audit du club du 12/12).
    ['compliant', 'periodic', undefined, ['new', 'good', 'worn']],
    ['compliant', 'commissioning', undefined, ['new', 'good', 'worn']],
    ['compliant', 'after_anomaly', undefined, ['new', 'good', 'worn']],
    ['compliant', 'after_repair', undefined, ['new', 'good', 'worn']],
    ['compliant', 'periodic', 'damage', ['new', 'good', 'worn']],
    ['compliant', 'periodic', 'event', ['new', 'good', 'worn']],
    // Non conforme, dégât constaté : la règle d'un signalement, jamais Neuf ni Bon…
    ['non_compliant', 'periodic', 'damage', ['worn', 'damaged', 'unusable']],
    ['non_compliant', 'after_anomaly', 'damage', ['worn', 'damaged', 'unusable']],
    ['non_compliant', 'after_repair', 'damage', ['worn', 'damaged', 'unusable']],
    // … sauf « Neuf » à la mise en service : un produit neuf défectueux (05/12, correction du 07/12).
    ['non_compliant', 'commissioning', 'damage', ['new', 'worn', 'damaged', 'unusable']],
    // Événement subi ou autre : « Bon » reste possible.
    ['non_compliant', 'periodic', 'event', ['good', 'worn', 'damaged', 'unusable']],
    ['non_compliant', 'periodic', 'other', ['good', 'worn', 'damaged', 'unusable']],
    ['non_compliant', 'after_repair', 'event', ['good', 'worn', 'damaged', 'unusable']],
    // [HYPOTHÈSE H154] Sans nature : lié à une anomalie, le contrôle n'en ouvre pas.
    ['non_compliant', 'after_anomaly', undefined, ['good', 'worn', 'damaged', 'unusable']],
    // « Neuf » seulement au contrôle de mise en service : un produit neuf défectueux.
    ['non_compliant', 'commissioning', 'other', ['new', 'good', 'worn', 'damaged', 'unusable']],
    ['non_compliant', 'commissioning', 'event', ['new', 'good', 'worn', 'damaged', 'unusable']],
  ] as const)('%s, %s, nature %s : %o', (result, kind, nature, expected) => {
    expect(allowedPhysicalConditions(result, kind, nature)).toEqual(expected);
  });

  it('un contrôle conforme ne note jamais Endommagé ni Hors d’usage (12/12)', () => {
    for (const kind of INSPECTION_KINDS) {
      for (const nature of [undefined, ...ANOMALY_NATURES]) {
        const allowed = allowedPhysicalConditions('compliant', kind, nature);
        expect(allowed).not.toContain('damaged');
        expect(allowed).not.toContain('unusable');
      }
    }
  });

  it('un contrôle non conforme qui ouvre un dégât constaté ne note jamais « Bon »', () => {
    for (const kind of INSPECTION_KINDS) {
      expect(allowedPhysicalConditions('non_compliant', kind, 'damage')).not.toContain('good');
    }
  });

  it('« Neuf » n’est proposé, non conforme, qu’à la mise en service, quelle que soit la nature', () => {
    for (const kind of INSPECTION_KINDS) {
      for (const nature of [undefined, ...ANOMALY_NATURES]) {
        expect(allowedPhysicalConditions('non_compliant', kind, nature).includes('new')).toBe(
          kind === 'commissioning',
        );
      }
    }
  });
});
