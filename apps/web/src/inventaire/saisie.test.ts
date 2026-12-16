/**
 * INV-03 · La saisie d'un nouvel équipement, d'après EquipementNouveauMobile : ce que l'écran lit
 * dans les champs, et le corps envoyé à POST /v1/equipment. Les règles (D-24, RM-11, RM-26, dates
 * dans le futur) restent à l'API.
 */
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  DRAFT_ERRORS,
  EMPTY_DRAFT,
  anotherIdentical,
  filterModels,
  firstUsedError,
  formatMonthYear,
  isDirty,
  manufacturedError,
  parseEuros,
  parseQuantity,
  parseMonthYear,
  typeMonthYear,
  toCreateBody,
  type Draft,
} from './saisie';

describe('parseMonthYear : la fabrication, au mois près (RM-32)', () => {
  it.each([
    ['03/2026', { year: 2026, month: 3 }],
    ['3/2026', { year: 2026, month: 3 }],
    [' 12/2019 ', { year: 2019, month: 12 }],
    ['03-2026', { year: 2026, month: 3 }],
    ['032026', { year: 2026, month: 3 }],
    ['13/2026', undefined],
    ['132026', undefined],
    ['00/2026', undefined],
    ['03/26', undefined],
    ['mars 2026', undefined],
    ['2026', undefined],
  ])('« %s » → %o', (text, value) => {
    expect(parseMonthYear(text)).toEqual(value);
  });
});

describe('typeMonthYear : la barre vient seule après le mois (clavier numérique)', () => {
  it.each([
    ['', '0', '0'],
    ['0', '03', '03/'],
    ['03/', '03/2', '03/2'],
    ['03/202', '03/2026', '03/2026'],
    ['03/2026', '03/20267', '03/2026'],
    ['', '3', '03/'],
    ['', '1', '1'],
    ['1', '12', '12/'],
    ['1', '13', '13/'],
    ['', '032026', '03/2026'],
    ['', '32026', '03/2026'],
    ['', '3/2026', '3/2026'],
    ['', '03/2026', '03/2026'],
    ['3', '3/', '3/'],
    ['03/', '03//', '03/'],
    ['', '03-2026', '03/2026'],
    ['', 'mars', ''],
    ['03/', '03', '03'],
    ['03', '0', '0'],
    ['03/20', '03/2', '03/2'],
  ])('« %s » puis « %s » → « %s »', (previous, next, shown) => {
    expect(typeMonthYear(previous, next)).toBe(shown);
  });

  it('saisi chiffre par chiffre, « 032026 » donne « 03/2026 »', () => {
    const shown = ['0', '3', '2', '0', '2', '6'].reduce(
      (text, digit) => typeMonthYear(text, text + digit),
      '',
    );
    expect(shown).toBe('03/2026');
  });
});

describe('formatMonthYear : en quittant le champ', () => {
  it.each([
    ['3/2026', '03/2026'],
    ['03/2026', '03/2026'],
    ['032026', '03/2026'],
    ['03/20', '03/20'],
    ['', ''],
  ])('« %s » → « %s »', (text, shown) => {
    expect(formatMonthYear(text)).toBe(shown);
  });
});

describe('manufacturedError : seulement un mois hors de 1 à 12, ou une date future', () => {
  const today = isoDate('2026-12-04');
  it.each([
    ['', undefined],
    ['0', undefined],
    ['03/', undefined],
    ['03/20', undefined],
    ['03/2026', undefined],
    ['3/2026', undefined],
    ['032026', undefined],
    ['12/2026', undefined],
    ['13', DRAFT_ERRORS.month],
    ['13/', DRAFT_ERRORS.month],
    ['13/2026', DRAFT_ERRORS.month],
    ['00/2026', DRAFT_ERRORS.month],
    ['0/2026', DRAFT_ERRORS.month],
    ['01/2027', DRAFT_ERRORS.manufacturedInFuture],
  ])('« %s » → %s', (text, error) => {
    expect(manufacturedError(text, today)).toBe(error);
  });
});

