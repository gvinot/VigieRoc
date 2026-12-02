import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  combineEndOfLife,
  computeEndOfLife,
  selectLifespanRule,
  type EndOfLife,
  type LifespanDates,
  type LifespanRule,
  type LifespanSubject,
} from './lifespan';

const harness: LifespanSubject = {
  modelId: 'model-hirundos',
  manufacturerId: 'petzl',
  typeId: 'type-bau',
  categoryId: 'cat-escalade',
};

function rule(
  id: string,
  scope: LifespanRule['scope'],
  extra: Partial<LifespanRule> = {},
): LifespanRule {
  return {
    id,
    scope,
    durations: { fromManufactureMonths: 120 },
    validFrom: d('2000-01-01'),
    ...extra,
  };
}

describe('RM-09 : la règle la plus spécifique s’applique', () => {
  const category = rule('categorie', { level: 'category', categoryId: 'cat-escalade' });
  const type = rule('type', { level: 'type', typeId: 'type-bau' });
  const manufacturerType = rule('fabricant-type', {
    level: 'manufacturer_type',
    manufacturerId: 'petzl',
    typeId: 'type-bau',
  });
  const model = rule('modele', { level: 'model', modelId: 'model-hirundos' });
  const otherModel = rule('autre-modele', { level: 'model', modelId: 'model-autre' });
  const today = d('2026-12-02');

  it.each([
    [[category, type, manufacturerType, model], 'modele'],
    [[category, type, manufacturerType], 'fabricant-type'],
    [[category, type], 'type'],
    [[category, otherModel], 'categorie'],
  ] as const)('parmi %#, choisit %s', (rules, expected) => {
    expect(selectLifespanRule(rules, harness, today)?.id).toBe(expected);
  });

  it('ne retient aucune règle qui ne correspond pas', () => {
    expect(selectLifespanRule([otherModel], harness, today)).toBeUndefined();
  });

  it('prend la version valide à la date du calcul, dernier jour inclus', () => {
    const v1 = rule('v1', { level: 'type', typeId: 'type-bau' }, { validUntil: d('2026-06-30') });
    const v2 = rule('v2', { level: 'type', typeId: 'type-bau' }, { validFrom: d('2026-07-01') });
    expect(selectLifespanRule([v1, v2], harness, d('2026-06-30'))?.id).toBe('v1');
    expect(selectLifespanRule([v1, v2], harness, d('2026-07-01'))?.id).toBe('v2');
    expect(selectLifespanRule([v2], harness, d('2026-06-30'))).toBeUndefined();
  });

  it('signale deux versions de même portée valides le même jour (données incohérentes)', () => {
    expect(() => selectLifespanRule([type, { ...type, id: 'type-bis' }], harness, today)).toThrow(
      /en double/,
    );
  });
});

