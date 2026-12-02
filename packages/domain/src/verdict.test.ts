import { describe, expect, it } from 'vitest';
import { addDays, isoDate as d, type IsoDate } from './dates';
import type { EndOfLife } from './lifespan';
import { AVAILABILITIES, LOAN_KINDS, LOAN_MODES, SAFETY_STATUSES, type LoanKind } from './statuses';
import {
  VERDICT_TITLES,
  evaluateVerdict,
  type EquipmentState,
  type VerdictOptions,
} from './verdict';

// Date du jour des exemples du design system (composant Verdict).
const today = d('2026-11-28');

const eol = (date: string): EndOfLife => ({ kind: 'known', date: d(date), boundBy: 'manufacture' });

function equipment(over: Partial<EquipmentState> = {}): EquipmentState {
  return {
    code: 'BAU-00142',
    safety: {
      recordedStatus: 'authorized',
      inspectionRequired: true,
      nextInspectionDueOn: d('2027-10-12'),
    },
    endOfLife: eol('2030-03-15'),
    availability: 'available',
    loanEnabled: true,
    loanMode: 'personal_allowed',
    ...over,
  };
}

const verdict = (eq: EquipmentState, options?: VerdictOptions) =>
  evaluateVerdict(eq, today, options);

describe('Les neuf cas du design system', () => {
  it('1. Prêtable : autorisé et disponible, valable jusqu’au prochain contrôle', () => {
    expect(verdict(equipment())).toEqual({
      title: 'loanable',
      usable: true,
      loanable: true,
      effectiveStatus: 'authorized',
      restrictions: [],
      loanBlockers: [],
      validUntil: { date: '2027-10-12', by: 'inspection' },
    });
  });

  it('2. Fin de vie proche : prêtable, date limite le 10/12/2026, dans 12 jours (RM-33)', () => {
    const v = verdict(equipment({ endOfLife: eol('2026-12-10') }));
    expect(v).toMatchObject({
      title: 'end_of_life_near',
      usable: true,
      loanable: true,
      endOfLifeNear: { date: '2026-12-10', daysLeft: 12 },
      validUntil: { date: '2026-12-10', by: 'end_of_life' },
    });
  });

  it('3. Utilisable : autorisé mais déjà emprunté', () => {
    expect(verdict(equipment({ availability: 'on_loan' }))).toMatchObject({
      title: 'usable',
      usable: true,
      loanable: false,
      loanBlockers: [{ kind: 'availability', availability: 'on_loan' }],
    });
  });

  it('4. À contrôler : échéance de contrôle dépassée le 12/10/2026', () => {
    const safety = {
      recordedStatus: 'authorized',
      inspectionRequired: true,
      nextInspectionDueOn: d('2026-10-12'),
    } as const;
    expect(verdict(equipment({ safety }))).toMatchObject({
      title: 'to_inspect',
      usable: false,
      loanable: false,
      effectiveStatus: 'to_inspect',
      restrictions: [{ kind: 'to_inspect', cause: 'inspection_overdue', dueOn: '2026-10-12' }],
    });
  });

  it('5. À compléter : date de fabrication inconnue (RM-08)', () => {
    const v = verdict(
      equipment({ endOfLife: { kind: 'undetermined', missing: ['manufacture_date'] } }),
    );
    expect(v).toMatchObject({
      title: 'to_complete',
      usable: false,
      restrictions: [{ kind: 'end_of_life_undetermined', missing: ['manufacture_date'] }],
    });
  });

  it('6. Immobilisé : anomalie signalée', () => {
    const v = verdict(
      equipment({ safety: { recordedStatus: 'immobilized', inspectionRequired: true } }),
    );
    expect(v).toMatchObject({
      title: 'immobilized',
      usable: false,
      restrictions: [{ kind: 'immobilized' }],
    });
  });

  it('7. Fin de vie : date limite au 01/01/2026 dépassée', () => {
    expect(verdict(equipment({ endOfLife: eol('2026-01-01') }))).toMatchObject({
      title: 'end_of_life',
      usable: false,
      restrictions: [{ kind: 'end_of_life_passed', endOfLifeOn: '2026-01-01' }],
    });
  });

  it('8. Non utilisable : un mousqueton de la dégaine est immobilisé (RM-10)', () => {
    const component = (
      code: string,
      recordedStatus: 'authorized' | 'immobilized',
    ): EquipmentState =>
      equipment({
        code,
        parentCode: 'DEG-00040',
        safety: { recordedStatus, inspectionRequired: false },
        endOfLife: { kind: 'none', reason: 'unlimited' },
      });
    const quickdraw = equipment({
      code: 'DEG-00040',
      components: [
        component('MOU-00117', 'authorized'),
        component('MOU-00118', 'immobilized'),
        equipment({ code: 'SAN-00301', parentCode: 'DEG-00040' }),
      ],
    });
    expect(verdict(quickdraw)).toMatchObject({
      title: 'not_usable',
      usable: false,
      restrictions: [
        { kind: 'component_not_usable', components: [{ code: 'MOU-00118', title: 'immobilized' }] },
      ],
    });
  });

  it('9. Rebuté : retiré du service', () => {
    const v = verdict(
      equipment({ safety: { recordedStatus: 'disposed', inspectionRequired: true } }),
    );
    expect(v).toMatchObject({
      title: 'disposed',
      usable: false,
      restrictions: [{ kind: 'disposed' }],
    });
  });
});

