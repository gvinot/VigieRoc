import { describe, expect, it } from 'vitest';
import { addDays, isoDate as d, type IsoDate } from './dates';
import type { EndOfLife } from './lifespan';
import {
  AVAILABILITIES,
  DEFAULT_LOAN_MODE,
  LOAN_KINDS,
  LOAN_MODES,
  SAFETY_STATUSES,
  effectiveLoanMode,
  type LoanKind,
} from './statuses';
import {
  VERDICT_TITLES,
  effectiveSafetyStatus,
  evaluateVerdict,
  type EquipmentState,
  type VerdictOptions,
  type VerdictTitle,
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

    it.each([
      // type, modèle, équipement → modalité effective
      ['personal_allowed', undefined, undefined, 'personal_allowed'],
      ['personal_allowed', 'official_outing', undefined, 'official_outing'],
      ['personal_allowed', undefined, 'not_loanable', 'not_loanable'],
      ['personal_allowed', 'official_outing', 'not_loanable', 'not_loanable'],
      ['not_loanable', 'personal_allowed', undefined, 'personal_allowed'],
      ['not_loanable', undefined, 'official_outing', 'official_outing'],
      ['not_loanable', 'official_outing', 'personal_allowed', 'personal_allowed'],
      ['official_outing', 'not_loanable', 'personal_allowed', 'personal_allowed'],
      // La modalité du type est facultative : la valeur par défaut des niveaux suivants.
      [undefined, 'official_outing', undefined, 'official_outing'],
      [undefined, undefined, 'personal_allowed', 'personal_allowed'],
      [undefined, 'not_loanable', 'official_outing', 'official_outing'],
      // [HYPOTHÈSE] Aucun niveau : non empruntable.
      [undefined, undefined, undefined, 'not_loanable'],
    ] as const)(
      '[PROPOSITION du 07/12] type %s, modèle %s, équipement %s → %s',
      (typeMode, modelMode, equipmentMode, expected) => {
        expect(effectiveLoanMode(typeMode, modelMode, equipmentMode)).toBe(expected);
      },
    );

    it('[PROPOSITION du 07/12] chaque niveau, sur toutes ses combinaisons : le plus précis l’emporte', () => {
      const levels = [undefined, ...LOAN_MODES];
      for (const t of levels)
        for (const m of levels)
          for (const e of levels) {
            expect(effectiveLoanMode(t, m, e)).toBe(e ?? m ?? t ?? DEFAULT_LOAN_MODE);
          }
    });

    it.each([
      // type, modèle, équipement, nature du prêt → prêtable
      ['personal_allowed', undefined, 'not_loanable', 'official_outing', false],
      ['personal_allowed', undefined, 'official_outing', 'personal', false],
      ['personal_allowed', undefined, 'official_outing', 'official_outing', true],
      ['not_loanable', 'official_outing', 'personal_allowed', 'personal', true],
      ['official_outing', undefined, undefined, 'personal', false],
      [undefined, undefined, undefined, 'official_outing', false],
    ] as const)(
      '[PROPOSITION du 07/12] evaluateVerdict suit la modalité effective : type %s, modèle %s, équipement %s, prêt %s → prêtable %s',
      (typeMode, modelMode, equipmentMode, loanKind, loanable) => {
        const loanMode = effectiveLoanMode(typeMode, modelMode, equipmentMode);
        expect(verdict(equipment({ loanMode }), { loanKind }).loanable).toBe(loanable);
      },
    );

    it('S10 : un baudrier réservé aux sorties officielles est refusé en prêt perso', () => {
      expect(
        verdict(equipment({ loanMode: 'official_outing' }), { loanKind: 'personal' }).loanBlockers,
      ).toEqual([{ kind: 'loan_mode', mode: 'official_outing', requested: 'personal' }]);
    });
  });
});

