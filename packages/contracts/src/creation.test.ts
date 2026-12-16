import { describe, expect, it } from 'vitest';
import {
  EquipmentCreateSchema,
  EquipmentTypeCreateSchema,
  TypeLifespanCreateSchema,
} from './index';

const MODEL = '01938aaa-0000-7000-8000-000000000001';
const SITE = '01938aaa-0000-7000-8000-000000000002';

const body = (over: Record<string, unknown> = {}) => ({
  modelId: MODEL,
  siteId: SITE,
  serialNumber: '21A0457',
  manufacturedOn: '2026-03-01',
  manufacturedOnPrecision: 'month',
  ...over,
});

describe('Création (INV-03) : corps de POST /v1/equipment', () => {
  it.each([
    ['un n° de série, fabrication au mois près', body()],
    [
      'n° non fourni par le fabricant, avec son motif (RM-11)',
      body({ serialNumber: undefined, serialMissingReason: 'not_provided' }),
    ],
    [
      'fabrication inconnue : la date limite sera indéterminée (RM-08)',
      body({ manufacturedOn: undefined, manufacturedOnPrecision: undefined }),
    ],
    [
      'mise en service et achat renseignés',
      body({ firstUsedOn: '2026-11-15', purchasedOn: '2026-11-02', purchasePriceCents: 6990 }),
    ],
  ])('accepte : %s', (_case, input) => {
    expect(EquipmentCreateSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    ['ni n° de série ni motif', body({ serialNumber: undefined })],
    ['un n° et un motif à la fois', body({ serialMissingReason: 'not_provided' })],
    ['un n° vide', body({ serialNumber: '   ' })],
    ['une date de fabrication sans précision', body({ manufacturedOnPrecision: undefined })],
    ['une précision sans date', body({ manufacturedOn: undefined })],
    ['un prix nul (phase C : jamais 0)', body({ purchasePriceCents: 0 })],
    ['sans site', body({ siteId: undefined })],
    ['sans modèle', body({ modelId: undefined })],
  ])('refuse : %s', (_case, input) => {
    expect(EquipmentCreateSchema.safeParse(input).success).toBe(false);
  });
});

describe('[VALIDÉ le 16/12, Q99] Durée de vie d’un type : POST /v1/equipment-types/{id}/lifespan-rule', () => {
  const notice = (over: Record<string, unknown>) => ({ source: 'manufacturer_notice', ...over });
  it.each([
    ['depuis la fabrication', notice({ fromManufactureYears: 10 })],
    ['depuis la première utilisation', notice({ fromFirstUseYears: 10 })],
    ['les deux', notice({ fromManufactureYears: 15, fromFirstUseYears: 10 })],
    ['comme un type existant', { likeTypeId: MODEL }],
  ])('accepte : %s', (_case, input) => {
    expect(TypeLifespanCreateSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    ['aucune durée', notice({})],
    ['0 an', notice({ fromFirstUseYears: 0 })],
    ['51 ans', notice({ fromManufactureYears: 51 })],
    ['sans sa source', { fromManufactureYears: 10 }],
  ])('refuse : %s', (_case, input) => {
    expect(TypeLifespanCreateSchema.safeParse(input).success).toBe(false);
  });

  it('se donne aussi à la création du type, facultative', () => {
    const type = { name: 'Piolet traction', categoryId: SITE, code: 'PIT', isPpe: true };
    expect(EquipmentTypeCreateSchema.safeParse(type).success).toBe(true);
    expect(
      EquipmentTypeCreateSchema.safeParse({
        ...type,
        lifespan: notice({ fromManufactureYears: 15, fromFirstUseYears: 10 }),
      }).success,
    ).toBe(true);
    expect(EquipmentTypeCreateSchema.safeParse({ ...type, lifespan: notice({}) }).success).toBe(
      false,
    );
  });
});
