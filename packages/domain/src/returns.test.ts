import { describe, expect, it } from 'vitest';
import {
  ANOMALY_SEVERITIES,
  anomalyImmobilizes,
  isImmobilizationImposed,
  planReturn,
  safetyStatusAfterAnomaly,
} from './returns';
import { SAFETY_STATUSES, type SafetyStatus } from './statuses';

describe('Q39 (validée le 03/12) : gravité d’une anomalie et immobilisation', () => {
  it.each([
    // gravité, immobilisation demandée, imposée, immobilise
    ['minor', false, false, false],
    // Mineure : l'équipement reste utilisable ; la personne peut quand même l'immobiliser.
    ['minor', true, false, true],
    // Majeure : doute sur la sécurité, mise en retrait, immobilisation immédiate.
    ['major', true, true, true],
    ['major', false, true, true],
    // Critique : immobilisation immédiate ; le rebut sera proposé au traitement (P8).
    ['critical', true, true, true],
    ['critical', false, true, true],
  ] as const)(
    '%s, demandée %s : imposée %s, immobilise %s',
    (severity, requested, imposed, result) => {
      expect(isImmobilizationImposed(severity)).toBe(imposed);
      expect(anomalyImmobilizes(severity, requested)).toBe(result);
    },
  );

  it('trois gravités, dans l’ordre de la grille', () => {
    expect(ANOMALY_SEVERITIES).toEqual(['minor', 'major', 'critical']);
  });
});

describe('Section 4 : statut de sécurité après une anomalie', () => {
  it.each([
    // statut enregistré, immobilisation, statut après
    ['authorized', true, 'immobilized'],
    ['to_inspect', true, 'immobilized'],
    ['authorized', false, 'authorized'],
    ['to_inspect', false, 'to_inspect'],
    // [VALIDÉ le 03/12, H15] La transition part d'Autorisé ou d'À contrôler : rien ne change sinon.
    ['immobilized', true, 'immobilized'],
    ['immobilized', false, 'immobilized'],
    ['disposed', true, 'disposed'],
    ['disposed', false, 'disposed'],
  ] as const)('%s, immobilisation %s : %s', (recorded, immobilizing, expected) => {
    expect(safetyStatusAfterAnomaly(recorded, immobilizing)).toBe(expected);
  });

  /** Du moins au plus restrictif. */
  const RANK: Readonly<Record<SafetyStatus, number>> = {
    authorized: 0,
    to_inspect: 1,
    immobilized: 2,
    disposed: 3,
  };

  it('RM-04 : un signalement ne lève jamais une restriction, quelle que soit la gravité', () => {
    for (const recorded of SAFETY_STATUSES) {
      for (const severity of ANOMALY_SEVERITIES) {
        for (const requested of [false, true]) {
          const after = safetyStatusAfterAnomaly(recorded, anomalyImmobilizes(severity, requested));
          expect(RANK[after]).toBeGreaterThanOrEqual(RANK[recorded]);
        }
      }
    }
  });
});

describe('P6 : les scans rattachés à leurs emprunts, les manquants restent empruntés', () => {
  /** Lignes ouvertes : Léa (L1), la sortie couenne (O1), Hugo (L2). */
  const OPEN = [
    { loanId: 'L1', code: 'BAU-00143' },
    { loanId: 'L1', code: 'CAS-00088' },
    { loanId: 'O1', code: 'DEG-00031' },
    { loanId: 'O1', code: 'DEG-00042' },
    { loanId: 'O1', code: 'COR-00043' },
    { loanId: 'L2', code: 'RAQ-00213' },
  ] as const;

  interface Case {
    readonly name: string;
    readonly scanned: readonly string[];
    readonly loans: readonly { loanId: string; returned: string[]; missing: string[] }[];
    readonly notOnLoan?: readonly string[];
  }

  const CASES: readonly Case[] = [
    {
      name: 'un emprunt rendu en entier : rien ne manque',
      scanned: ['CAS-00088', 'BAU-00143'],
      loans: [{ loanId: 'L1', returned: ['CAS-00088', 'BAU-00143'], missing: [] }],
    },
    {
      name: 'deux emprunts mélangés, dans n’importe quel ordre ; un manquant',
      scanned: ['DEG-00031', 'BAU-00143', 'COR-00043', 'CAS-00088'],
      loans: [
        { loanId: 'O1', returned: ['DEG-00031', 'COR-00043'], missing: ['DEG-00042'] },
        { loanId: 'L1', returned: ['BAU-00143', 'CAS-00088'], missing: [] },
      ],
    },
    {
      name: 'un emprunt non touché n’apparaît pas, même s’il est en cours',
      scanned: ['RAQ-00213'],
      loans: [{ loanId: 'L2', returned: ['RAQ-00213'], missing: [] }],
    },
    {
      name: 'un code qui n’est sur aucun emprunt ouvert est mis à part',
      scanned: ['BAU-00142', 'BAU-00143'],
      loans: [{ loanId: 'L1', returned: ['BAU-00143'], missing: ['CAS-00088'] }],
      notOnLoan: ['BAU-00142'],
    },
    {
      name: 'un même code scanné deux fois compte une fois',
      scanned: ['BAU-00143', 'BAU-00143'],
      loans: [{ loanId: 'L1', returned: ['BAU-00143'], missing: ['CAS-00088'] }],
    },
    {
      name: 'rien de scanné : aucun emprunt touché',
      scanned: [],
      loans: [],
    },
  ];

  it.each(CASES)('$name', (c) => {
    const plan = planReturn(c.scanned, OPEN);
    expect(plan.loans).toEqual(c.loans);
    expect(plan.notOnLoan).toEqual(c.notOnLoan ?? []);
  });
});
