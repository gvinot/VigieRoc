import { describe, expect, it } from 'vitest';
import { isoDate as d } from './dates';
import {
  combineEndOfLife,
  computeEndOfLife,
  endOfLifeLifted,
  safetyStatusAfterDateChange,
  selectLifespanRules,
  type EndOfLife,
  type LifespanDates,
  type LifespanRule,
  type LifespanSubject,
} from './lifespan';

const harness: LifespanSubject = {
  modelId: 'model-bau-m',
  manufacturerId: 'fab-a',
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
    source: 'manufacturer',
    scope,
    durations: { fromManufactureMonths: 120 },
    validFrom: d('2000-01-01'),
    ...extra,
  };
}

const ids = (rules: readonly LifespanRule[]) => rules.map((r) => r.id);

describe('RM-09 : la règle la plus spécifique de chaque source', () => {
  const category = rule('categorie', { level: 'category', categoryId: 'cat-escalade' });
  const type = rule('type', { level: 'type', typeId: 'type-bau' });
  const manufacturerType = rule('fabricant-type', {
    level: 'manufacturer_type',
    manufacturerId: 'fab-a',
    typeId: 'type-bau',
  });
  const model = rule('modele', { level: 'model', modelId: 'model-bau-m' });
  const otherModel = rule('autre-modele', { level: 'model', modelId: 'model-autre' });
  const today = d('2026-12-02');

  it.each([
    [[category, type, manufacturerType, model], 'modele'],
    [[category, type, manufacturerType], 'fabricant-type'],
    [[category, type], 'type'],
    [[category, otherModel], 'categorie'],
  ] as const)('parmi les règles du fabricant n° %#, choisit %s', (rules, expected) => {
    expect(ids(selectLifespanRules(rules, harness, today))).toEqual([expected]);
  });

  it('Q43 : garde la plus spécifique de la norme et celle du fabricant', () => {
    const standardCategory = rule('norme-categorie', category.scope, { source: 'standard' });
    const standardType = rule('norme-type', type.scope, { source: 'standard' });
    expect(
      ids(selectLifespanRules([standardCategory, standardType, model, type], harness, today)),
    ).toEqual(['norme-type', 'modele']);
  });

  it('ne retient aucune règle qui ne correspond pas', () => {
    expect(selectLifespanRules([otherModel], harness, today)).toEqual([]);
  });

  it('H3 : prend la version valide à la date du calcul, dernier jour inclus', () => {
    const v1 = rule('v1', type.scope, { validUntil: d('2026-06-30') });
    const v2 = rule('v2', type.scope, { validFrom: d('2026-07-01') });
    expect(ids(selectLifespanRules([v1, v2], harness, d('2026-06-30')))).toEqual(['v1']);
    expect(ids(selectLifespanRules([v1, v2], harness, d('2026-07-01')))).toEqual(['v2']);
    expect(selectLifespanRules([v2], harness, d('2026-06-30'))).toEqual([]);
  });

  it('signale deux versions de même source et de même portée valides le même jour', () => {
    expect(() => selectLifespanRules([type, { ...type, id: 'type-bis' }], harness, today)).toThrow(
      /en double/,
    );
  });

  it('accepte une norme et un fabricant de même portée', () => {
    const standardType = rule('norme-type', type.scope, { source: 'standard' });
    expect(ids(selectLifespanRules([type, standardType], harness, today))).toEqual([
      'norme-type',
      'type',
    ]);
  });
});

