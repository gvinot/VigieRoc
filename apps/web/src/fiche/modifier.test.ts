/**
 * « Modifier l'équipement » (décision du 16/12) : le formulaire rempli avec la fiche de l'API, et
 * le corps de PATCH /v1/equipment/{id}, où seuls les champs changés partent. Les règles (RM-11,
 * RM-34, dates dans le futur, modèle du même type) restent à l'API. La durée de vie d'un type créé
 * sur téléphone ([HYPOTHÈSE H217]) : ses mots, et le nombre d'années saisi.
 */
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import { MockStore } from '../mock/store';
import {
  EMPTY_LIFESPAN,
  lifespanBody,
  lifespanText,
  parseYears,
  type LifespanDraft,
} from './dureeDeVie';
import { MODIF_ERRORS, draftOf, toUpdateBody, type ModifDraft } from './modifier';

const store = new MockStore(isoDate('2026-12-16'));
const detail = (code: string) => store.scan(code).equipment;

/** BAU-00001 : n° de série connu, fabriqué au mois près. */
const eq = detail('BAU-00001');
/** BAU-00002 (V7) : seule l'année de fabrication est connue. */
const v7 = detail('BAU-00002');

describe('draftOf : le formulaire part de la fiche', () => {
  it('chaque champ à sa valeur, la date à sa précision', () => {
    const draft = draftOf(v7);
    expect(draft.serial).toBe(v7.serialNumber ?? '');
    expect(draft.internalName).toBe('');
    expect(draft.modelId).toBe(v7.modelId);
    expect(draft.manufactured).toEqual({
      precision: 'year',
      value: v7.manufacturedOn?.slice(0, 4),
    });
    expect(draft.loanMode).toBe(v7.loanModeOverride ?? '');
  });
});

describe('toUpdateBody : seuls les champs changés partent, avec la version', () => {
  const change = (over: Partial<ModifDraft>, from = eq) =>
    toUpdateBody(from, { ...draftOf(from), ...over });

  it.each<[string, Partial<ModifDraft>, Record<string, unknown>]>([
    ['un nom interne', { internalName: ' Baudrier rouge ' }, { internalName: 'Baudrier rouge' }],
    ['un n° de série', { serial: ' ZZ-0001 ' }, { serialNumber: 'ZZ-0001' }],
    ['« non fourni »', { serialNotProvided: true }, { serialMissingReason: 'not_provided' }],
    ['la modalité', { loanMode: 'official_outing' }, { loanMode: 'official_outing' }],
    ['la date d’achat, au jour', { purchasedOn: '2024-05-02' }, { purchasedOn: '2024-05-02' }],
    [
      'la fabrication, à l’année',
      { manufactured: { precision: 'year', value: '2019' } },
      { manufacturedOn: '2019-01-01', manufacturedOnPrecision: 'year' },
    ],
  ])('%s', (_case, over, changes) => {
    expect(change(over)).toEqual({ body: { version: eq.version, ...changes } });
  });

  it('V7 : la même année, mais au mois près, part avec sa précision (RM-34 à l’API)', () => {
    expect(change({ manufactured: { precision: 'month', value: '2024-03' } }, v7)).toEqual({
      body: { version: v7.version, manufacturedOn: '2024-03-01', manufacturedOnPrecision: 'month' },
    });
  });

  it('un nom interne vidé : null, le titre redevient le modèle', () => {
    const named = { ...eq, internalName: 'Baudrier rouge' };
    expect(change({ internalName: '  ' }, named)).toEqual({
      body: { version: eq.version, internalName: null },
    });
  });

  it('rien de changé : rien ne part', () => {
    expect(change({})).toEqual({ unchanged: true });
  });

  it.each<[string, Partial<ModifDraft>, Record<string, string>]>([
    ['un n° connu ne s’efface pas', { serial: ' ' }, { serial: MODIF_ERRORS.serial }],
    [
      'une date connue ne s’efface pas',
      { manufactured: { precision: 'month', value: '' } },
      { manufactured: MODIF_ERRORS.kept },
    ],
    [
      'une année illisible',
      { manufactured: { precision: 'year', value: '19' } },
      { manufactured: MODIF_ERRORS.date },
    ],
  ])('%s', (_case, over, errors) => {
    expect(change(over)).toEqual({ errors });
  });
});

