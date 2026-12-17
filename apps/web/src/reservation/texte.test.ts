/**
 * Les textes de P11 (section 11), par tables de cas : l'état d'une réservation et ce qui le
 * précise, tels que l'API les rend.
 */
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  declinedText,
  linesText,
  movesText,
  shortageText,
  sitesText,
  STATUS_LABELS,
  statusDetail,
} from './texte';

const site = { id: '01938ddd-0000-7000-8000-000000000001', name: 'Louis Blanc' };

describe('statusDetail : ce qui précise l’état', () => {
  it.each([
    [
      'demandée',
      { status: 'requested', expiresOn: isoDate('2026-12-09') },
      'Réponse au plus tard le 09/12/2026 : sans réponse, la demande expire.',
    ],
    ['acceptée', { status: 'approved', pickupSite: site }, "Lieu d'emprunt : Louis Blanc."],
    [
      'refusée',
      { status: 'refused', refusalReason: 'Casques prévus pour le stage' },
      'Motif : Casques prévus pour le stage',
    ],
    ['expirée', { status: 'expired' }, 'Le responsable du matériel n’a pas répondu à temps.'],
    ['retirée', { status: 'fulfilled', pickupSite: site }, 'Matériel retiré à Louis Blanc.'],
    ['demandée, sans date', { status: 'requested' }, undefined],
    // Q73 (12/12) : annulée, par qui, et le motif s'il y en a un.
    [
      'annulée par le responsable',
      {
        status: 'cancelled',
        cancelledBy: { id: site.id, displayName: 'A. Roux' },
        cancellationReason: 'Casques partis en stage',
      },
      'Annulée par A. Roux : Casques partis en stage',
    ],
    [
      'annulée par l’adhérent, sans motif',
      { status: 'cancelled', cancelledBy: { id: site.id, displayName: 'N. Girard' } },
      'Annulée par N. Girard.',
    ],
  ] as const)('%s', (_label, reservation, expected) => {
    expect(statusDetail(reservation)).toBe(expected);
  });

  it('chaque état a son libellé ; la demande attend', () => {
    expect(STATUS_LABELS.requested).toBe('En attente d’acceptation');
  });
});

describe('linesText', () => {
  it.each([
    [[{ typeName: 'Casque', quantity: 2 }], '2 casques'],
    [
      [
        { typeName: 'Corde à simple', quantity: 1 },
        { typeName: 'DVA', quantity: 3 },
      ],
      '1 corde à simple, 3 DVA',
    ],
  ])('%j → %s', (lines, expected) => {
    expect(linesText(lines.map((l) => ({ ...l, typeId: site.id })))).toBe(expected);
  });
});

describe('Décisions du 12/12 : sites, déplacements, stock insuffisant', () => {
  const aplemont = { id: '01938ddd-0000-7000-8000-000000000002', name: 'Aplemont' };
  it('les sites cochés', () => {
    expect(sitesText([aplemont, site])).toBe('Aplemont, Louis Blanc');
  });

  it.each([
    [undefined, undefined],
    [[], undefined],
    [
      [{ typeId: site.id, typeName: 'Corde à simple', quantity: 2, from: aplemont, to: site }],
      "À déplacer avant la remise : 2 cordes à simple d'Aplemont vers Louis Blanc.",
    ],
    [
      [{ typeId: site.id, typeName: 'Casque', quantity: 1, from: site, to: aplemont }],
      'À déplacer avant la remise : 1 casque de Louis Blanc vers Aplemont.',
    ],
  ] as const)('%j → %s', (moves, expected) => {
    expect(movesText(moves)).toBe(expected);
  });

  it.each([
    [undefined, undefined],
    [
      [{ typeId: site.id, typeName: 'Casque', missing: 2 }],
      'Stock insuffisant : il manque 2 casques.',
    ],
  ] as const)('%j → %s', (shortage, expected) => {
    expect(shortageText(shortage)).toBe(expected);
  });
});

describe('declinedText : ce qui n’est pas accepté (Q81, décision du 16/12)', () => {
  const casque = { typeId: '01938ddd-0000-7000-8000-0000000000c1', typeName: 'Casque' };
  const corde = { typeId: '01938ddd-0000-7000-8000-0000000000c2', typeName: 'Corde à simple' };
  it.each([
    ['tout accepté', undefined, undefined],
    ['un casque', [{ ...casque, quantity: 1 }], 'Non accepté : 1 casque.'],
    [
      'deux types',
      [
        { ...casque, quantity: 2 },
        { ...corde, quantity: 1 },
      ],
      'Non accepté : 2 casques, 1 corde à simple.',
    ],
  ] as const)('%s', (_label, declined, expected) => {
    expect(declinedText(declined)?.replace(/[\u00a0\u202f]/g, ' ')).toBe(expected);
  });
});