describe('RM-33 : Fin de vie proche, aujourd’hui compris', () => {
  it.each([
    ['la date limite est aujourd’hui', 0, 'end_of_life_near'],
    ['dans 15 jours', 15, 'end_of_life_near'],
    ['dans 16 jours', 16, 'loanable'],
    ['dépassée d’un jour', -1, 'end_of_life'],
  ] as const)('%s → %s', (_label, days, title) => {
    expect(
      verdict(
        equipment({
          endOfLife: { kind: 'known', date: addDays(today, days), boundBy: 'manufacture' },
        }),
      ).title,
    ).toBe(title);
  });

  it('suit le délai du club (PAR-09)', () => {
    const eq = equipment({ endOfLife: eol('2026-12-20') });
    expect(verdict(eq).title).toBe('loanable');
    expect(verdict(eq, { settings: { nearEndOfLifeDays: 30 } }).title).toBe('end_of_life_near');
    expect(
      verdict(equipment({ endOfLife: eol('2026-11-29') }), { settings: { nearEndOfLifeDays: 0 } })
        .title,
    ).toBe('loanable');
  });

  it('n’enlève rien : utilisable et prêtable', () => {
    expect(verdict(equipment({ endOfLife: eol('2026-12-01') }))).toMatchObject({
      usable: true,
      loanable: true,
    });
  });

  it('sur un équipement utilisable mais pas prêtable, le titre reste Utilisable et l’information est donnée', () => {
    expect(
      verdict(equipment({ availability: 'on_loan', endOfLife: eol('2026-12-01') })),
    ).toMatchObject({
      title: 'usable',
      endOfLifeNear: { date: '2026-12-01', daysLeft: 3 },
    });
  });

  it('refuse un délai négatif ou non entier', () => {
    expect(() => verdict(equipment(), { settings: { nearEndOfLifeDays: -1 } })).toThrow(RangeError);
    expect(() => verdict(equipment(), { settings: { nearEndOfLifeDays: 1.5 } })).toThrow(
      RangeError,
    );
  });
});

