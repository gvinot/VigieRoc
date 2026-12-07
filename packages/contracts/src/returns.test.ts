import { describe, expect, it } from 'vitest';
import {
  ROUTES,
  ReturnCreateSchema,
  ReturnPreviewRequestSchema,
  ReturnRefusedProblemSchema,
  ReturnWarningSchema,
} from './index';

const problem = (over: Record<string, unknown> = {}) => ({
  description: 'Fêlure sur la coque, côté gauche.',
  nature: 'event',
  severity: 'major',
  immobilize: true,
  ...over,
});

describe('Retour (P6) : corps de POST /v1/returns', () => {
  it.each([
    ['un code scanné, sans remarque', { lines: [{ code: 'BAU-00143' }] }],
    [
      'plusieurs codes, dans n’importe quel ordre',
      { lines: [{ code: 'DEG-00031' }, { code: 'BAU-00143' }, { code: 'CAS-00088' }] },
    ],
    ['un problème majeur, immobilisé', { lines: [{ code: 'CAS-00088', problem: problem() }] }],
    [
      'un problème critique, immobilisé',
      { lines: [{ code: 'CAS-00088', problem: problem({ severity: 'critical' }) }] },
    ],
    [
      'un problème mineur, sans immobilisation',
      {
        lines: [{ code: 'CAS-00088', problem: problem({ severity: 'minor', immobilize: false }) }],
      },
    ],
    [
      'un problème mineur, immobilisé quand même (Q39)',
      { lines: [{ code: 'CAS-00088', problem: problem({ severity: 'minor' }) }] },
    ],
  ])('accepte : %s', (_, body) => {
    expect(ReturnCreateSchema.safeParse(body).error).toBeUndefined();
  });

  it.each([
    ['aucune ligne', { lines: [] }],
    ['le même code deux fois', { lines: [{ code: 'BAU-00143' }, { code: 'BAU-00143' }] }],
    ['un code qui n’est pas un identifiant du club', { lines: [{ code: 'baudrier' }] }],
    [
      'Q39 : un problème majeur sans immobilisation',
      { lines: [{ code: 'CAS-00088', problem: problem({ immobilize: false }) }] },
    ],
    [
      'Q39 : un problème critique sans immobilisation',
      {
        lines: [
          { code: 'CAS-00088', problem: problem({ severity: 'critical', immobilize: false }) },
        ],
      },
    ],
    [
      'un problème sans description',
      { lines: [{ code: 'CAS-00088', problem: problem({ description: '  ' }) }] },
    ],
    [
      'une gravité hors de la grille',
      { lines: [{ code: 'CAS-00088', problem: problem({ severity: 'haute' }) }] },
    ],
    [
      '[PROPOSITION du 07/12] un problème sans nature',
      { lines: [{ code: 'CAS-00088', problem: problem({ nature: undefined }) }] },
    ],
    [
      'une nature hors des trois',
      { lines: [{ code: 'CAS-00088', problem: problem({ nature: 'usure' }) }] },
    ],
    [
      'un problème sans gravité : pas de valeur par défaut sur un point de sécurité',
      { lines: [{ code: 'CAS-00088', problem: problem({ severity: undefined }) }] },
    ],
  ])('refuse : %s', (_, body) => {
    expect(ReturnCreateSchema.safeParse(body).success).toBe(false);
  });
});

describe('Retour (P6) : aperçu avant validation, POST /v1/returns/preview', () => {
  it.each([
    ['des codes scannés', { codes: ['DEG-00031', 'BAU-00143'] }, true],
    ['aucun code', { codes: [] }, false],
    ['le même code deux fois', { codes: ['BAU-00143', 'BAU-00143'] }, false],
    ['un code mal formé', { codes: ['BAU-143X'] }, false],
  ])('%s', (_, body, ok) => {
    expect(ReturnPreviewRequestSchema.safeParse(body).success).toBe(ok);
  });
});

describe('Retour (P6) : réponses', () => {
  it('RM-18 : la participation manquante porte l’emprunteur et l’exercice', () => {
    const warning = {
      code: 'participation_missing',
      borrowerId: '01938aaa-0000-7000-8000-0000000000bb',
      borrowerName: 'Inès Robin',
      fiscalYear: 2026,
    };
    expect(ReturnWarningSchema.parse(warning)).toEqual(warning);
  });

  it('un refus nomme chaque code et sa raison', () => {
    const refusal = {
      type: 'about:blank',
      title: 'Opération refusée',
      status: 422,
      code: 'return.not_on_loan',
      lines: [
        { code: 'BAU-00142', reason: 'not_on_loan' },
        { code: 'MOU-00032', reason: 'attached_to_set', setCode: 'DEG-00031' },
      ],
    };
    expect(ReturnRefusedProblemSchema.parse(refusal)).toEqual(refusal);
  });

  it('les routes du retour', () => {
    expect(ROUTES.returns).toBe('/v1/returns');
    expect(ROUTES.returnPreview).toBe('/v1/returns/preview');
  });
});