describe('firstUsedError : la mise en service au mois près (décision du 05/12)', () => {
  const today = isoDate('2026-12-04');
  it.each([
    ['', undefined],
    ['11/2026', undefined],
    // Le mois en cours est accepté : la mise en service a pu avoir lieu le 1er.
    ['12/2026', undefined],
    ['13/2026', DRAFT_ERRORS.month],
    ['01/2027', DRAFT_ERRORS.firstUsedInFuture],
  ])('« %s » → %s', (text, error) => {
    expect(firstUsedError(text, today)).toBe(error);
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
      { firstUsedOn: '11/2026', purchasedOn: '2026-11-02', price: '69,90' },
      {
        modelId: MODEL,
        serialNumber: '21B0477',
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        firstUsedOn: '2026-11-01',
        firstUsedOnPrecision: 'month',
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
    [
      'mois hors de 1 à 12',
      { manufactured: '13/2026' },
      { manufactured: 'Le mois va de 01 à 12.' },
    ],
    ['sans site', { siteId: '' }, { siteId: 'Choisissez le site.' }],
    ['prix illisible', { price: '0' }, { price: 'Écrivez un montant, par exemple 69,90.' }],
    ['quantité nulle', { quantity: '0' }, { quantity: 'Écrivez un nombre de 1 à 50.' }],
    ['quantité au-delà de 50', { quantity: '51' }, { quantity: 'Écrivez un nombre de 1 à 50.' }],
    [
      'quantité vide, et ni n° ni « non fourni »',
      { quantity: '', serial: '' },
      {
        quantity: 'Écrivez un nombre de 1 à 50.',
        serial: 'Saisissez le n° de série, ou cochez « Non fourni par le fabricant ».',
      },
    ],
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

describe('parseQuantity : la quantité à la création (décision du 12/12)', () => {
  it.each<[string, number | undefined]>([
    ['1', 1],
    [' 3 ', 3],
    ['50', 50],
    ['0', undefined],
    ['51', undefined],
    ['2,5', undefined],
    ['-2', undefined],
    ['', undefined],
    ['deux', undefined],
  ])('« %s » → %s', (text, quantity) => {
    expect(parseQuantity(text)).toBe(quantity);
  });
});

describe('toCreateBody en quantité : plusieurs unités, sans n° de série', () => {
  it.each<[string, Partial<Draft>, Record<string, unknown>]>([
    [
      '3 unités : le n° tapé n’est pas envoyé, chacune l’aura ensuite',
      { quantity: '3' },
      {
        modelId: MODEL,
        quantity: 3,
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        siteId: SITE,
        locationId: 'l1',
      },
    ],
    [
      '50 unités, sans n° de série ni « non fourni »',
      { quantity: '50', serial: '' },
      {
        modelId: MODEL,
        quantity: 50,
        manufacturedOn: '2026-03-01',
        manufacturedOnPrecision: 'month',
        siteId: SITE,
        locationId: 'l1',
      },
    ],
  ])('%s', (_case, over, batch) => {
    expect(toCreateBody(draft(over))).toEqual({ batch });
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
    [{ quantity: '1' }, false],
    [{ quantity: '3' }, true],
    [{ quantity: '' }, true],
  ])('%o → %s', (over, dirty) => {
    expect(isDirty({ ...EMPTY_DRAFT, ...over })).toBe(dirty);
  });
});

describe('filterModels : la recherche du modèle ([HYPOTHÈSE H63])', () => {
  const models = [
    { name: 'Baudrier réglable, taille M', manufacturerName: 'Fabricant A', typeName: 'Baudrier' },
    { name: 'Corde 9,8 mm', manufacturerName: 'Béal', typeName: 'Corde à simple' },
    { name: 'Casque Boreo', manufacturerName: 'Petzl', typeName: 'Casque' },
    { name: 'Sirocco', manufacturerName: 'Petzl', typeName: 'Casque' },
  ];
  it.each([
    // tapé, modèles trouvés
    ['', ['Baudrier réglable, taille M', 'Corde 9,8 mm', 'Casque Boreo', 'Sirocco']],
    ['   ', ['Baudrier réglable, taille M', 'Corde 9,8 mm', 'Casque Boreo', 'Sirocco']],
    // La désignation, sans accents ni majuscules.
    ['REGLABLE', ['Baudrier réglable, taille M']],
    // La marque.
    ['beal', ['Corde 9,8 mm']],
    ['petzl', ['Casque Boreo', 'Sirocco']],
    // Le type, même absent de la désignation.
    ['casque', ['Casque Boreo', 'Sirocco']],
    ['simple', ['Corde 9,8 mm']],
    // Chaque mot compte, dans n'importe quel ordre.
    ['petzl siro', ['Sirocco']],
    ['casque béal', []],
    ['mammut', []],
  ])('« %s » → %o', (query, names) => {
    expect(filterModels(models, query).map((m) => m.name)).toEqual(names);
  });
});
