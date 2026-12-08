import { describe, expect, it } from 'vitest';
import {
  BorrowerSearchQuerySchema,
  EmailPreviewSchema,
  IdempotencyKeySchema,
  LoanWarningSchema,
  ScanQuerySchema,
  ParticipationCreateSchema,
  PersonalLoanCreateSchema,
  ROUTES,
  route,
} from './index';

const ID_A = '01938aaa-0000-7000-8000-00000000000a';
const ID_B = '01938aaa-0000-7000-8000-00000000000b';
const BORROWER = '01938aaa-0000-7000-8000-0000000000bb';

const line = (equipmentId: string, accessMode = 'scan') => ({ equipmentId, accessMode });
const loan = (over: Record<string, unknown> = {}) => ({
  kind: 'personal',
  borrower: { mode: 'existing', id: BORROWER },
  lines: [line(ID_A)],
  dueOn: '2026-12-14',
  ...over,
});
const SITE = '01938aaa-0000-7000-8000-0000000000cc';
const LOCATION = '01938aaa-0000-7000-8000-0000000000dd';

describe('Emprunt perso (P5) : corps de POST /v1/loans', () => {
  it.each([
    ['adhérent existant, une ligne scannée', loan()],
    // RM-20, modifiée le 05/12 : le lieu de retour est facultatif, un site puis un emplacement.
    ['lieu de retour : un site', loan({ returnPlace: { siteId: SITE } })],
    [
      'lieu de retour : un site et un emplacement',
      loan({ returnPlace: { siteId: SITE, locationId: LOCATION } }),
    ],
    [
      'lignes ouvertes par glissement ou recherche (R22)',
      loan({ lines: [line(ID_A, 'swipe'), line(ID_B, 'search')] }),
    ],
    [
      'adhérent créé sur place : nom, prénom, email facultatif',
      loan({ borrower: { mode: 'new', firstName: 'Nina', lastName: 'Garnier' } }),
    ],
    [
      'adhérent créé sur place avec email',
      loan({
        borrower: {
          mode: 'new',
          firstName: 'Nina',
          lastName: 'Garnier',
          email: 'nina@exemple.invalid',
        },
      }),
    ],
    ['participation enregistrée sur place', loan({ participation: { paidOn: '2026-12-02' } })],
    [
      'participation avec son montant',
      loan({ participation: { paidOn: '2026-12-02', amountCents: 3000 } }),
    ],
  ])('accepte : %s', (_, body) => {
    expect(PersonalLoanCreateSchema.safeParse(body).error).toBeUndefined();
  });

  it.each([
    ['aucune ligne', loan({ lines: [] })],
    ['le même équipement deux fois', loan({ lines: [line(ID_A), line(ID_A, 'swipe')] })],
    ['mode d’accès absent', loan({ lines: [{ equipmentId: ID_A }] })],
    ['mode d’accès inconnu', loan({ lines: [line(ID_A, 'telepathie')] })],
    ['emprunt de sortie officielle (pas encore au contrat)', loan({ kind: 'official_outing' })],
    ['emprunteur absent', loan({ borrower: undefined })],
    ['emprunteur existant sans identifiant', loan({ borrower: { mode: 'existing' } })],
    [
      'nouvel emprunteur sans nom',
      loan({ borrower: { mode: 'new', firstName: 'Nina', lastName: ' ' } }),
    ],
    [
      'nouvel emprunteur à l’email invalide',
      loan({ borrower: { mode: 'new', firstName: 'Nina', lastName: 'Garnier', email: 'nina' } }),
    ],
    ['date de retour invalide', loan({ dueOn: '2026-02-30' })],
    // RM-20, modifiée le 05/12 : un emprunt perso a une date de retour.
    ['date de retour absente', loan({ dueOn: undefined })],
    ['lieu de retour sans site', loan({ returnPlace: { locationId: LOCATION } })],
    ['participation sans date de paiement', loan({ participation: {} })],
    ['montant nul', loan({ participation: { paidOn: '2026-12-02', amountCents: 0 } })],
    ['montant en euros', loan({ participation: { paidOn: '2026-12-02', amountCents: 30.5 } })],
  ])('refuse : %s', (_, body) => {
    expect(PersonalLoanCreateSchema.safeParse(body).success).toBe(false);
  });
});

