/**
 * P8 · Décider après une anomalie : les corps de POST /v1/anomalies/{id}/decision et des
 * opérations de l'administrateur sur un rebut (RM-04, RM-05, RM-06, RM-15).
 */
import { describe, expect, it } from 'vitest';
import {
  AnomalyDecisionSchema,
  DisposalApprovalSchema,
  DisposalCancellationSchema,
  ROUTES,
  route,
} from './index';

const INSPECTION = '01938aaa-0000-7000-8000-000000000004';

describe('Décider (P8) : corps de POST /v1/anomalies/{id}/decision', () => {
  it.each([
    [
      'remettre en service : le contrôle conforme et un motif (RM-04, RM-05)',
      {
        decision: 'return_to_service',
        inspectionId: INSPECTION,
        reason: 'Étiquette refaite.',
        physicalCondition: 'good',
      },
    ],
    [
      'remplacer un composant, le retiré rebuté (RM-15)',
      {
        decision: 'replace_component',
        removedCode: 'MOU-00064',
        addedCode: 'MOU-00244',
        removedOutcome: 'disposal',
        physicalCondition: 'unusable',
      },
    ],
    [
      'remplacer un composant, le retiré réaffecté (RM-15)',
      {
        decision: 'replace_component',
        removedCode: 'MOU-00064',
        addedCode: 'MOU-00244',
        removedOutcome: 'reassigned',
        physicalCondition: 'worn',
      },
    ],
    [
      'envoyer en maintenance, avec un motif',
      { decision: 'send_to_maintenance', reason: 'Réparation.', physicalCondition: 'damaged' },
    ],
    [
      'proposer le rebut, avec un motif (RM-06)',
      { decision: 'propose_disposal', reason: 'Coque fêlée.', physicalCondition: 'unusable' },
    ],
  ])('accepte : %s', (_, input) => {
    expect(AnomalyDecisionSchema.safeParse(input).error).toBeUndefined();
  });

  it.each([
    ['une décision inconnue', { decision: 'repair' }],
    ['remise en service sans contrôle (RM-05)', { decision: 'return_to_service', reason: 'OK' }],
    [
      'remise en service sans motif (RM-04)',
      { decision: 'return_to_service', inspectionId: INSPECTION },
    ],
    [
      'remise en service, motif vide',
      { decision: 'return_to_service', inspectionId: INSPECTION, reason: '  ' },
    ],
    ['rebut sans motif', { decision: 'propose_disposal', physicalCondition: 'unusable' }],
    // [PROPOSITION du 07/12] L'état physique est un champ obligatoire de la décision.
    ['rebut sans état physique', { decision: 'propose_disposal', reason: 'Coque fêlée.' }],
    [
      'maintenance avec un état inconnu',
      { decision: 'send_to_maintenance', reason: 'Réparation.', physicalCondition: 'cassé' },
    ],
    ['maintenance sans motif', { decision: 'send_to_maintenance', reason: '' }],
    [
      'remplacement sans le sort du composant retiré (RM-15)',
      { decision: 'replace_component', removedCode: 'MOU-00064', addedCode: 'MOU-00244' },
    ],
    [
      'remplacement : le retiré « jeté », hors des deux choix',
      {
        decision: 'replace_component',
        removedCode: 'MOU-00064',
        addedCode: 'MOU-00244',
        removedOutcome: 'thrown',
      },
    ],
  ])('refuse : %s', (_, input) => {
    expect(AnomalyDecisionSchema.safeParse(input).success).toBe(false);
  });
});

describe('Rebut (RM-06) : validation, refus, annulation', () => {
  it.each([
    [{ decision: 'approve' }, true],
    [{ decision: 'refuse', reason: 'Réparable : coque à changer.' }, true],
    // [HYPOTHÈSE H47] Un refus est motivé.
    [{ decision: 'refuse' }, false],
    [{ decision: 'cancel' }, false],
  ])('approval %o : %s', (input, accepted) => {
    expect(DisposalApprovalSchema.safeParse(input).success).toBe(accepted);
  });

  it.each([
    [{ reason: 'Rebuté par erreur : mauvais casque.' }, true],
    [{ reason: ' ' }, false],
    [{}, false],
  ])('cancellation %o : %s', (input, accepted) => {
    expect(DisposalCancellationSchema.safeParse(input).success).toBe(accepted);
  });

  it('routes de la phase D', () => {
    expect(route(ROUTES.anomalyDecision, { id: 'a1' })).toBe('/v1/anomalies/a1/decision');
    expect(route(ROUTES.disposalApproval, { id: 'd1' })).toBe('/v1/disposals/d1/approval');
    expect(route(ROUTES.disposalCancellation, { id: 'd1' })).toBe('/v1/disposals/d1/cancellation');
  });
});
