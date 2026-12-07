import {
  SAFETY_STATUSES,
  AVAILABILITIES,
  LOAN_MODES,
  evaluateVerdict,
  isoDate,
  type EndOfLife,
  type EquipmentState,
} from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  DateTimeSchema,
  EndOfLifeSchema,
  EquipmentListQuerySchema,
  InternalCodeSchema,
  IsoDateSchema,
  ROUTES,
  VerdictSchema,
  route,
} from './index';

describe('Conventions', () => {
  it('dates calendaires et instants', () => {
    expect(IsoDateSchema.safeParse('2026-12-02').success).toBe(true);
    expect(IsoDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(DateTimeSchema.safeParse('2026-12-02T09:30:00.000Z').success).toBe(true);
    expect(DateTimeSchema.safeParse('2026-12-02').success).toBe(false);
  });
  it('identifiants internes (D-24)', () => {
    expect(InternalCodeSchema.safeParse('BAU-00042').success).toBe(true);
    expect(InternalCodeSchema.safeParse('bau-42').success).toBe(false);
  });
  it('routes', () => {
    expect(route(ROUTES.scan, { code: 'BAU-00042' })).toBe('/v1/scan/BAU-00042');
    expect(() => route(ROUTES.equipment)).toThrow(/manquant/);
  });
  it('filtres de l’inventaire : booléens et limites', () => {
    expect(EquipmentListQuerySchema.parse({ includeDisposed: 'true', limit: '20' })).toMatchObject({
      includeDisposed: true,
      limit: 20,
    });
    expect(EquipmentListQuerySchema.parse({})).toMatchObject({ limit: 50 });
    expect(EquipmentListQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
  it.each([
    ['inspection_overdue', ['inspection_overdue']],
    [
      'obsolescence_n1,obsolescence_n2,end_of_life_passed',
      ['obsolescence_n1', 'obsolescence_n2', 'end_of_life_passed'],
    ],
  ])('filtre alert=%s : une ou plusieurs alertes, séparées par des virgules', (alert, expected) => {
    expect(EquipmentListQuerySchema.parse({ alert }).alert).toEqual(expected);
  });
  it.each([['peut-etre'], ['obsolescence_n1,peut-etre'], [''], ['obsolescence_n1,']])(
    'refuse alert=%j',
    (alert) => {
      expect(EquipmentListQuerySchema.safeParse({ alert }).success).toBe(false);
    },
  );
  // Demande du 06/12 (H101) : plusieurs valeurs par filtre, séparées par des virgules.
  const A = '0193a8e0-0000-7000-8000-000000000001';
  const B = '0193a8e0-0000-7000-8000-000000000002';
  it.each([
    ['siteId', A, [A]],
    ['siteId', `${A},${B}`, [A, B]],
    ['typeId', `${A},${B}`, [A, B]],
    ['locationId', `${A},none`, [A, 'none']],
    ['safetyStatus', 'to_inspect,immobilized', ['to_inspect', 'immobilized']],
    // Validé le 07/12 : « Non autorisé », calculé, se filtre comme les statuts enregistrés.
    ['safetyStatus', 'not_authorized,authorized', ['not_authorized', 'authorized']],
    ['availability', 'on_loan,missing', ['on_loan', 'missing']],
    ['borrowerId', `${A},${B}`, [A, B]],
    ['label', 'unlabeled,printed', ['unlabeled', 'printed']],
  ])('filtre %s=%s', (key, value, expected) => {
    expect(EquipmentListQuerySchema.parse({ [key]: value })).toMatchObject({ [key]: expected });
  });
  it.each([
    ['siteId', `${A},`],
    ['locationId', 'ailleurs'],
    ['label', 'perdue'],
    // Verdict garde un seul choix : ses valeurs s'emboîtent (H33).
    ['verdictFilter', 'loanable,usable'],
    ['categoryId', `${A},${B}`],
  ])('refuse %s=%s', (key, value) => {
    expect(EquipmentListQuerySchema.safeParse({ [key]: value }).success).toBe(false);
  });
});

describe('Le verdict du domaine passe la validation du contrat', () => {
  const today = isoDate('2026-11-28');
  const ends: EndOfLife[] = [
    { kind: 'known', date: isoDate('2026-12-10'), boundBy: 'manufacture', earliestAssumed: 'year' },
    {
      kind: 'known',
      date: isoDate('2026-01-01'),
      boundBy: 'component',
      componentCode: 'SAN-00301',
    },
    { kind: 'undetermined', missing: ['manufacture_date'] },
    { kind: 'none', reason: 'unlimited', ruleId: 'r' },
  ];
  it('sur toutes les combinaisons de statut, disponibilité, modalité et date limite', () => {
    for (const recordedStatus of SAFETY_STATUSES)
      for (const availability of AVAILABILITIES)
        for (const loanMode of LOAN_MODES)
          for (const endOfLife of ends) {
            const eq: EquipmentState = {
              code: 'DEG-00040',
              safety: {
                recordedStatus,
                inspectionRequired: true,
                nextInspectionDueOn: isoDate('2026-10-12'),
              },
              endOfLife,
              availability,
              loanEnabled: true,
              loanMode,
              components: [
                {
                  code: 'MOU-00041',
                  parentCode: 'DEG-00040',
                  safety: { recordedStatus: 'immobilized', inspectionRequired: false },
                  endOfLife: { kind: 'none', reason: 'unlimited' },
                  availability,
                  loanEnabled: true,
                  loanMode: 'not_loanable',
                },
              ],
            };
            expect(EndOfLifeSchema.safeParse(endOfLife).success).toBe(true);
            const parsed = VerdictSchema.safeParse(evaluateVerdict(eq, today));
            expect(parsed.error).toBeUndefined();
          }
  });
});