describe('Participation (RM-18) : corps de POST /v1/borrowers/{id}/participations', () => {
  it.each([
    [{ paidOn: '2026-12-02' }, true],
    [{ paidOn: '2026-12-02', amountCents: 3000 }, true],
    [{}, false],
    [{ paidOn: '02/12/2026' }, false],
    [{ paidOn: '2026-12-02', amountCents: -3000 }, false],
  ])('%o : %s', (body, valid) => {
    expect(ParticipationCreateSchema.safeParse(body).success).toBe(valid);
  });
});

describe('Réponse d’un emprunt : avertissement et aperçu d’email', () => {
  it.each([
    [{ code: 'participation_missing', fiscalYear: 2026 }, true],
    [{ code: 'participation_missing' }, false],
    [{ code: 'autre_chose', fiscalYear: 2026 }, false],
  ])('avertissement %o : %s', (warning, valid) => {
    expect(LoanWarningSchema.safeParse(warning).success).toBe(valid);
  });

  const preview = {
    to: 'lea.bernard@exemple.invalid',
    subject: 'Matériel emprunté le 02/12/2026',
    text: 'Bonjour Léa…',
    items: [{ code: 'BAU-00001', designation: 'Baudrier' }],
  };
  it.each([
    ['aperçu complet', preview, true],
    ['sans adresse valide', { ...preview, to: 'lea' }, false],
    // Section 11 : l'invitation et les emails d'une réservation perso n'ont pas de matériel.
    ['sans matériel', { ...preview, items: [] }, true],
    ['code mal formé', { ...preview, items: [{ code: 'BAU1', designation: 'Baudrier' }] }, false],
  ])('%s', (_, email, valid) => {
    expect(EmailPreviewSchema.safeParse(email).success).toBe(valid);
  });
});

describe('Lecture après un scan : nature du prêt envisagé', () => {
  it.each([
    [{}, undefined],
    [{ loanKind: 'personal' }, 'personal'],
    [{ loanKind: 'official_outing' }, 'official_outing'],
  ])('%o', (query, loanKind) => {
    expect(ScanQuerySchema.parse(query).loanKind).toBe(loanKind);
  });
  it('refuse une nature inconnue', () => {
    expect(ScanQuerySchema.safeParse({ loanKind: 'perso' }).success).toBe(false);
  });
});

describe('Recherche d’emprunteurs : GET /v1/borrowers', () => {
  it.each([
    [{}, { limit: 20 }],
    [{ q: '  ber ' }, { q: 'ber', limit: 20 }],
    [
      { q: 'ber', limit: '5' },
      { q: 'ber', limit: 5 },
    ],
  ])('%o', (query, parsed) => {
    expect(BorrowerSearchQuerySchema.parse(query)).toEqual(parsed);
  });
  it('refuse une limite trop grande', () => {
    expect(BorrowerSearchQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('Clé d’idempotence et routes d’écriture', () => {
  it.each([
    [ID_A, true],
    ['', false],
    ['42', false],
  ])('clé %o : %s', (key, valid) => {
    expect(IdempotencyKeySchema.safeParse(key).success).toBe(valid);
  });

  it('routes', () => {
    expect(ROUTES.loans).toBe('/v1/loans');
    expect(ROUTES.borrowers).toBe('/v1/borrowers');
    expect(route(ROUTES.borrowerParticipations, { id: BORROWER })).toBe(
      `/v1/borrowers/${BORROWER}/participations`,
    );
  });
});
