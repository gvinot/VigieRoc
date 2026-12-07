import { describe, expect, it } from 'vitest';
import {
  InspectionCreateSchema,
  InspectionPreviewRequestSchema,
  InspectionTemplateSchema,
  ROUTES,
  route,
} from './index';

const EQUIPMENT = '01938aaa-0000-7000-8000-000000000001';
const TEMPLATE = '01938aaa-0000-7000-8000-000000000002';
const ANOMALY = '01938aaa-0000-7000-8000-000000000003';

/** Les cinq points du baudrier : conforme partout, sauf ce que le cas change. */
const answers = (over: Record<number, string> = {}) =>
  [1, 2, 3, 4, 5].map((order) => ({ order, result: over[order] ?? 'compliant' }));

const body = (over: Record<string, unknown> = {}) => ({
  equipmentId: EQUIPMENT,
  templateId: TEMPLATE,
  accessMode: 'scan',
  answers: answers(),
  physicalCondition: 'good',
  ...over,
});

describe('Contrôle (P7) : corps de POST /v1/inspections', () => {
  it.each([
    ['conforme partout', body()],
    [
      'un point « à surveiller », avec un commentaire (Q40)',
      body({
        answers: [
          ...answers().slice(0, 1),
          { order: 2, result: 'watch', comment: 'Fil un peu pelucheux, à revoir.' },
          ...answers().slice(2),
        ],
        notes: 'Coutures à revoir au prochain contrôle.',
      }),
    ],
    ['ouvert depuis la file : recherche', body({ accessMode: 'search' })],
    [
      'non conforme, gravité majeure (Q39), dégât constaté',
      body({ answers: answers({ 1: 'non_compliant' }), severity: 'major', nature: 'damage' }),
    ],
    [
      'non conforme, gravité critique (Q39), événement subi',
      body({ answers: answers({ 1: 'non_compliant' }), severity: 'critical', nature: 'event' }),
    ],
    // P8 : le contrôle de la remise en service, lié à l'anomalie (RM-05, H43).
    ['lié à une anomalie, conforme', body({ anomalyId: ANOMALY })],
    [
      'lié à une anomalie, non conforme : sans gravité, il n’en ouvre pas d’autre',
      body({ anomalyId: ANOMALY, answers: answers({ 1: 'non_compliant' }) }),
    ],
  ])('accepte : %s', (_, input) => {
    expect(InspectionCreateSchema.safeParse(input).error).toBeUndefined();
  });

  it.each([
    ['aucune réponse', body({ answers: [] })],
    ['le même point deux fois', body({ answers: [...answers(), { order: 1, result: 'watch' }] })],
    ['une réponse hors des trois choix', body({ answers: answers({ 3: 'bon' }) })],
    [
      'un point sans réponse : pas de valeur par défaut sur un point de sécurité',
      body({ answers: [{ order: 1 }, ...answers().slice(1)] }),
    ],
    ['sans état physique', body({ physicalCondition: undefined })],
    ['un état physique hors de la liste', body({ physicalCondition: 'correct' })],
    ['sans mode d’accès (R22)', body({ accessMode: undefined })],
    [
      'non conforme sans gravité : l’anomalie en demande une (Q39)',
      body({ answers: answers({ 1: 'non_compliant' }) }),
    ],
    [
      'non conforme, gravité mineure : un contrôle non conforme immobilise (P7, Q39)',
      body({ answers: answers({ 1: 'non_compliant' }), severity: 'minor' }),
    ],
    ['conforme avec une gravité : aucune anomalie à créer', body({ severity: 'major' })],
    [
      '[VALIDÉ le 07/12] non conforme, une gravité sans nature',
      body({ answers: answers({ 1: 'non_compliant' }), severity: 'major' }),
    ],
    ['conforme avec une nature', body({ nature: 'other' })],
    ['un commentaire vide', body({ answers: [{ order: 1, result: 'watch', comment: ' ' }] })],
    [
      'lié à une anomalie, non conforme avec une gravité : l’anomalie existe déjà',
      body({ anomalyId: ANOMALY, answers: answers({ 1: 'non_compliant' }), severity: 'major' }),
    ],
  ])('refuse : %s', (_, input) => {
    expect(InspectionCreateSchema.safeParse(input).success).toBe(false);
  });
});

describe('Contrôle (P7) : résultat avant l’enregistrement, POST /v1/inspections/preview', () => {
  it.each([
    ['les réponses', { equipmentId: EQUIPMENT, templateId: TEMPLATE, answers: answers() }, true],
    ['aucune réponse', { equipmentId: EQUIPMENT, templateId: TEMPLATE, answers: [] }, false],
    ['sans modèle de contrôle', { equipmentId: EQUIPMENT, answers: answers() }, false],
    // Q69, répondue le 07/12 : les états permis suivent la nature de l'anomalie à ouvrir.
    [
      'avec la nature de l’anomalie à ouvrir',
      { equipmentId: EQUIPMENT, templateId: TEMPLATE, answers: answers(), nature: 'event' },
      true,
    ],
    [
      'une nature hors des trois',
      { equipmentId: EQUIPMENT, templateId: TEMPLATE, answers: answers(), nature: 'chute' },
      false,
    ],
  ])('%s', (_, input, ok) => {
    expect(InspectionPreviewRequestSchema.safeParse(input).success).toBe(ok);
  });
});

describe('Contrôle (P7) : la liste de points à appliquer', () => {
  const template = {
    id: TEMPLATE,
    name: 'Baudrier',
    version: 1,
    periodMonths: 12,
    sourceLabel: 'Recommandations EPI FFME 2009',
    items: [{ order: 1, label: 'Sangles porteuses : ni coupure ni brûlure' }],
  };

  it('une liste d’au moins un point', () => {
    expect(InspectionTemplateSchema.parse(template)).toEqual(template);
  });

  it('P7, étape 5 : un point peut viser un composant de la dégaine', () => {
    const quickdraw = {
      ...template,
      name: 'Dégaine et ses trois composants',
      items: [
        {
          order: 1,
          label: 'Pas de corrosion',
          component: {
            code: 'MOU-00062',
            typeName: 'Mousqueton',
            modelName: 'Mousqueton côté point',
          },
        },
      ],
    };
    expect(InspectionTemplateSchema.parse(quickdraw)).toEqual(quickdraw);
    const noCode = {
      ...quickdraw,
      items: [{ order: 1, label: 'Pas de corrosion', component: {} }],
    };
    expect(InspectionTemplateSchema.safeParse(noCode).success).toBe(false);
  });

  it('Q22 : une liste vide n’est jamais servie comme une grille', () => {
    expect(InspectionTemplateSchema.safeParse({ ...template, items: [] }).success).toBe(false);
  });

  it('les routes du contrôle', () => {
    expect(ROUTES.inspections).toBe('/v1/inspections');
    expect(ROUTES.inspectionPreview).toBe('/v1/inspections/preview');
    expect(ROUTES.inspectionsDue).toBe('/v1/inspections/due');
    expect(route(ROUTES.equipmentInspectionTemplate, { id: EQUIPMENT })).toBe(
      `/v1/equipment/${EQUIPMENT}/inspection-template`,
    );
  });
});