describe('RM-03 : conditions de prêt d’un équipement utilisable', () => {
  it.each(['reserved', 'on_loan', 'in_maintenance', 'missing'] as const)(
    'disponibilité %s : utilisable, pas prêtable (validé le 27/11)',
    (availability) => {
      expect(verdict(equipment({ availability }))).toMatchObject({
        title: 'usable',
        usable: true,
        loanable: false,
        loanBlockers: [{ kind: 'availability', availability }],
      });
    },
  );

  it('interrupteur d’emprunt désactivé sur l’unité', () => {
    expect(verdict(equipment({ loanEnabled: false })).loanBlockers).toEqual([
      { kind: 'loan_disabled' },
    ]);
  });

  it('RM-29 : un composant rattaché ne se prête pas seul', () => {
    expect(verdict(equipment({ code: 'MOU-00117', parentCode: 'DEG-00040' })).loanBlockers).toEqual(
      [{ kind: 'attached_to_set', parentCode: 'DEG-00040' }],
    );
  });

  it('cumule les conditions manquantes', () => {
    const v = verdict(
      equipment({ availability: 'on_loan', loanEnabled: false, loanMode: 'not_loanable' }),
    );
    expect(v.loanBlockers.map((b) => b.kind)).toEqual([
      'availability',
      'loan_disabled',
      'loan_mode',
    ]);
  });

  describe('RM-17 : modalité d’emprunt', () => {
    it.each([
      ['not_loanable', undefined, false],
      ['not_loanable', 'official_outing', false],
      ['official_outing', undefined, true],
      ['official_outing', 'official_outing', true],
      ['official_outing', 'personal', false],
      ['personal_allowed', 'official_outing', true],
      ['personal_allowed', 'personal', true],
    ] as const)('modalité %s, prêt %s → prêtable %s', (loanMode, loanKind, loanable) => {
      const options: VerdictOptions = loanKind === undefined ? {} : { loanKind };
      expect(verdict(equipment({ loanMode }), options).loanable).toBe(loanable);
    });

    it('S10 : un baudrier réservé aux sorties officielles est refusé en prêt perso', () => {
      expect(
        verdict(equipment({ loanMode: 'official_outing' }), { loanKind: 'personal' }).loanBlockers,
      ).toEqual([{ kind: 'loan_mode', mode: 'official_outing', requested: 'personal' }]);
    });
  });
});

describe('Plusieurs raisons : le titre prend la plus grave (validé le 27/11)', () => {
  const overdue = {
    recordedStatus: 'authorized',
    inspectionRequired: true,
    nextInspectionDueOn: d('2026-10-12'),
  } as const;
  const brokenComponent = equipment({
    code: 'MOU-00118',
    parentCode: 'DEG-00040',
    safety: { recordedStatus: 'immobilized', inspectionRequired: false },
  });

  it.each([
    [
      'immobilisé et date limite dépassée',
      equipment({
        safety: { recordedStatus: 'immobilized', inspectionRequired: true },
        endOfLife: eol('2026-01-01'),
      }),
      ['immobilized', 'end_of_life_passed'],
    ],
    [
      'contrôle échu et date limite dépassée',
      equipment({ safety: overdue, endOfLife: eol('2026-01-01') }),
      ['end_of_life_passed', 'to_inspect'],
    ],
    [
      'contrôle échu et date limite indéterminée',
      equipment({
        safety: overdue,
        endOfLife: { kind: 'undetermined', missing: ['manufacture_date'] },
      }),
      ['to_inspect', 'end_of_life_undetermined'],
    ],
    [
      'composant non utilisable et contrôle échu',
      equipment({ code: 'DEG-00040', safety: overdue, components: [brokenComponent] }),
      ['component_not_usable', 'to_inspect'],
    ],
    [
      'rebuté et tout le reste',
      equipment({
        safety: { recordedStatus: 'disposed', inspectionRequired: true },
        endOfLife: eol('2026-01-01'),
        components: [brokenComponent],
      }),
      ['disposed', 'end_of_life_passed', 'component_not_usable'],
    ],
  ] as const)('%s', (_label, eq, kinds) => {
    const v = verdict(eq);
    expect(v.restrictions.map((r) => r.kind)).toEqual(kinds);
  });
});

