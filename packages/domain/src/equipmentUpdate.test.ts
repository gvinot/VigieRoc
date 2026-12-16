import { describe, expect, it } from 'vitest';
import { compareDates, isoDate as d } from './dates';
import {
  CREATION_QUANTITY_MAX,
  creationQuantityRefusal,
  lifespanToChoose,
  modelChangeRefusal,
  noticeLifespanDurations,
  referenceLifespan,
  typeLifespanRefusal,
  typeLifespanRules,
  type NoticeLifespanYears,
  type TypeForLifespan,
} from './equipmentUpdate';
import type { EndOfLife, LifespanDurations, LifespanRule } from './lifespan';

describe('Décision du 12/12 : la quantité à la création, de 1 à 50', () => {
  it.each<[number, ReturnType<typeof creationQuantityRefusal>]>([
    [1, undefined],
    [3, undefined],
    [CREATION_QUANTITY_MAX, undefined],
    [0, 'below_one'],
    [-2, 'below_one'],
    [51, 'above_max'],
    [2.5, 'not_integer'],
    [Number.NaN, 'not_integer'],
  ])('%d → %s', (quantity, refusal) => {
    expect(creationQuantityRefusal(quantity)).toBe(refusal);
  });
});

describe('[HYPOTHÈSE H216] Changer le modèle d’un équipement', () => {
  const harness = { typeId: 'type-bau', isSet: false };
  it.each<[string, { typeId: string; isSet: boolean }, ReturnType<typeof modelChangeRefusal>]>([
    ['un autre baudrier : accepté', { typeId: 'type-bau', isSet: false }, undefined],
    [
      'un casque : le code porte le type (D-24)',
      { typeId: 'type-cas', isSet: false },
      'other_type',
    ],
    ['une dégaine, un ensemble', { typeId: 'type-bau', isSet: true }, 'set'],
  ])('%s', (_label, next, refusal) => {
    expect(modelChangeRefusal(harness, next)).toBe(refusal);
  });

  it('un ensemble garde son modèle, même pour un autre ensemble du même type', () => {
    expect(
      modelChangeRefusal({ typeId: 'type-deg', isSet: true }, { typeId: 'type-deg', isSet: true }),
    ).toBe('set');
  });
});

const rule = (
  id: string,
  scope: LifespanRule['scope'],
  extra: Partial<LifespanRule> = {},
): LifespanRule => ({
  id,
  source: 'manufacturer',
  scope,
  durations: { fromManufactureMonths: 120 },
  validFrom: d('2000-01-01'),
  ...extra,
});

const longe: TypeForLifespan = {
  typeId: 'type-lon',
  categoryId: 'cat-escalade',
  models: [{ modelId: 'model-lon', manufacturerId: 'fab-a' }],
};

describe('[HYPOTHÈSE H217] Les règles qui touchent un type', () => {
  it.each<[string, LifespanRule, boolean]>([
    ['sa propre règle', rule('r', { level: 'type', typeId: 'type-lon' }), true],
    [
      'un fabricant pour ce type',
      rule('r', { level: 'manufacturer_type', manufacturerId: 'fab-b', typeId: 'type-lon' }),
      true,
    ],
    ['un de ses modèles', rule('r', { level: 'model', modelId: 'model-lon' }), true],
    ['sa catégorie', rule('r', { level: 'category', categoryId: 'cat-escalade' }), true],
    ['un autre type', rule('r', { level: 'type', typeId: 'type-bau' }), false],
    ['un modèle d’un autre type', rule('r', { level: 'model', modelId: 'model-bau' }), false],
    ['une autre catégorie', rule('r', { level: 'category', categoryId: 'cat-neige' }), false],
  ])('%s → %s', (_label, r, touches) => {
    expect(typeLifespanRules([r], longe).length > 0).toBe(touches);
  });
});

describe('[HYPOTHÈSE H217] « Donner une durée de vie » sur la fiche', () => {
  const noRule: EndOfLife = { kind: 'undetermined', missing: ['lifespan_rule'] };
  const noDate: EndOfLife = { kind: 'undetermined', missing: ['manufacture_date'] };
  const known: EndOfLife = { kind: 'known', date: d('2030-01-01'), boundBy: 'manufacture' };
  it.each<[string, boolean, boolean, EndOfLife, boolean]>([
    // EPI, une règle touche le type, date limite, proposé
    ['un EPI sans aucune règle, date limite inconnue faute de règle', true, false, noRule, true],
    ['une règle touche le type : sur ordinateur', true, true, noRule, false],
    ['pas un EPI : aucune date limite exigée (Q42)', false, false, noRule, false],
    ['la date de fabrication manque : « Compléter la fiche »', true, false, noDate, false],
    ['une date limite connue', true, false, known, false],
  ])('%s', (_label, isPpe, typeHasRule, endOfLife, proposed) => {
    expect(lifespanToChoose({ isPpe, typeHasRule, endOfLife })).toBe(proposed);
  });
});