describe('RM-08 et RM-32 : calcul de la date limite selon une règle', () => {
  const tenYears = rule('r', { level: 'type', typeId: 'type-bau' });
  const inService: LifespanDates = {
    manufacturedOn: d('2020-03-15'),
    firstUseStatus: 'in_service',
    firstUsedOn: d('2021-05-01'),
  };

  it('H1 : compte la durée depuis la fabrication, même quantième', () => {
    expect(computeEndOfLife(inService, [tenYears], { isPpe: true })).toEqual({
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
    expect(computeEndOfLife(inService, [r], { isPpe: true })).toMatchObject({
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
    expect(computeEndOfLife(neverUsed, [r], { isPpe: true })).toMatchObject({
      date: '2025-03-15',
      boundBy: 'storage',
    });
  });

  it('H2 : n’applique plus la durée de stockage une fois en service', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, storageMonths: 60 },
    });
    expect(computeEndOfLife(inService, [r], { isPpe: true })).toMatchObject({
      date: '2030-03-15',
      boundBy: 'manufacture',
    });
  });

  it('n’applique pas la durée depuis la première utilisation à un équipement jamais utilisé', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
    });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'never_used' }, [r], {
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
    expect(computeEndOfLife(dates, [tenYears], { isPpe: true })).toEqual({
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
    expect(computeEndOfLife(dates, [tenYears], { isPpe: true })).toMatchObject({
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
    const result = computeEndOfLife(dates, [r], { isPpe: true });
    expect(result).toMatchObject({ date: '2026-01-10', boundBy: 'first_use' });
    expect(result).not.toHaveProperty('earliestAssumed');
  });

  it.each([
    // mise en service, précision, date limite, précision signalée
    ['2024-03-01', 'month', '2025-03-01', 'month'],
    ['2024-03-17', 'month', '2025-03-01', 'month'],
    ['2024-03-17', 'day', '2025-03-17', undefined],
    ['2024-03-17', undefined, '2025-03-17', undefined],
  ] as const)(
    'RM-32 et décision du 05/12 : mise en service %s au %s près → date limite %s',
    (firstUsedOn, precision, expected, assumed) => {
      const r = rule('r', tenYears.scope, {
        durations: { fromManufactureMonths: 120, fromFirstUseMonths: 12 },
      });
      const result = computeEndOfLife(
        {
          manufacturedOn: d('2023-06-15'),
          firstUseStatus: 'in_service',
          firstUsedOn: d(firstUsedOn),
          ...(precision ? { firstUsedOnPrecision: precision } : {}),
        },
        [r],
        { isPpe: true },
      );
      expect(result).toMatchObject({ kind: 'known', date: expected, boundBy: 'first_use' });
      if (assumed) expect(result).toMatchObject({ earliestAssumed: assumed });
      else expect(result).not.toHaveProperty('earliestAssumed');
    },
  );

  it('RM-08 : date de fabrication inconnue, date limite indéterminée', () => {
    expect(
      computeEndOfLife({ firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') }, [tenYears], {
        isPpe: true,
      }),
    ).toEqual({ kind: 'undetermined', missing: ['manufacture_date'], ruleId: 'r' });
  });

  it('RM-08 : en service sans date de mise en service, et la règle en a besoin', () => {
    const r = rule('r', tenYears.scope, {
      durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
    });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'in_service' }, [r], {
        isPpe: true,
      }),
    ).toEqual({ kind: 'undetermined', missing: ['first_use_date'], ruleId: 'r' });
  });

  it('en service sans date de mise en service, quand la règle n’en a pas besoin', () => {
    expect(
      computeEndOfLife(
        { manufacturedOn: d('2020-03-15'), firstUseStatus: 'in_service' },
        [tenYears],
        { isPpe: true },
      ),
    ).toMatchObject({ kind: 'known', date: '2030-03-15' });
  });

  it('règle comptée seulement depuis la première utilisation, équipement jamais utilisé', () => {
    const r = rule('r', tenYears.scope, { durations: { fromFirstUseMonths: 60 } });
    expect(
      computeEndOfLife({ manufacturedOn: d('2020-03-15'), firstUseStatus: 'never_used' }, [r], {
        isPpe: true,
      }),
    ).toEqual({ kind: 'none', reason: 'not_in_service', ruleId: 'r' });
  });
});

