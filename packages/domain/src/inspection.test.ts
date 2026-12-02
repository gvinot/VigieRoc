import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import { effectiveStatus, nextInspectionDue, type SafetyState } from './inspection';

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