describe('Décision du club du 06/12 : un site qui ne prête pas (RM-03 restreint)', () => {
  it.each([undefined, 'personal', 'official_outing'] as const)(
    'prêt %s : utilisable, pas prêtable, raison « Ce site ne prête pas » (confirmé le 07/12)',
    (loanKind) => {
      const options: VerdictOptions = loanKind === undefined ? {} : { loanKind };
      expect(verdict(equipment({ siteLends: false }), options)).toMatchObject({
        title: 'usable',
        usable: true,
        loanable: false,
        loanBlockers: [{ kind: 'site_not_lending' }],
      });
    },
  );

  it('un site qui prête ne change rien', () => {
    expect(verdict(equipment({ siteLends: true })).title).toBe('loanable');
  });

  it('s’ajoute aux autres conditions manquantes', () => {
    expect(verdict(equipment({ siteLends: false, availability: 'on_loan' })).loanBlockers).toEqual([
      { kind: 'availability', availability: 'on_loan' },
      { kind: 'site_not_lending' },
    ]);
  });

  it('un équipement non utilisable garde sa raison, sans condition de prêt', () => {
    expect(verdict(equipment({ siteLends: false, endOfLife: eol('2026-01-01') }))).toMatchObject({
      title: 'end_of_life',
      loanBlockers: [],
    });
  });
});

describe('[PROPOSITION du 06/12, H118] type EPI sans liste de contrôle : À compléter', () => {
  const newUnit = { recordedStatus: 'to_inspect', inspectionRequired: false } as const;
  it.each([
    [
      'équipement neuf, « à contrôler » enregistré : la liste à donner remplace « à contrôler »',
      equipment({ safety: newUnit, checklistMissing: true }),
      'to_complete',
      ['checklist_missing'],
    ],
    [
      'statut autorisé enregistré : jamais utilisable sans liste',
      equipment({
        safety: { recordedStatus: 'authorized', inspectionRequired: false },
        checklistMissing: true,
      }),
      'to_complete',
      ['checklist_missing'],
    ],
    [
      'date de fabrication inconnue en plus',
      equipment({
        safety: newUnit,
        checklistMissing: true,
        endOfLife: { kind: 'undetermined', missing: ['manufacture_date'] },
      }),
      'to_complete',
      ['checklist_missing', 'end_of_life_undetermined'],
    ],
    [
      'immobilisé : la décision d’une personne reste la plus grave',
      equipment({
        safety: { recordedStatus: 'immobilized', inspectionRequired: false },
        checklistMissing: true,
      }),
      'immobilized',
      ['immobilized', 'checklist_missing'],
    ],
    [
      'la liste donnée, l’équipement neuf attend son contrôle de mise en service',
      equipment({ safety: { recordedStatus: 'to_inspect', inspectionRequired: true } }),
      'to_inspect',
      ['to_inspect'],
    ],
  ] as const)('%s', (_label, eq, title, kinds) => {
    const v = verdict(eq);
    expect(v.title).toBe(title);
    expect(v.usable).toBe(false);
    expect(v.restrictions.map((r) => r.kind)).toEqual(kinds);
  });
});

