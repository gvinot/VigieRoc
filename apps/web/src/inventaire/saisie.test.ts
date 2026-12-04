/**
 * INV-03 · La saisie d'un nouvel équipement, d'après EquipementNouveauMobile : ce que l'écran lit
 * dans les champs, et le corps envoyé à POST /v1/equipment. Les règles (D-24, RM-11, RM-26, dates
 * dans le futur) restent à l'API.
 */
import { describe, expect, it } from 'vitest';
import {
  EMPTY_DRAFT,
  anotherIdentical,
  isDirty,
  parseEuros,
  parseMonthYear,
  toCreateBody,
  type Draft,
} from './saisie';

describe('parseMonthYear : la fabrication, au mois près (RM-32)', () => {
  it.each([
    ['03/2026', { year: 2026, month: 3 }],
    ['3/2026', { year: 2026, month: 3 }],
    [' 12/2019 ', { year: 2019, month: 12 }],
    ['03-2026', { year: 2026, month: 3 }],
    ['13/2026', undefined],
    ['00/2026', undefined],
    ['03/26', undefined],
    ['mars 2026', undefined],
    ['2026', undefined],
  ])('« %s » → %o', (text, value) => {
    expect(parseMonthYear(text)).toEqual(value);
  });
});

describe('parseEuros : le prix d’achat, en centimes', () => {
  it.each([
    ['69,90', 6990],
    ['69.90', 6990],
    ['70', 7000],
    ['1 250,5', 125050],
    [' 12,30 € ', 1230],
    // Phase C : un prix est vide s'il est inconnu, jamais 0.
    ['0', undefined],
    ['-5', undefined],
    ['12,345', undefined],
    ['douze', undefined],
  ])('« %s » → %s', (text, cents) => {
    expect(parseEuros(text)).toBe(cents);
  });
});

const MODEL = 'm1';
const SITE = 's1';
const draft = (over: Partial<Draft> = {}): Draft => ({
  ...EMPTY_DRAFT,
  modelId: MODEL,
  serial: '21B0477',
  manufactured: '03/2026',
  siteId: SITE,
  locationId: 'l1',
  ...over,
});

describe('toCreateBody : le corps envoyé, ou ce qui manque', () => {
  it.each<[string, Partial<Draft>, Record<string, unknown>]>([
    [
      'la maquette',
      {},
      {
        modelId: MODEL,
        serialNumber: '21B0477',
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        siteId: SITE,
        locationId: 'l1',
      },
    ],
    [
      'n° non fourni : son motif (RM-11)',
      { serial: '', serialNotProvided: true },
      {
        modelId: MODEL,
        serialMissingReason: 'not_provided',
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        siteId: SITE,
        locationId: 'l1',
      },
    ],
    [
      'coché « non fourni », le n° tapé avant n’est pas envoyé',
      { serialNotProvided: true },
      {
        modelId: MODEL,
        serialMissingReason: 'not_provided',
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        siteId: SITE,
        locationId: 'l1',
      },
    ],
    [
      'fabrication inconnue : rien n’est envoyé (RM-08)',
      { manufactured: '', locationId: '' },
      { modelId: MODEL, serialNumber: '21B0477', siteId: SITE },
    ],
    [
      'mise en service et achat',
      { firstUsedOn: '2026-11-15', purchasedOn: '2026-11-02', price: '69,90' },
      {
        modelId: MODEL,
        serialNumber: '21B0477',
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        firstUsedOn: '2026-11-15',
        siteId: SITE,
        locationId: 'l1',
        purchasedOn: '2026-11-02',
        purchasePriceCents: 6990,
      },
    ],
  ])('%s', (_case, over, body) => {
    expect(toCreateBody(draft(over))).toEqual({ body });
  });

  it.each<[string, Partial<Draft>, Record<string, string>]>([
    ['sans modèle', { modelId: '' }, { modelId: 'Choisissez le modèle.' }],
    [
      'ni n° ni « non fourni »',
      { serial: '  ' },
      { serial: 'Saisissez le n° de série, ou cochez « Non fourni par le fabricant ».' },
    ],
    [
      'fabrication illisible',
      { manufactured: '2026' },
      { manufactured: "Écrivez le mois et l'année, par exemple 03/2026." },
    ],
    ['sans site', { siteId: '' }, { siteId: 'Choisissez le site.' }],
    ['prix illisible', { price: '0' }, { price: 'Écrivez un montant, par exemple 69,90.' }],
    [
      'tout manque',
      { modelId: '', serial: '', siteId: '' },
      {
        modelId: 'Choisissez le modèle.',
        serial: 'Saisissez le n° de série, ou cochez « Non fourni par le fabricant ».',
        siteId: 'Choisissez le site.',
      },
    ],
  ])('%s', (_case, over, errors) => {
    const result = toCreateBody(draft(over));
    // Les espaces insécables des guillemets comptent comme des espaces.
    const plain = (o: Readonly<Record<string, string>>) =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/\s/g, ' ')]));
    expect('errors' in result ? plain(result.errors) : result).toEqual(errors);
  });
});

describe('« Créer un autre, identique » garde tout, sauf le n° de série', () => {
  it.each<[Partial<Draft>, Partial<Draft>]>([
    [{}, { serial: '' }],
    [
      { serial: '', serialNotProvided: true },
      { serial: '', serialNotProvided: true },
    ],
  ])('%o', (over, expected) => {
    expect(anotherIdentical(draft(over))).toEqual(draft({ ...over, ...expected }));
  });
});

describe('isDirty : quitter demande confirmation dès qu’un champ est rempli', () => {
  it.each<[Partial<Draft>, boolean]>([
    [{}, false],
    [{ modelId: 'm1' }, true],
    [{ serial: ' ' }, false],
    [{ serialNotProvided: true }, true],
    [{ price: '12' }, true],
  ])('%o → %s', (over, dirty) => {
    expect(isDirty({ ...EMPTY_DRAFT, ...over })).toBe(dirty);
  });
});
