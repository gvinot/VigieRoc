import { describe, expect, it } from 'vitest';
import { allowedPhysicalConditions } from './inspection';
import {
  ANOMALY_SEVERITIES,
  anomalyConditionRefusal,
  anomalyImmobilizes,
  anomalyPhysicalConditions,
  isPhysicalConditionRequired,
  isImmobilizationImposed,
  planReturn,
  reportPermissions,
  reportRefusal,
  safetyStatusAfterAnomaly,
} from './returns';
import {
  AVAILABILITIES,
  PHYSICAL_CONDITIONS,
  SAFETY_STATUSES,
  type SafetyStatus,
} from './statuses';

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

describe('OPS-08 depuis la fiche : signaler ou non ([HYPOTHÈSE H55])', () => {
  it.each([
    // disponibilité, statut, refus
    ['available', 'authorized', undefined],
    ['reserved', 'to_inspect', undefined],
    // Emprunté : l'emprunteur voit le défaut le premier ; l'équipement reste emprunté.
    ['on_loan', 'authorized', undefined],
    // Une anomalie déjà ouverte n'empêche pas d'en signaler une autre.
    ['available', 'immobilized', undefined],
    ['missing', 'authorized', undefined],
    // Chez le réparateur : ce qui revient se constate au retour de maintenance (H46).
    ['in_maintenance', 'authorized', 'in_maintenance'],
    ['in_maintenance', 'immobilized', 'in_maintenance'],
    ['available', 'disposed', 'disposed'],
    ['in_maintenance', 'disposed', 'disposed'],
  ] as const)('%s, %s : %s', (availability, safetyStatus, refusal) => {
    expect(reportRefusal({ availability, safetyStatus })).toBe(refusal);
  });

  it.each([
    // Rebut proposé : le statut reste tel quel (H47), Autorisé après une anomalie mineure.
    ['authorized'],
    ['to_inspect'],
    ['immobilized'],
  ] as const)('rebut proposé, %s : accepté, refuser cacherait un défaut', (safetyStatus) => {
    expect(reportRefusal({ availability: 'available', safetyStatus })).toBeUndefined();
  });

  it('RM-29 : un composant rattaché suit la disponibilité de son ensemble', () => {
    // L'appelant passe la disponibilité de l'ensemble : en maintenance, le composant l'est aussi.
    for (const safetyStatus of ['authorized', 'to_inspect', 'immobilized'] as const) {
      expect(reportRefusal({ availability: 'in_maintenance', safetyStatus })).toBe(
        'in_maintenance',
      );
    }
  });

  it('seuls rebuté et maintenance refusent', () => {
    for (const availability of AVAILABILITIES) {
      for (const safetyStatus of SAFETY_STATUSES) {
        const refused = reportRefusal({ availability, safetyStatus });
        expect(refused !== undefined).toBe(
          safetyStatus === 'disposed' || availability === 'in_maintenance',
        );
      }
    }
  });
});

describe('Q39 et section 7 : les permissions d’un signalement ([VALIDÉ H56, 04/12])', () => {
  it.each([
    // gravité, immobiliser, permissions
    // Imposée par Q39 : c'est une règle, pas l'action « Immobiliser ».
    ['major', true, ['anomaly.report']],
    ['critical', true, ['anomaly.report']],
    // Mineure : immobiliser est un choix, l'action « Immobiliser » (safety.restrict).
    ['minor', true, ['anomaly.report', 'safety.restrict']],
    ['minor', false, ['anomaly.report']],
  ] as const)('%s, immobiliser %s : %j', (severity, immobilize, permissions) => {
    expect(reportPermissions(severity, immobilize)).toEqual(permissions);
  });

  it('safety.restrict n’est demandé que pour un choix d’immobiliser', () => {
    for (const severity of ANOMALY_SEVERITIES) {
      for (const requested of [false, true]) {
        const immobilize = anomalyImmobilizes(severity, requested);
        expect(reportPermissions(severity, immobilize).includes('safety.restrict')).toBe(
          immobilize && !isImmobilizationImposed(severity),
        );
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

describe('[PROPOSITION du 07/12] état physique constaté au signalement', () => {
  it.each([
    // gravité, obligatoire, états permis
    ['minor', false, ['new', 'good', 'worn', 'damaged', 'unusable']],
    ['major', true, ['worn', 'damaged', 'unusable']],
    ['critical', true, ['worn', 'damaged', 'unusable']],
  ] as const)('%s : obligatoire %s, états %j', (severity, required, conditions) => {
    expect(isPhysicalConditionRequired(severity)).toBe(required);
    expect(anomalyPhysicalConditions(severity)).toEqual(conditions);
  });

  it.each([
    // gravité, état noté, refus
    ['minor', undefined, undefined],
    ['minor', 'new', undefined],
    ['minor', 'good', undefined],
    ['minor', 'worn', undefined],
    ['minor', 'unusable', undefined],
    ['major', undefined, 'physical_condition_required'],
    ['major', 'new', 'physical_condition_not_allowed'],
    ['major', 'good', 'physical_condition_not_allowed'],
    ['major', 'worn', undefined],
    ['major', 'damaged', undefined],
    ['major', 'unusable', undefined],
    ['critical', undefined, 'physical_condition_required'],
    ['critical', 'new', 'physical_condition_not_allowed'],
    ['critical', 'good', 'physical_condition_not_allowed'],
    ['critical', 'damaged', undefined],
    ['critical', 'unusable', undefined],
  ] as const)('%s, état %s : refus %s', (severity, condition, refusal) => {
    expect(anomalyConditionRefusal(severity, condition)).toBe(refusal);
  });

  it('majeure ou critique : la règle du contrôle non conforme, hors mise en service', () => {
    for (const severity of ['major', 'critical'] as const) {
      expect(anomalyPhysicalConditions(severity)).toEqual(
        allowedPhysicalConditions('non_compliant', 'periodic'),
      );
    }
    expect(anomalyPhysicalConditions('minor')).toEqual([...PHYSICAL_CONDITIONS]);
  });
});
