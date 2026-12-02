import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALERT_HORIZONS,
  equipmentAlerts,
  loanAlerts,
  sortAlerts,
  type AlertSettings,
} from './alerts';
import { addDays, isoDate as d } from './dates';
import type { EndOfLife } from './lifespan';
import { evaluateVerdict, type EquipmentState } from './verdict';

const today = d('2026-12-02');
const settings: AlertSettings = { ...DEFAULT_ALERT_HORIZONS, longLoanDays: 30 };
const eol = (date: string): EndOfLife => ({ kind: 'known', date: d(date), boundBy: 'manufacture' });

function equipment(over: Partial<EquipmentState> = {}): EquipmentState {
  return {
    code: 'BAU-00142',
    safety: {
      recordedStatus: 'authorized',
      inspectionRequired: true,
      nextInspectionDueOn: d('2027-10-12'),
    },
    endOfLife: eol('2032-03-15'),
    availability: 'available',
    loanEnabled: true,
    loanMode: 'personal_allowed',
    ...over,
  };
}

const alertsOf = (eq: EquipmentState, lengthUnknown = false) =>
  equipmentAlerts(eq, evaluateVerdict(eq, today), { lengthUnknown }, today, settings);

const due = (date: string) => ({
  recordedStatus: 'authorized' as const,
  inspectionRequired: true,
  nextInspectionDueOn: d(date),
});

describe('Alertes d’un équipement (phase B section 5)', () => {
  it('aucune alerte pour un équipement en règle', () => {
    expect(alertsOf(equipment())).toEqual([]);
  });

  it.each([
    [
      'RM-31 : emprunté devenu non utilisable',
      equipment({ availability: 'on_loan', safety: due('2026-11-30') }),
      ['loaned_not_usable', 'inspection_overdue'],
    ],
    ['date limite dépassée', equipment({ endOfLife: eol('2026-12-01') }), ['end_of_life_passed']],
    ['contrôle échu depuis hier', equipment({ safety: due('2026-12-01') }), ['inspection_overdue']],
    ['contrôle à venir aujourd’hui', equipment({ safety: due('2026-12-02') }), ['inspection_soon']],
    [
      'contrôle à venir dans 30 jours',
      equipment({ safety: due('2027-01-01') }),
      ['inspection_soon'],
    ],
    ['contrôle dans 31 jours : rien', equipment({ safety: due('2027-01-02') }), []],
    [
      'obsolescence N-1 : date limite dans 12 mois',
      equipment({ endOfLife: eol('2027-12-02') }),
      ['obsolescence_n1'],
    ],
    [
      'obsolescence N-2 : 12 mois et un jour',
      equipment({ endOfLife: eol('2027-12-03') }),
      ['obsolescence_n2'],
    ],
    [
      'obsolescence N-2 : 24 mois',
      equipment({ endOfLife: eol('2028-12-02') }),
      ['obsolescence_n2'],
    ],
    ['au-delà de 24 mois : rien', equipment({ endOfLife: eol('2028-12-03') }), []],
    ['introuvable', equipment({ availability: 'missing' }), ['missing']],
    [
      'fiche à compléter : date limite indéterminée (RM-08)',
      equipment({ endOfLife: { kind: 'undetermined', missing: ['manufacture_date'] } }),
      ['record_incomplete'],
    ],
    [
      'sans date limite (Q42) : pas d’alerte d’obsolescence',
      equipment({ endOfLife: { kind: 'none', reason: 'not_ppe' } }),
      [],
    ],
  ] as const)('%s', (_label, eq, expected) => {
    expect(alertsOf(eq)).toEqual(expected);
  });

  it('fiche à compléter : longueur de corde inconnue', () => {
    expect(alertsOf(equipment({ code: 'COR-00012' }), true)).toEqual(['record_incomplete']);
  });

  it('un équipement emprunté et utilisable ne déclenche pas RM-31', () => {
    expect(alertsOf(equipment({ availability: 'on_loan' }))).toEqual([]);
  });

  it('un rebuté n’a jamais d’alerte', () => {
    const disposed = equipment({
      safety: { ...due('2025-01-01'), recordedStatus: 'disposed' },
      endOfLife: eol('2025-01-01'),
      availability: 'missing',
    });
    expect(alertsOf(disposed)).toEqual([]);
  });

  it('les alertes sortent triées par gravité', () => {
    const eq = equipment({
      endOfLife: eol('2026-11-01'),
      safety: due('2026-11-01'),
      availability: 'missing',
    });
    expect(alertsOf(eq)).toEqual(['end_of_life_passed', 'inspection_overdue', 'missing']);
  });
});

describe('Alertes d’un emprunt', () => {
  it.each([
    ['retour prévu demain', { loanedOn: d('2026-11-20'), dueOn: d('2026-12-03') }, []],
    ['retour prévu aujourd’hui', { loanedOn: d('2026-11-20'), dueOn: today }, []],
    ['retour prévu hier', { loanedOn: d('2026-11-20'), dueOn: d('2026-12-01') }, ['loan_overdue']],
    ['sans date, depuis 30 jours', { loanedOn: addDays(today, -30) }, []],
    ['RM-20 : sans date, depuis 31 jours', { loanedOn: addDays(today, -31) }, ['long_loan']],
  ] as const)('%s', (_label, loan, expected) => {
    expect(loanAlerts(loan, today, settings)).toEqual(expected);
  });
});

describe('Ordre d’affichage', () => {
  it('la sécurité d’abord', () => {
    expect(sortAlerts(['record_incomplete', 'loan_overdue', 'loaned_not_usable'])).toEqual([
      'loaned_not_usable',
      'loan_overdue',
      'record_incomplete',
    ]);
  });
});