describe('Jusqu’à quand le verdict tient', () => {
  it('prend la date limite si elle vient avant le prochain contrôle', () => {
    expect(verdict(equipment({ endOfLife: eol('2027-05-01') })).validUntil).toEqual({
      date: '2027-05-01',
      by: 'end_of_life',
    });
  });

  it('sans contrôle exigé ni date limite, aucune date', () => {
    const v = verdict(
      equipment({
        safety: { recordedStatus: 'authorized', inspectionRequired: false },
        endOfLife: { kind: 'none', reason: 'not_ppe' },
      }),
    );
    expect(v).toMatchObject({ title: 'loanable', usable: true });
    expect(v.validUntil).toBeUndefined();
  });

  it('pour un ensemble, tient compte de ses composants', () => {
    const quickdraw = equipment({
      code: 'DEG-00040',
      components: [
        equipment({ code: 'SAN-00301', parentCode: 'DEG-00040', endOfLife: eol('2027-02-01') }),
      ],
    });
    expect(verdict(quickdraw).validUntil).toEqual({
      date: '2027-02-01',
      by: 'end_of_life',
      componentCode: 'SAN-00301',
    });
  });
});

describe('RM-04 : l’automatisme ne peut que restreindre (toutes les combinaisons)', () => {
  const dueDates: (IsoDate | undefined)[] = [undefined, d('2026-11-27'), today, d('2027-10-12')];
  const endsOfLife: EndOfLife[] = [
    eol('2026-11-27'),
    eol('2026-11-28'),
    eol('2026-12-05'),
    eol('2030-01-01'),
    { kind: 'undetermined', missing: ['manufacture_date'] },
    { kind: 'none', reason: 'not_ppe' },
  ];
  const kinds: (LoanKind | undefined)[] = [undefined, ...LOAN_KINDS];

  const cases: { eq: EquipmentState; kind: LoanKind | undefined }[] = [];
  for (const recordedStatus of SAFETY_STATUSES)
    for (const availability of AVAILABILITIES)
      for (const inspectionRequired of [true, false])
        for (const due of dueDates)
          for (const endOfLife of endsOfLife)
            for (const loanEnabled of [true, false])
              for (const loanMode of LOAN_MODES)
                for (const parent of [undefined, 'DEG-00040'])
                  for (const kind of kinds)
                    cases.push({
                      eq: equipment({
                        safety:
                          due === undefined
                            ? { recordedStatus, inspectionRequired }
                            : { recordedStatus, inspectionRequired, nextInspectionDueOn: due },
                        availability,
                        endOfLife,
                        loanEnabled,
                        loanMode,
                        ...(parent === undefined ? {} : { parentCode: parent }),
                      }),
                      kind,
                    });

  it(`vérifie les invariants sur ${String(cases.length)} combinaisons`, () => {
    const restrictive = VERDICT_TITLES.slice(0, 6);
    for (const { eq, kind } of cases) {
      const v = verdict(eq, kind === undefined ? {} : { loanKind: kind });
      // Jamais utilisable sans le statut enregistré « autorisé ».
      if (v.usable) expect(eq.safety.recordedStatus).toBe('authorized');
      // Jamais utilisable au-delà de la date limite, ni sans date limite connue d'un EPI.
      if (v.usable) expect(eq.endOfLife.kind === 'undetermined').toBe(false);
      if (v.loanable) expect(v.usable).toBe(true);
      expect(v.usable).toBe(v.restrictions.length === 0);
      expect(restrictive.includes(v.title)).toBe(!v.usable);
      if (v.usable) expect(v.title === 'usable').toBe(!v.loanable);
      // La disponibilité et la nature du prêt ne changent jamais « Utilisable ».
      expect(v.usable).toBe(verdict({ ...eq, availability: 'available' }).usable);
      // Les statuts décidés par une personne l'emportent sur tout calcul.
      if (eq.safety.recordedStatus === 'disposed') expect(v.title).toBe('disposed');
      if (eq.safety.recordedStatus === 'immobilized') expect(v.title).toBe('immobilized');
    }
  });
});