describe('[HYPOTHÈSE H217] la durée de vie d’un type, en clair', () => {
  it.each<[Parameters<typeof lifespanText>[0], string]>([
    [{ fromManufactureMonths: 120 }, '10 ans depuis la fabrication'],
    [{ fromManufactureMonths: 12 }, '1 an depuis la fabrication'],
    [{ fromManufactureMonths: 18 }, '18 mois depuis la fabrication'],
    [
      { fromManufactureMonths: 120, fromFirstUseMonths: 60 },
      '10 ans depuis la fabrication, 5 ans depuis la mise en service',
    ],
    ['unlimited', 'illimitée'],
  ])('%o → %s', (durations, text) => {
    expect(lifespanText(durations)).toBe(text);
  });

  it.each<[string, { years: number } | { error: string }]>([
    ['7', { years: 7 }],
    [' 50 ', { years: 50 }],
    ['0', { error: "Écrivez un nombre entier d'années, de 1 à 50." }],
    ['51', { error: "Écrivez un nombre entier d'années, de 1 à 50." }],
    ['7,5', { error: "Écrivez un nombre entier d'années, de 1 à 50." }],
    ['', { error: "Écrivez un nombre entier d'années, de 1 à 50." }],
  ])('« %s »', (text, parsed) => {
    expect(parseYears(text)).toEqual(parsed);
  });
});

describe('[VALIDÉ le 16/12, Q99] La saisie de la durée de vie : fabrication, utilisation, ou les deux', () => {
  const YEARS = "Écrivez un nombre entier d'années, de 1 à 50.";
  const notice = (over: Partial<LifespanDraft>): LifespanDraft => ({
    ...EMPTY_LIFESPAN,
    mode: 'notice',
    ...over,
  });
  it.each<[string, LifespanDraft, boolean, ReturnType<typeof lifespanBody>]>([
    [
      'depuis la fabrication',
      notice({ manufactureYears: '10' }),
      false,
      { body: { source: 'manufacturer_notice', fromManufactureYears: 10 } },
    ],
    [
      'depuis la première utilisation',
      notice({ count: 'first_use', firstUseYears: '10' }),
      false,
      { body: { source: 'manufacturer_notice', fromFirstUseYears: 10 } },
    ],
    [
      'les deux',
      notice({ count: 'both', manufactureYears: '15', firstUseYears: '10' }),
      false,
      { body: { source: 'manufacturer_notice', fromManufactureYears: 15, fromFirstUseYears: 10 } },
    ],
    [
      'un champ caché ne compte pas',
      notice({ count: 'first_use', manufactureYears: '15', firstUseYears: '10' }),
      false,
      { body: { source: 'manufacturer_notice', fromFirstUseYears: 10 } },
    ],
    [
      'les deux, une seule saisie',
      notice({ count: 'both', manufactureYears: '15' }),
      false,
      { errors: { firstUseYears: YEARS } },
    ],
    ['sur la fiche, rien de saisi', notice({}), false, { errors: { manufactureYears: YEARS } }],
    ['à la création du type, rien de saisi', notice({ count: 'both' }), true, { body: undefined }],
    [
      'à la création du type, une durée à moitié saisie',
      notice({ count: 'both', firstUseYears: '0' }),
      true,
      { errors: { manufactureYears: YEARS, firstUseYears: YEARS } },
    ],
    [
      'comme un type existant',
      { ...EMPTY_LIFESPAN, likeTypeId: 't' },
      false,
      { body: { likeTypeId: 't' } },
    ],
    [
      'comme un type, aucun choisi',
      EMPTY_LIFESPAN,
      false,
      { errors: { likeTypeId: 'Choisissez un type.' } },
    ],
    ['comme un type, à la création, aucun choisi', EMPTY_LIFESPAN, true, { body: undefined }],
  ])('%s', (_label, draft, optional, expected) => {
    expect(lifespanBody(draft, optional)).toEqual(expected);
  });
});