describe('[VALIDÉ le 16/12, Q99] Les deux durées d’une notice : la plus proche', () => {
  const scope = { level: 'type', typeId: 'type-pio' } as const;
  // « 15 ans après la fabrication et 10 ans d'utilisation », donnés sur téléphone.
  const both = rule('n', scope, {
    durations: { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
  });
  const useOnly = rule('n', scope, { durations: { fromFirstUseMonths: 120 } });
  const made = { manufacturedOn: d('2020-03-15') } as const;

  it.each<[string, LifespanRule, LifespanDates, EndOfLife]>([
    [
      'les deux, jamais utilisé : seule la fabrication compte',
      both,
      { ...made, firstUseStatus: 'never_used' },
      { kind: 'known', date: d('2035-03-15'), boundBy: 'manufacture', ruleId: 'n' },
    ],
    [
      'les deux, en service tôt : l’utilisation est la plus proche',
      both,
      { ...made, firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') },
      { kind: 'known', date: d('2031-05-01'), boundBy: 'first_use', ruleId: 'n' },
    ],
    [
      'les deux, en service tard : la fabrication est la plus proche',
      both,
      { ...made, firstUseStatus: 'in_service', firstUsedOn: d('2026-06-01') },
      { kind: 'known', date: d('2035-03-15'), boundBy: 'manufacture', ruleId: 'n' },
    ],
    [
      'les deux, première utilisation au mois près (RM-32)',
      both,
      {
        ...made,
        firstUseStatus: 'in_service',
        firstUsedOn: d('2021-05-01'),
        firstUsedOnPrecision: 'month',
      },
      {
        kind: 'known',
        date: d('2031-05-01'),
        boundBy: 'first_use',
        ruleId: 'n',
        earliestAssumed: 'month',
      },
    ],
    [
      'les deux, en service sans date de première utilisation : indéterminée (RM-08)',
      both,
      { ...made, firstUseStatus: 'in_service' },
      { kind: 'undetermined', missing: ['first_use_date'], ruleId: 'n' },
    ],
    [
      'utilisation seule, jamais utilisé : pas encore de date limite',
      useOnly,
      { ...made, firstUseStatus: 'never_used' },
      { kind: 'none', reason: 'not_in_service', ruleId: 'n' },
    ],
    [
      'utilisation seule, en service',
      useOnly,
      { ...made, firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') },
      { kind: 'known', date: d('2031-05-01'), boundBy: 'first_use', ruleId: 'n' },
    ],
    // Q103 [VALIDÉ le 16/12, décision de Guillaume] : la durée d'utilisation seule n'a pas besoin
    // de la fabrication ; la date limite vient dès que la première utilisation est connue.
    [
      'utilisation seule, date de fabrication inconnue : la date vient de la première utilisation',
      useOnly,
      { firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') },
      { kind: 'known', date: d('2031-05-01'), boundBy: 'first_use', ruleId: 'n' },
    ],
    [
      'utilisation seule, sans fabrication, première utilisation au mois près (RM-32)',
      useOnly,
      { firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01'), firstUsedOnPrecision: 'month' },
      {
        kind: 'known',
        date: d('2031-05-01'),
        boundBy: 'first_use',
        ruleId: 'n',
        earliestAssumed: 'month',
      },
    ],
    [
      'utilisation seule, sans fabrication ni première utilisation : indéterminée (RM-08)',
      useOnly,
      { firstUseStatus: 'in_service' },
      { kind: 'undetermined', missing: ['first_use_date'], ruleId: 'n' },
    ],
    [
      // [HYPOTHÈSE H228] Comme avec la date de fabrication : rien ne compte encore.
      'utilisation seule, sans fabrication, jamais utilisé : pas encore de date limite',
      useOnly,
      { firstUseStatus: 'never_used' },
      { kind: 'none', reason: 'not_in_service', ruleId: 'n' },
    ],
    [
      'les deux, date de fabrication inconnue : indéterminée (phase C, inchangé)',
      both,
      { firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') },
      { kind: 'undetermined', missing: ['manufacture_date'], ruleId: 'n' },
    ],
    [
      'utilisation et stockage, date de fabrication inconnue : indéterminée (inchangé)',
      rule('n', scope, { durations: { fromFirstUseMonths: 120, storageMonths: 60 } }),
      { firstUseStatus: 'in_service', firstUsedOn: d('2021-05-01') },
      { kind: 'undetermined', missing: ['manufacture_date'], ruleId: 'n' },
    ],
  ])('%s', (_label, r, dates, expected) => {
    expect(computeEndOfLife(dates, [r], { isPpe: true })).toEqual(expected);
  });

  it('la date limite se recalcule quand la première utilisation est saisie', () => {
    const before = computeEndOfLife({ ...made, firstUseStatus: 'never_used' }, [both], {
      isPpe: true,
    });
    const after = computeEndOfLife(
      { ...made, firstUseStatus: 'in_service', firstUsedOn: d('2024-09-01') },
      [both],
      { isPpe: true },
    );
    expect(before).toMatchObject({ date: '2035-03-15', boundBy: 'manufacture' });
    expect(after).toMatchObject({ date: '2034-09-01', boundBy: 'first_use' });
  });
});

describe('Q43 : entre norme et fabricant, la date la plus proche', () => {
  const dates: LifespanDates = {
    manufacturedOn: d('2020-03-15'),
    firstUseStatus: 'in_service',
    firstUsedOn: d('2021-05-01'),
  };
  const standard = (durations: LifespanRule['durations']) =>
    rule('norme', { level: 'type', typeId: 'type-bau' }, { source: 'standard', durations });
  const maker = (durations: LifespanRule['durations']) =>
    rule('fabricant', { level: 'model', modelId: 'model-bau-m' }, { durations });

  it.each([
    ['la norme est plus courte', 120, 144, '2030-03-15', 'norme'],
    ['le fabricant est plus court', 120, 96, '2028-03-15', 'fabricant'],
  ] as const)('%s', (_label, standardMonths, makerMonths, date, ruleId) => {
    expect(
      computeEndOfLife(
        dates,
        [
          standard({ fromManufactureMonths: standardMonths }),
          maker({ fromManufactureMonths: makerMonths }),
        ],
        { isPpe: true },
      ),
    ).toMatchObject({ kind: 'known', date, ruleId });
  });

  it('un fabricant « illimité » ne lève pas la limite de la norme', () => {
    expect(
      computeEndOfLife(dates, [standard({ fromManufactureMonths: 120 }), maker('unlimited')], {
        isPpe: true,
      }),
    ).toMatchObject({ kind: 'known', date: '2030-03-15', ruleId: 'norme' });
  });

  it('deux règles « illimitées » : pas de date limite', () => {
    expect(
      computeEndOfLife(dates, [standard('unlimited'), maker('unlimited')], { isPpe: true }),
    ).toEqual({ kind: 'none', reason: 'unlimited', ruleId: 'norme' });
  });

  it('une règle à la date indéterminée rend la date limite indéterminée', () => {
    const inServiceUnknown: LifespanDates = {
      manufacturedOn: d('2020-03-15'),
      firstUseStatus: 'in_service',
    };
    expect(
      computeEndOfLife(
        inServiceUnknown,
        [standard({ fromFirstUseMonths: 60 }), maker({ fromManufactureMonths: 120 })],
        { isPpe: true },
      ),
    ).toEqual({ kind: 'undetermined', missing: ['first_use_date'], ruleId: 'norme' });
  });
});

describe('Q42 : sans règle, ou règle « illimitée »', () => {
  const inService: LifespanDates = {
    manufacturedOn: d('2020-03-15'),
    firstUseStatus: 'in_service',
    firstUsedOn: d('2021-05-01'),
  };

  it('un EPI sans règle a une date limite indéterminée', () => {
    expect(computeEndOfLife(inService, [], { isPpe: true })).toEqual({
      kind: 'undetermined',
      missing: ['lifespan_rule'],
    });
  });
  it('un équipement qui n’est pas un EPI, sans règle, n’a pas de date limite', () => {
    expect(computeEndOfLife(inService, [], { isPpe: false })).toEqual({
      kind: 'none',
      reason: 'not_ppe',
    });
  });
  it('une règle « illimitée » ne donne pas de date limite', () => {
    const metal = rule('metal', { level: 'type', typeId: 'type-mou' }, { durations: 'unlimited' });
    expect(computeEndOfLife(inService, [metal], { isPpe: true })).toEqual({
      kind: 'none',
      reason: 'unlimited',
      ruleId: 'metal',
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

  it('H5 : devient indéterminée si un composant l’est', () => {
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

describe('[VALIDÉ le 07/12] RM-34 : une fin de vie levée par une modification de date', () => {
  const today = d('2026-12-07');
  const known = (date: string): EndOfLife => ({
    kind: 'known',
    date: d(date),
    boundBy: 'manufacture',
  });
  const unknown: EndOfLife = { kind: 'undetermined', missing: ['manufacture_date'] };
  const none: EndOfLife = { kind: 'none', reason: 'unlimited' };

  it.each([
    // avant, après, fin de vie levée
    ['dépassée → dans le futur', known('2026-01-01'), known('2029-03-01'), true],
    [
      'dépassée → aujourd’hui : utilisable ce jour-là (H1)',
      known('2026-01-01'),
      known('2026-12-07'),
      true,
    ],
    ['dépassée → encore dépassée', known('2026-01-01'), known('2026-06-01'), false],
    ['[HYPOTHÈSE H129] dépassée → indéterminée', known('2026-01-01'), unknown, true],
    ['[HYPOTHÈSE H129] dépassée → sans date limite', known('2026-01-01'), none, true],
    [
      'dans le futur → plus loin : pas de fin de vie avant',
      known('2028-01-01'),
      known('2030-01-01'),
      false,
    ],
    [
      'aujourd’hui → plus loin : pas encore une fin de vie (H1)',
      known('2026-12-07'),
      known('2030-01-01'),
      false,
    ],
    ['compléter une fiche : indéterminée → dans le futur', unknown, known('2029-03-01'), false],
    ['compléter une fiche : indéterminée → dépassée', unknown, known('2026-01-01'), false],
    ['sans date limite → dans le futur', none, known('2029-03-01'), false],
  ] as const)('%s', (_label, before, after, lifted) => {
    expect(endOfLifeLifted(before, after, today)).toBe(lifted);
  });

  it.each([
    // statut enregistré, avant, après, statut enregistré ensuite
    [
      'autorisé, fin de vie levée : à contrôler, jamais autorisé',
      'authorized',
      known('2026-01-01'),
      known('2029-03-01'),
      'to_inspect',
    ],
    [
      'autorisé, fin de vie levée vers une date inconnue : à contrôler',
      'authorized',
      known('2026-01-01'),
      unknown,
      'to_inspect',
    ],
    [
      'autorisé, fin de vie toujours là : autorisé',
      'authorized',
      known('2026-01-01'),
      known('2026-06-01'),
      'authorized',
    ],
    [
      'autorisé, date limite repoussée sans fin de vie : autorisé',
      'authorized',
      known('2028-01-01'),
      known('2030-01-01'),
      'authorized',
    ],
    [
      'autorisé, fiche complétée : autorisé (pas concerné)',
      'authorized',
      unknown,
      known('2029-03-01'),
      'authorized',
    ],
    [
      '[HYPOTHÈSE H129] à contrôler, fin de vie levée : à contrôler',
      'to_inspect',
      known('2026-01-01'),
      known('2029-03-01'),
      'to_inspect',
    ],
    [
      '[HYPOTHÈSE H129] immobilisé, fin de vie levée : immobilisé (RM-04)',
      'immobilized',
      known('2026-01-01'),
      known('2029-03-01'),
      'immobilized',
    ],
    [
      '[HYPOTHÈSE H129] rebuté, fin de vie levée : rebuté (RM-04)',
      'disposed',
      known('2026-01-01'),
      known('2029-03-01'),
      'disposed',
    ],
  ] as const)('%s', (_label, recorded, before, after, expected) => {
    expect(safetyStatusAfterDateChange(recorded, before, after, today)).toBe(expected);
  });
});

describe('[VALIDÉ le 07/12] RM-34 de bout en bout : « Modifier l’équipement » change une date', () => {
  // Le chemin de l'API (décision du 16/12) : la date limite recalculée avec la date modifiée, puis
  // le statut enregistré. Baudrier, 10 ans depuis la fabrication ; corde, 10 ans depuis la
  // fabrication et 5 ans depuis la mise en service.
  const today = d('2026-12-16');
  const harnessRule = rule('bau', { level: 'manufacturer_type', manufacturerId: 'f', typeId: 't' });
  const ropeRule = rule(
    'cor',
    { level: 'manufacturer_type', manufacturerId: 'f', typeId: 't' },
    { durations: { fromManufactureMonths: 120, fromFirstUseMonths: 60 } },
  );
  const inService = (manufacturedOn: string, firstUsedOn?: string): LifespanDates => ({
    manufacturedOn: d(manufacturedOn),
    manufacturedOnPrecision: 'month',
    firstUseStatus: 'in_service',
    ...(firstUsedOn ? { firstUsedOn: d(firstUsedOn), firstUsedOnPrecision: 'month' } : {}),
  });

  it.each<
    [string, LifespanRule, LifespanDates, LifespanDates, boolean, 'authorized' | 'to_inspect']
  >([
    [
      'fabrication corrigée de 2015 à 2020 : fin de vie levée, à contrôler',
      harnessRule,
      inService('2015-03-01'),
      inService('2020-03-01'),
      true,
      'to_inspect',
    ],
    [
      'fabrication corrigée de 2015 à 2016 : toujours en fin de vie, autorisé enregistré',
      harnessRule,
      inService('2015-03-01'),
      inService('2016-03-01'),
      false,
      'authorized',
    ],
    [
      'fabrication avancée de 2020 à 2015 : la fin de vie apparaît, rien n’est levé',
      harnessRule,
      inService('2020-03-01'),
      inService('2015-03-01'),
      false,
      'authorized',
    ],
    [
      'mise en service corrigée de 2020 à 2023 : la fin de vie disparaît',
      ropeRule,
      inService('2019-01-01', '2020-01-01'),
      inService('2019-01-01', '2023-01-01'),
      true,
      'to_inspect',
    ],
  ])('%s', (_label, r, before, after, lifted, status) => {
    const eolBefore = computeEndOfLife(before, [r], { isPpe: true });
    const eolAfter = computeEndOfLife(after, [r], { isPpe: true });
    expect(endOfLifeLifted(eolBefore, eolAfter, today)).toBe(lifted);
    expect(safetyStatusAfterDateChange('authorized', eolBefore, eolAfter, today)).toBe(status);
  });
});