describe('[HYPOTHÈSE H217] « Comme un type existant » : la durée de vie qu’un type prête', () => {
  const today = d('2026-12-16');
  const validOn = (r: LifespanRule) =>
    compareDates(r.validFrom, today) <= 0 &&
    (r.validUntil === undefined || compareDates(today, r.validUntil) <= 0);
  const bauA = rule('a', { level: 'manufacturer_type', manufacturerId: 'fab-a', typeId: 't' });
  const bauB = rule('b', { level: 'manufacturer_type', manufacturerId: 'fab-b', typeId: 't' });

  it.each<[string, LifespanRule[], ReturnType<typeof referenceLifespan>]>([
    [
      'une règle : ses durées et sa source',
      [bauA],
      { source: 'manufacturer', durations: { fromManufactureMonths: 120 } },
    ],
    [
      'deux fabricants qui disent la même chose',
      [bauA, bauB],
      { source: 'manufacturer', durations: { fromManufactureMonths: 120 } },
    ],
    [
      'deux fabricants qui diffèrent : pas proposé',
      [bauA, { ...bauB, durations: { fromManufactureMonths: 60 } }],
      undefined,
    ],
    ['une norme et un fabricant : pas proposé', [bauA, { ...bauB, source: 'standard' }], undefined],
    [
      'illimitée (Q42)',
      [{ ...bauA, durations: 'unlimited' }],
      { source: 'manufacturer', durations: 'unlimited' },
    ],
    [
      'une version passée ne compte pas (H3)',
      [bauA, { ...bauB, durations: { fromManufactureMonths: 60 }, validUntil: d('2020-12-31') }],
      { source: 'manufacturer', durations: { fromManufactureMonths: 120 } },
    ],
    [
      'seulement la règle de sa catégorie : rien sur le type',
      [rule('c', { level: 'category', categoryId: 'cat' })],
      undefined,
    ],
    ['aucune règle', [], undefined],
  ])('%s', (_label, rules, expected) => {
    expect(referenceLifespan(rules, validOn)).toEqual(expected);
  });
});

describe('[HYPOTHÈSE H217, VALIDÉ le 16/12 Q99] Donner une durée de vie à un type', () => {
  type Notice = Parameters<typeof typeLifespanRefusal>[0]['notice'];
  it.each<[string, boolean, boolean, Notice, ReturnType<typeof typeLifespanRefusal>]>([
    ['10 ans depuis la fabrication', true, false, { fromManufactureYears: 10 }, undefined],
    ['10 ans depuis la première utilisation', true, false, { fromFirstUseYears: 10 }, undefined],
    [
      'les deux : 15 ans et 10 ans',
      true,
      false,
      { fromManufactureYears: 15, fromFirstUseYears: 10 },
      undefined,
    ],
    ['comme un type existant', true, false, undefined, undefined],
    ['1 an', true, false, { fromManufactureYears: 1 }, undefined],
    ['50 ans', true, false, { fromFirstUseYears: 50 }, undefined],
    ['aucune durée', true, false, {}, 'years_missing'],
    ['0 an', true, false, { fromManufactureYears: 0 }, 'years_invalid'],
    ['51 ans', true, false, { fromManufactureYears: 51 }, 'years_invalid'],
    ['7,5 ans', true, false, { fromFirstUseYears: 7.5 }, 'years_invalid'],
    [
      'les deux, l’une hors bornes',
      true,
      false,
      { fromManufactureYears: 15, fromFirstUseYears: 0 },
      'years_invalid',
    ],
    ['pas un EPI', false, false, { fromManufactureYears: 10 }, 'not_ppe'],
    [
      'une règle existe déjà : sur ordinateur',
      true,
      true,
      { fromManufactureYears: 10 },
      'has_rule',
    ],
  ])('%s', (_label, isPpe, typeHasRule, notice, refusal) => {
    expect(typeLifespanRefusal({ isPpe, typeHasRule, notice })).toBe(refusal);
  });

  it.each<[NoticeLifespanYears, LifespanDurations]>([
    [{ fromManufactureYears: 10 }, { fromManufactureMonths: 120 }],
    [{ fromFirstUseYears: 10 }, { fromFirstUseMonths: 120 }],
    [
      { fromManufactureYears: 15, fromFirstUseYears: 10 },
      { fromManufactureMonths: 180, fromFirstUseMonths: 120 },
    ],
  ])('les années de la notice %o deviennent les durées %o', (notice, durations) => {
    expect(noticeLifespanDurations(notice)).toEqual(durations);
  });
});
