/**
 * Les textes de P11 (section 11), par tables de cas : l'état d'une réservation et ce qui le
 * précise, tels que l'API les rend.
 */
import { isoDate } from '@app/domain';
import { describe, expect, it } from 'vitest';
import { linesText, STATUS_LABELS, statusDetail } from './texte';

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