describe('[VALIDÉ le 07/12] statut de sécurité effectif (phase B, section 4)', () => {
  const overdue = {
    recordedStatus: 'authorized',
    inspectionRequired: true,
    nextInspectionDueOn: d('2026-10-12'),
  } as const;
  const unknown: EndOfLife = { kind: 'undetermined', missing: ['manufacture_date'] };
  const recorded = (recordedStatus: (typeof SAFETY_STATUSES)[number]) =>
    ({ recordedStatus, inspectionRequired: true, nextInspectionDueOn: d('2027-10-12') }) as const;
  // Un mousqueton immobilisé (V8) et un mousqueton en règle.
  const brokenComponent = equipment({ code: 'MOU-00064', safety: recorded('immobilized') });
  const goodComponent = equipment({ code: 'MOU-00065' });

  it.each([
    ['Prêtable : autorisé', equipment(), { status: 'authorized' }],
    [
      'utilisable mais pas prêtable : autorisé',
      equipment({ availability: 'on_loan', siteLends: false }),
      { status: 'authorized' },
    ],
    [
      'Fin de vie, Autorisé enregistré : non autorisé, fin de vie',
      equipment({ endOfLife: eol('2026-01-01') }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'date limite le jour même : autorisé (H1)',
      equipment({ endOfLife: eol('2026-11-28') }),
      { status: 'authorized' },
    ],
    [
      'date limite la veille : non autorisé, fin de vie (H1)',
      equipment({ endOfLife: eol('2026-11-27') }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'date de fabrication inconnue : non autorisé, date limite inconnue',
      equipment({ endOfLife: unknown }),
      { status: 'not_authorized', reason: 'end_of_life_unknown' },
    ],
    [
      'un composant immobilisé : non autorisé, composant non utilisable (RM-10)',
      equipment({ code: 'DEG-00063', components: [brokenComponent, goodComponent] }),
      { status: 'not_authorized', reason: 'component_unusable' },
    ],
    [
      'des composants en règle : autorisé',
      equipment({ code: 'DEG-00063', components: [goodComponent] }),
      { status: 'authorized' },
    ],
    [
      'échéance de contrôle dépassée : à contrôler',
      equipment({ safety: overdue }),
      { status: 'to_inspect' },
    ],
    [
      'échéance vide : à contrôler',
      equipment({ safety: { recordedStatus: 'authorized', inspectionRequired: true } }),
      { status: 'to_inspect' },
    ],
    [
      'sans contrôle exigé ni échéance : autorisé',
      equipment({ safety: { recordedStatus: 'authorized', inspectionRequired: false } }),
      { status: 'authorized' },
    ],
    [
      'à contrôler enregistré : à contrôler',
      equipment({ safety: recorded('to_inspect') }),
      {
        status: 'to_inspect',
      },
    ],
    [
      'à contrôler enregistré et en fin de vie : non autorisé, fin de vie',
      equipment({ safety: recorded('to_inspect'), endOfLife: eol('2026-01-01') }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'à contrôler enregistré, date limite inconnue : non autorisé, date limite inconnue',
      equipment({ safety: recorded('to_inspect'), endOfLife: unknown }),
      { status: 'not_authorized', reason: 'end_of_life_unknown' },
    ],
    [
      'échéance dépassée et fin de vie : non autorisé, fin de vie',
      equipment({ safety: overdue, endOfLife: eol('2026-01-01') }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'fin de vie et composant : la fin de vie, plus grave (27/11)',
      equipment({ endOfLife: eol('2026-01-01'), components: [brokenComponent] }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'composant et date limite inconnue : le composant, plus grave (27/11)',
      equipment({ endOfLife: unknown, components: [brokenComponent] }),
      { status: 'not_authorized', reason: 'component_unusable' },
    ],
    [
      'immobilisé et en fin de vie : immobilisé, décidé par une personne',
      equipment({ safety: recorded('immobilized'), endOfLife: eol('2026-01-01') }),
      { status: 'immobilized' },
    ],
    [
      'immobilisé, un composant immobilisé : immobilisé',
      equipment({ safety: recorded('immobilized'), components: [brokenComponent] }),
      { status: 'immobilized' },
    ],
    [
      'rebuté, date limite inconnue : rebuté',
      equipment({ safety: recorded('disposed'), endOfLife: unknown }),
      { status: 'disposed' },
    ],
    // Décision du 07/12 (remplace H128) : jamais « à contrôler », qui mènerait à un contrôle refusé.
    [
      'type EPI sans liste, autorisé enregistré : non autorisé, liste de contrôle manquante',
      equipment({ checklistMissing: true }),
      { status: 'not_authorized', reason: 'checklist_missing' },
    ],
    [
      'type EPI sans liste, équipement neuf « à contrôler » (RM-26) : liste de contrôle manquante',
      equipment({
        safety: { recordedStatus: 'to_inspect', inspectionRequired: false },
        checklistMissing: true,
      }),
      { status: 'not_authorized', reason: 'checklist_missing' },
    ],
    [
      'type EPI sans liste, échéance dépassée : liste de contrôle manquante',
      equipment({ safety: overdue, checklistMissing: true }),
      { status: 'not_authorized', reason: 'checklist_missing' },
    ],
    [
      'type EPI sans liste et date limite inconnue : la liste d’abord (H118)',
      equipment({ checklistMissing: true, endOfLife: unknown }),
      { status: 'not_authorized', reason: 'checklist_missing' },
    ],
    [
      'type EPI sans liste et composant non utilisable : le composant, plus grave (27/11)',
      equipment({ checklistMissing: true, components: [brokenComponent] }),
      { status: 'not_authorized', reason: 'component_unusable' },
    ],
    [
      'type EPI sans liste et fin de vie : non autorisé, fin de vie',
      equipment({ checklistMissing: true, endOfLife: eol('2026-01-01') }),
      { status: 'not_authorized', reason: 'end_of_life' },
    ],
    [
      'type EPI sans liste, immobilisé : immobilisé',
      equipment({ checklistMissing: true, safety: recorded('immobilized') }),
      { status: 'immobilized' },
    ],
  ] as const)('%s', (_label, eq, expected) => {
    expect(effectiveSafetyStatus(eq, today)).toEqual(expected);
  });

  // Le statut effectif répond au verdict : même gravité, jamais plus permissif.
  const EXPECTED_FOR_TITLE: Readonly<Record<VerdictTitle, readonly string[]>> = {
    disposed: ['disposed'],
    immobilized: ['immobilized'],
    end_of_life: ['not_authorized:end_of_life'],
    not_usable: ['not_authorized:component_unusable'],
    // À contrôler enregistré l'emporte sur À compléter dans le titre, pas dans le statut.
    to_inspect: ['to_inspect', 'not_authorized:end_of_life_unknown'],
    to_complete: ['not_authorized:end_of_life_unknown', 'not_authorized:checklist_missing'],
    usable: ['authorized'],
    end_of_life_near: ['authorized'],
    loanable: ['authorized'],
  };
  const code = (s: ReturnType<typeof effectiveSafetyStatus>) =>
    s.status === 'not_authorized' ? `${s.status}:${s.reason}` : s.status;

  it('concorde avec evaluateVerdict, composants compris', () => {
    const endsOfLife: EndOfLife[] = [eol('2026-11-27'), eol('2030-01-01'), unknown];
    const components = [[], [goodComponent], [brokenComponent], [goodComponent, brokenComponent]];
    let count = 0;
    for (const recordedStatus of SAFETY_STATUSES)
      for (const due of [undefined, d('2026-11-27'), d('2027-10-12')])
        for (const endOfLife of endsOfLife)
          for (const parts of components)
            for (const checklistMissing of [false, true]) {
              const eq = equipment({
                safety:
                  due === undefined
                    ? { recordedStatus, inspectionRequired: true }
                    : { recordedStatus, inspectionRequired: true, nextInspectionDueOn: due },
                endOfLife,
                components: parts,
                checklistMissing,
              });
              const v = verdict(eq);
              const status = effectiveSafetyStatus(eq, today);
              expect(EXPECTED_FOR_TITLE[v.title]).toContain(code(status));
              // « Autorisé » si et seulement si l'équipement est utilisable.
              expect(status.status === 'authorized').toBe(v.usable);
              count += 1;
            }
    expect(count).toBe(4 * 3 * 3 * 4 * 2);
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
                  for (const kind of kinds) {
                    // Décisions du 06/12 : site qui prête ou non, type EPI avec ou sans liste.
                    // Les quatre cas tournent d'une combinaison à l'autre, pour garder le compte.
                    const turn = cases.length % 4;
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
                        siteLends: turn < 2,
                        checklistMissing: turn % 2 === 1,
                      }),
                      kind,
                    });
                  }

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
      // Un site qui ne prête pas ne prête rien ; un type EPI sans liste n'est jamais utilisable.
      if (eq.siteLends === false) expect(v.loanable).toBe(false);
      if (eq.checklistMissing === true) expect(v.usable).toBe(false);
      // Le statut effectif n'est jamais plus permissif que le verdict (validé le 07/12).
      expect(effectiveSafetyStatus(eq, today).status === 'authorized').toBe(v.usable);
    }
  });
});
