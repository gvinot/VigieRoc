import { describe, expect, it } from 'vitest';
import {
  EmailPreviewSchema,
  HandoverPreviewRequestSchema,
  LoanCreateSchema,
  OutingCreateSchema,
  ReservationCreateSchema,
  ROUTES,
  route,
} from './index';

const ID_A = '01938aaa-0000-7000-8000-00000000000a';
const ID_B = '01938aaa-0000-7000-8000-00000000000b';
const OUTING = '01938aaa-0000-7000-8000-0000000000cc';

describe('Sortie (P3, étape 1) : corps de POST /v1/outings', () => {
  const outing = (over: Record<string, unknown> = {}) => ({
    title: 'Sortie falaise',
    startOn: '2026-12-06',
    endOn: '2026-12-07',
    place: 'Falaise',
    leaderBorrowerId: ID_A,
    ...over,
  });
  it.each([
    ['sans validation', outing(), true],
    [
      'validée par le président (RM-19)',
      outing({ approval: { approvedByName: 'M. Garnier', approvedOn: '2026-11-25' } }),
      true,
    ],
    ['validation sans auteur', outing({ approval: { approvedOn: '2026-11-25' } }), false],
    ['sans titre', outing({ title: '  ' }), false],
    ['date invalide', outing({ endOn: '2026-12-32' }), false],
  ])('%s', (_label, body, valid) => {
    expect(OutingCreateSchema.safeParse(body).success).toBe(valid);
  });
});

describe('Réservation (RM-27) : corps de POST /v1/reservations', () => {
  const l = (typeId: string, siteId: string, quantity = 2) => ({ typeId, siteId, quantity });
  it.each([
    ['un type, un site', [l(ID_A, ID_B)], true],
    ['le même type sur deux sites', [l(ID_A, ID_B), l(ID_A, OUTING)], true],
    ['le même type deux fois sur un site', [l(ID_A, ID_B), l(ID_A, ID_B, 3)], false],
    ['une quantité nulle', [l(ID_A, ID_B, 0)], false],
    ['aucune ligne', [], false],
  ])('%s', (_label, lines, valid) => {
    expect(ReservationCreateSchema.safeParse({ outingId: OUTING, lines }).success).toBe(valid);
  });
});

describe('Remise (P4) : aperçu et emprunt de sortie officielle', () => {
  it.each([
    [['COR-00021', 'DEG-00002'], true],
    [['COR-00021', 'COR-00021'], false],
    [['corde'], false],
    [[], false],
  ])('codes %o : %s', (codes, valid) => {
    expect(HandoverPreviewRequestSchema.safeParse({ codes }).success).toBe(valid);
  });

  const official = (over: Record<string, unknown> = {}) => ({
    kind: 'official_outing',
    outingId: OUTING,
    lines: [{ equipmentId: ID_A, accessMode: 'scan' }],
    ...over,
  });
  it.each([
    ['la fin de sortie par défaut, le responsable qui retire', official(), true],
    ['RM-19 : une autre personne retire', official({ pickedUpByName: 'Sarah Leclerc' }), true],
    ['date de retour modifiée', official({ dueOn: '2026-12-09' }), true],
    ['sans sortie', official({ outingId: undefined }), false],
    ['nom vide', official({ pickedUpByName: ' ' }), false],
    [
      'un équipement deux fois',
      official({
        lines: [
          { equipmentId: ID_A, accessMode: 'scan' },
          { equipmentId: ID_A, accessMode: 'scan' },
        ],
      }),
      false,
    ],
  ])('%s', (_label, body, valid) => {
    expect(LoanCreateSchema.safeParse(body).success).toBe(valid);
  });

  it('routes de P3 et P4', () => {
    expect(route(ROUTES.outingHandoverPreview, { id: OUTING })).toBe(
      `/v1/outings/${OUTING}/handover/preview`,
    );
    expect(ROUTES.availability).toBe('/v1/availability');
  });
});

describe('Récapitulatif de réservation (phase B, section 8)', () => {
  it.each([
    [{ code: 'COR-00021', designation: 'Corde à simple' }, true],
    [{ quantity: 6, designation: 'Corde à simple, Aplemont' }, true],
    [{ quantity: 0, designation: 'Corde à simple, Aplemont' }, false],
    [{ designation: 'Corde à simple' }, false],
  ])('%o : %s', (item, valid) => {
    const email = { to: 'paul@exemple.invalid', subject: 'S', text: 'T', items: [item] };
    expect(EmailPreviewSchema.safeParse(email).success).toBe(valid);
  });
});
