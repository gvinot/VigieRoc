/**
 * Le suivi des étiquettes (demande de Guillaume du 06/12, [VALIDÉ le 06/12], H102, H103).
 */
import { describe, expect, it } from 'vitest';
import {
  LABEL_ACTIONS,
  LABEL_STATES,
  labelStateOf,
  labelTransition,
  type LabelAction,
  type LabelState,
  type LabelTransition,
} from './labels';

describe('labelTransition', () => {
  it.each<[LabelState, LabelAction, LabelTransition]>([
    // Imprimer donne « imprimée », y compris une étiquette réimprimée.
    ['unlabeled', 'print', { state: 'printed' }],
    ['printed', 'print', { state: 'printed' }],
    ['confirmed', 'print', { state: 'printed' }],
    // Le scan par la caméra confirme : une étiquette de ce code se lit.
    ['printed', 'camera_scan', { state: 'confirmed' }],
    ['confirmed', 'camera_scan', { state: 'confirmed' }],
    ['unlabeled', 'camera_scan', { state: 'confirmed' }],
    // « Saisir le code » ne compte pas.
    ['unlabeled', 'typed_code', { state: 'unlabeled' }],
    ['printed', 'typed_code', { state: 'printed' }],
    ['confirmed', 'typed_code', { state: 'confirmed' }],
    // « Étiquette manquante » remet à étiqueter ; sans étiquette, rien à déclarer.
    ['printed', 'declare_missing', { state: 'unlabeled' }],
    ['confirmed', 'declare_missing', { state: 'unlabeled' }],
    ['unlabeled', 'declare_missing', { refusal: 'label.already_unlabeled' }],
  ])('%s, %s → %j', (state, action, expected) => {
    expect(labelTransition(state, action)).toEqual(expected);
  });

  it('couvre tous les états et toutes les actions', () => {
    for (const state of LABEL_STATES) {
      for (const action of LABEL_ACTIONS) {
        const t = labelTransition(state, action);
        expect('state' in t || 'refusal' in t).toBe(true);
      }
    }
  });
});

describe('labelStateOf', () => {
  it.each<[string, Parameters<typeof labelStateOf>[0], LabelState]>([
    ['aucun identifiant QR actif', undefined, 'unlabeled'],
    ['actif, ni imprimé ni lu', {}, 'unlabeled'],
    ['imprimé', { printedAt: '2026-12-01T10:00:00Z' }, 'printed'],
    [
      'imprimé puis lu par la caméra',
      { printedAt: '2026-12-01T10:00:00Z', confirmedAt: '2026-12-02T09:00:00Z' },
      'confirmed',
    ],
    ['lu sans impression connue', { confirmedAt: '2026-12-02T09:00:00Z' }, 'confirmed'],
  ])('%s → %s', (_case, active, expected) => {
    expect(labelStateOf(active)).toBe(expected);
  });
});