describe('RM-08 et RM-32 : calcul de la date limite', () => {
  const tenYears = rule('r', { level: 'type', typeId: 'type-bau' });
  const inService: LifespanDates = {
    manufacturedOn: d('2020-03-15'),
    firstUseStatus: 'in_service',
    firstUsedOn: d('2021-05-01'),
  };

  it('compte la durée depuis la fabrication', () => {
    expect(computeEndOfLife(inService, tenYears, { isPpe: true })).toEqual({
      kind: 'known',
      date: '2030-03-15',
      boundBy: 'manufacture',
      ruleId: 'r',
    });
  });

  it('prend la plus proche des durées applicables', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
    });
    expect(computeEndOfLife(inService, r, { isPpe: true })).toMatchObject({
      date: '2026-05-01',
      boundBy: 'first_use',
    });
  });

  it('applique la durée de stockage à un équipement jamais utilisé', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, storageMonths: 60 },
    });
    const neverUsed: LifespanDates = {
      manufacturedOn: d('2020-03-15'),
      firstUseStatus: 'never_used',
    };
    expect(computeEndOfLife(neverUsed, r, { isPpe: true })).toMatchObject({
      date: '2025-03-15',
      boundBy: 'storage',
    });
  });

  it('[H2] n’applique plus la durée de stockage une fois en service', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, storageMonths: 60 },
    });
    expect(computeEndOfLife(inService, r, { isPpe: true })).toMatchObject({
      date: '2030-03-15',
      boundBy: 'manufacture',
    });
  });

  it('n’applique pas la durée depuis la première utilisation à un équipement jamais utilisé', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
    });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'never_used' }, r, {
        isPpe: true,
      }),
    ).toMatchObject({ date: '2030-03-15', boundBy: 'manufacture' });
  });

  it('RM-32 : seule l’année est connue, la date limite part du 1er janvier', () => {
    const dates: LifespanDates = {
      manufacturedOn: d('2016-07-01'),
      manufacturedOnPrecision: 'year',
      firstUseStatus: 'in_service',
      firstUsedOn: d('2016-09-01'),
    };
    expect(computeEndOfLife(dates, tenYears, { isPpe: true })).toEqual({
      kind: 'known',
      date: '2026-01-01',
      boundBy: 'manufacture',
      earliestAssumed: 'year',
      ruleId: 'r',
    });
  });

  it('RM-32 : seul le mois est connu, la date limite part du 1er du mois', () => {
    const dates: LifespanDates = {
      manufacturedOn: d('2020-03-15'),
      manufacturedOnPrecision: 'month',
      firstUseStatus: 'never_used',
    };
    expect(computeEndOfLife(dates, tenYears, { isPpe: true })).toMatchObject({
      date: '2030-03-01',
      earliestAssumed: 'month',
    });
  });

  it('RM-32 : la précision n’est pas signalée quand une autre durée fixe la date', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 12 },
    });
    const dates: LifespanDates = {
      manufacturedOn: d('2020-03-15'),
      manufacturedOnPrecision: 'year',
      firstUseStatus: 'in_service',
      firstUsedOn: d('2025-01-10'),
    };
    const result = computeEndOfLife(dates, r, { isPpe: true });
    expect(result).toMatchObject({ date: '2026-01-10', boundBy: 'first_use' });
    expect(result).not.toHaveProperty('earliestAssumed');
  });

  it('RM-08 : date de fabrication inconnue, date limite indéterminée', () => {
    expect(
      computeEndOfLife({ firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') }, tenYears, {
        isPpe: true,
      }),
    ).toEqual({ kind: 'undetermined', missing: ['manufacture_date'], ruleId: 'r' });
  });

  it('RM-08 : en service sans date de mise en service, et la règle en a besoin', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
    });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'in_service' }, r, {
        isPpe: true,
      }),
    ).toEqual({ kind: 'undetermined', missing: ['first_use_date'], ruleId: 'r' });
  });

  it('en service sans date de mise en service, quand la règle n’en a pas besoin', () => {
    expect(
      computeEndOfLife(
        { manufacturedOn: d('2020-03-15'), firstUseStatus: 'in_service' },
        tenYears,
        {
          isPpe: true,
        },
      ),
    ).toMatchObject({ kind: 'known', date: '2030-03-15' });
  });

  it('règle comptée seulement depuis la première utilisation, équipement jamais utilisé', () => {
    const r = rule('r', tenYears.scope, { durations: { fromFirstUseMonths: 60 } });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'never_used' }, r, {
        isPpe: true,
      }),
    ).toEqual({ kind: 'none', reason: 'not_in_service', ruleId: 'r' });
  });

  describe('[PROPOSITION Q42] sans règle, ou règle « illimitée »', () => {
    it('un EPI sans règle a une date limite indéterminée', () => {
      expect(computeEndOfLife(inService, undefined, { isPpe: true })).toEqual({
        kind: 'undetermined',
        missing: ['lifespan_rule'],
      });
    });
    it('un équipement qui n’est pas un EPI, sans règle, n’a pas de date limite', () => {
      expect(computeEndOfLife(inService, undefined, { isPpe: false })).toEqual({
        kind: 'none',
        reason: 'not_ppe',
      });
    });
    it('une règle « illimitée » ne donne pas de date limite', () => {
      expect(
        computeEndOfLife(inService, rule('metal', tenYears.scope, { durations: 'unlimited' }), {
          isPpe: true,
        }),
      ).toEqual({ kind: 'none', reason: 'unlimited', ruleId: 'metal' });
    });
  });
});

describe('RM-10 : date limite d’un ensemble', () => {
  const known = (date: string): EndOfLife => ({
    kind: 'known',
    date: d(date),
    boundBy: 'manufacture',
  });
  const sling = { code: 'SAN-00301', endOfLife: known('2031-04-01') };
  const carabinerA = {
    code: 'MOU-00117',
    endOfLife: { kind: 'none', reason: 'unlimited' } as const,
  };
  const carabinerB = {
    code: 'MOU-00118',
    endOfLife: { kind: 'none', reason: 'unlimited' } as const,
  };

  it('prend la date la plus proche de ses composants, et dit lequel la fixe', () => {
    expect(
      combineEndOfLife(undefined, [
        carabinerA,
        sling,
        { code: 'SAN-00302', endOfLife: known('2029-01-01') },
      ]),
    ).toEqual({
      kind: 'known',
      date: '2029-01-01',
      boundBy: 'component',
      componentCode: 'SAN-00302',
    });
  });

  it('garde sa propre date si elle est la plus proche', () => {
    expect(combineEndOfLife(known('2028-06-01'), [sling])).toMatchObject({
      date: '2028-06-01',
      boundBy: 'manufacture',
    });
  });

  it('devient indéterminée si un composant l’est', () => {
    expect(
      combineEndOfLife(undefined, [
        sling,
        { code: 'MOU-00119', endOfLife: { kind: 'undetermined', missing: ['manufacture_date'] } },
      ]),
    ).toEqual({ kind: 'undetermined', missing: ['manufacture_date'] });
  });

  it('n’a pas de date limite si aucun composant n’en a', () => {
    expect(combineEndOfLife(undefined, [carabinerA, carabinerB])).toEqual({
      kind: 'none',
      reason: 'unlimited',
    });
  });

  it('ne déduit pas une absence de limite d’un ensemble vide', () => {
    expect(combineEndOfLife(undefined, [])).toEqual({
      kind: 'undetermined',
      missing: ['lifespan_rule'],
    });
  });
});
