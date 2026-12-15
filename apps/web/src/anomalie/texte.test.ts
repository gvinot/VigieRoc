/**
 * Textes de P8, par tables de cas : la ligne d'une anomalie dans la file, les suites proposées selon
 * les permissions (phase B, section 2) et la gravité (Q39), et les lignes d'un rebut. Les données
 * viennent de l'API simulée : l'écran n'en calcule aucune.
 */
import type { AnomalySummary } from '@app/contracts';
import { isoDate, type Permission } from '@app/domain';
import { describe, expect, it } from 'vitest';
import { MockStore } from '../mock/store';
import {
  decidedLine,
  decisionChoices,
  disposalAnomalyLine,
  proposedLine,
  queueLine,
} from './texte';

const store = new MockStore(isoDate('2026-12-02'), () => new Date('2026-12-02T17:10:00.000Z'));

/** L'anomalie ouverte d'un équipement, telle que GET /anomalies/{id} la renvoie. */
function detailOf(code: string) {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  const anomaly = store.dataset.anomalies.find(
    (a) => a.equipmentId === eq?.id && a.status === 'open',
  );
  if (!anomaly) throw new Error(code);
  return store.anomalyDetail(anomaly.id);
}

const person = { id: 'u1', displayName: 'L. Petit' };
const summary = (over: Partial<AnomalySummary>): AnomalySummary => ({
  id: 'a1',
  equipmentId: 'e1',
  code: 'DEG-00057',
  typeName: 'Dégaine',
  modelName: 'Dégaine',
  description: 'Le doigt ne se referme pas',
  severity: 'critical',
  reportedOn: isoDate('2026-11-27'),
  reportedBy: person,
  immobilized: true,
  awaitingDisposal: false,
  ...over,
});

describe('queueLine : la troisième ligne de la file (maquette AnomalieFile)', () => {
  it.each<[Partial<AnomalySummary>, string]>([
    [{}, 'Signalée par L. Petit le 27/11 · immobilisé'],
    [{ immobilized: false }, 'Signalée par L. Petit le 27/11 · reste utilisable'],
    // Un composant nomme son ensemble.
    [
      { code: 'MOU-00064', setCode: 'DEG-00063' },
      'Signalée par L. Petit le 27/11 · immobilisé · dans DEG-00063',
    ],
  ])('%o → %s', (over, text) => {
    expect(queueLine(summary(over))).toBe(text);
  });
});

const QUALIFIED: Permission[] = ['inspection.record', 'disposal.propose'];
const NOT_QUALIFIED: Permission[] = ['disposal.propose'];

describe('decisionChoices : les suites que l’utilisateur peut choisir', () => {
  it.each<[string, string, Permission[], string[], string[]]>([
    [
      // Audit du club du 12/12 : remettre en service, seulement un équipement immobilisé (RM-05).
      'baudrier, anomalie mineure : pas immobilisé, pas un ensemble',
      'BAU-00019',
      QUALIFIED,
      // [PROPOSITION du 15/12] Q80 : clore, l'équipement reste en service.
      ['Clore, reste en service', 'Envoyer en maintenance', 'Proposer le rebut'],
      [
        "Remettre en service : sans objet, BAU-00019 n'est pas immobilisé.",
        "Remplacer un composant : sans objet, BAU-00019 n'est pas un ensemble.",
      ],
    ],
    [
      'V8 : un mousqueton rattaché se rebute en le remplaçant (H47)',
      'MOU-00064',
      QUALIFIED,
      ['Remettre en service', 'Remplacer un composant', 'Envoyer en maintenance'],
      [
        'Clore, reste en service : sans objet, MOU-00064 est immobilisé.',
        'Proposer le rebut : MOU-00064 est un composant de DEG-00063 ; remplacez-le, en le rebutant.',
      ],
    ],
    [
      'S5 : une dégaine, les quatre suites',
      'DEG-00059',
      QUALIFIED,
      [
        'Remettre en service',
        'Remplacer un composant',
        'Envoyer en maintenance',
        'Proposer le rebut',
      ],
      ['Clore, reste en service : sans objet, DEG-00059 est immobilisé.'],
    ],
    // H45 : sans habilitation EPI, seul le rebut se propose.
    ['éditeur non habilité', 'BAU-00019', NOT_QUALIFIED, ['Proposer le rebut'], []],
    ['lecteur', 'BAU-00019', [], [], []],
  ])('%s', (_label, code, permissions, labels, notes) => {
    const result = decisionChoices(detailOf(code), permissions);
    expect(result.choices.map((c) => c.label)).toEqual(labels);
    expect(result.notes).toEqual(notes);
  });

  it('Q39 : après une anomalie critique, le rebut vient en premier', () => {
    const detail = { ...detailOf('DEG-00059'), severity: 'critical' as const };
    expect(decisionChoices(detail, QUALIFIED).choices.map((c) => c.decision)).toEqual([
      'propose_disposal',
      'return_to_service',
      'replace_component',
      'send_to_maintenance',
    ]);
  });

  it.each([
    ['BAU-00019', "BAU-00019 n'est pas prêtable jusqu'à son retour."],
    ['DEG-00059', "DEG-00059 reste immobilisé jusqu'à son retour."],
    // RM-29 : un composant part avec son ensemble.
    ['MOU-00064', "DEG-00063 part avec ses composants, sans être prêtable jusqu'à son retour."],
  ])('maintenance, %s : %s', (code, help) => {
    const choice = decisionChoices(detailOf(code), QUALIFIED).choices.find(
      (c) => c.decision === 'send_to_maintenance',
    );
    expect(choice?.help).toBe(help);
  });
});

describe('Une anomalie décidée, un rebut proposé', () => {
  const s12 = () => {
    const eq = store.dataset.equipment.find((e) => e.internalCode === 'CAS-00024');
    const anomaly = store.dataset.anomalies.find((a) => a.equipmentId === eq?.id);
    const disposal = store.dataset.disposals.find((d) => d.equipmentId === eq?.id);
    if (!anomaly || !disposal) throw new Error('S12');
    return {
      anomaly: store.anomalyDetail(anomaly.id),
      disposal: store.disposalDetail(disposal.id),
    };
  };

  it('S12 : déjà décidée, par C. Martin', () => {
    const { anomaly } = s12();
    expect(decidedLine(anomaly)).toMatch(/^Déjà décidée : rebut proposé, par C\. Martin le /);
    expect(decidedLine(detailOf('BAU-00019'))).toBeUndefined();
  });

  it('S12 : les lignes du rebut (maquette RebutValidation)', () => {
    const { disposal } = s12();
    expect(proposedLine(disposal)).toMatch(/^Proposé par C\. Martin le \d\d\/\d\d$/);
    expect(disposalAnomalyLine(disposal)).toMatch(/^Critique, signalée le \d\d\/\d\d\/2026$/);
    expect(disposalAnomalyLine({ ...disposal, anomaly: undefined })).toBeUndefined();
  });
});
