import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS, type Permission } from './access';
import { isoDate as d } from './dates';
import {
  decidesAnomalies,
  loansState,
  OUTING_STATES,
  outingDueOn,
  outingNeedsAction,
  outingState,
  taskCounts,
  type OutingLoan,
  type OutingState,
  type OutingStateInput,
} from './outingState';

const TODAY = d('2026-12-15');
const loan = (dueOn: string | undefined, outstanding: number): OutingLoan => ({
  ...(dueOn ? { dueOn: d(dueOn) } : {}),
  outstanding,
});

describe('Décision du 12/12 : l’état d’une sortie lu dans ses emprunts', () => {
  it.each([
    // emprunts, état
    ['aucun emprunt', [], 'to_hand_over'],
    ['remis, retour demain', [loan('2026-12-16', 3)], 'in_progress'],
    // « Date de retour atteinte ou dépassée » : le jour même compte.
    ['remis, retour aujourd’hui', [loan('2026-12-15', 3)], 'to_collect'],
    ['remis, retour hier', [loan('2026-12-14', 1)], 'to_collect'],
    ['tout rendu, en avance', [loan('2026-12-20', 0)], 'finished'],
    ['tout rendu, en retard', [loan('2026-12-10', 0)], 'finished'],
    // Deux remises : une seule en retard suffit.
    ['deux remises, une en retard', [loan('2026-12-20', 2), loan('2026-12-14', 1)], 'to_collect'],
    // La remise en retard est rendue : l'autre est à venir.
    [
      'deux remises, la retardée rendue',
      [loan('2026-12-20', 2), loan('2026-12-14', 0)],
      'in_progress',
    ],
    ['deux remises, tout rendu', [loan('2026-12-20', 0), loan('2026-12-14', 0)], 'finished'],
    // H186 : un emprunt sans date de retour reste en cours.
    ['sans date de retour', [loan(undefined, 1)], 'in_progress'],
    ['sans date, rendu', [loan(undefined, 0)], 'finished'],
  ] as const)('%s → %s', (_label, loans, expected) => {
    expect(loansState(loans, TODAY)).toBe(expected);
  });
});

describe('Décision du 12/12 : l’état d’une sortie officielle ou perso', () => {
  const official = (approved: boolean, loans: OutingLoan[] = []): OutingStateInput => ({
    kind: 'official',
    approved,
    loans,
  });
  const personal = (
    status: 'requested' | 'approved' | 'refused' | 'expired' | 'fulfilled' | 'cancelled',
    loans: OutingLoan[] = [],
  ): OutingStateInput => ({ kind: 'personal', status, loans });

  it.each([
    // Les états existants restent.
    ['officielle pas validée', official(false), 'awaiting_approval'],
    ['perso demandée', personal('requested'), 'requested'],
    ['perso refusée', personal('refused'), 'refused'],
    ['perso expirée', personal('expired'), 'expired'],
    ['perso annulée', personal('cancelled'), 'cancelled'],
    // « À remettre » : validée ou acceptée, rien encore remis.
    ['officielle validée, rien remis', official(true), 'to_hand_over'],
    ['perso acceptée, rien prêté', personal('approved'), 'to_hand_over'],
    // « En cours », « À récupérer », « Terminée ».
    ['officielle remise, retour à venir', official(true, [loan('2026-12-17', 14)]), 'in_progress'],
    ['officielle, retour atteint', official(true, [loan('2026-12-15', 14)]), 'to_collect'],
    ['officielle, tout rendu', official(true, [loan('2026-12-15', 0)]), 'finished'],
    [
      'perso retirée, retour à venir',
      personal('fulfilled', [loan('2026-12-27', 2)]),
      'in_progress',
    ],
    ['perso retirée, en retard', personal('fulfilled', [loan('2026-12-09', 1)]), 'to_collect'],
    ['perso retirée, rendue', personal('fulfilled', [loan('2026-12-27', 0)]), 'finished'],
    // Le prêt sans réservation crée une sortie perso retirée : la même règle.
    [
      'prêt sans réservation, en retard',
      personal('fulfilled', [loan('2026-12-09', 1)]),
      'to_collect',
    ],
  ] as const)('%s → %s', (_label, outing, expected) => {
    expect(outingState(outing, TODAY)).toBe(expected);
  });

  it('chaque état a un code', () => {
    expect(new Set<OutingState>(OUTING_STATES).size).toBe(9);
  });
});

describe('H187 : la date de retour d’une sortie, sur l’Accueil', () => {
  it.each([
    ['aucun emprunt', [], undefined],
    ['un emprunt', [loan('2026-12-20', 1)], '2026-12-20'],
    [
      'la plus proche des emprunts pas rendus',
      [loan('2026-12-20', 1), loan('2026-12-17', 2)],
      '2026-12-17',
    ],
    [
      'un emprunt rendu ne compte plus',
      [loan('2026-12-20', 1), loan('2026-12-17', 0)],
      '2026-12-20',
    ],
    ['sans date', [loan(undefined, 1)], undefined],
  ] as const)('%s → %s', (_label, loans, expected) => {
    expect(outingDueOn(loans)).toBe(expected);
  });
});

describe('Décision du 12/12 : une sortie qui attend une action de l’utilisateur', () => {
  const MANAGER = ROLE_PERMISSIONS.equipment_manager;
  const INSTRUCTOR = ROLE_PERMISSIONS.instructor;
  const PRESIDENT = ROLE_PERMISSIONS.president;
  const MEMBER = ROLE_PERMISSIONS.member;

  // Une sortie commencée (le 15/12, aujourd'hui), et une sortie à venir (le 20/12).
  const STARTED = '2026-12-15';
  const LATER = '2026-12-20';

  it.each([
    // « À accepter » : ce que l'API a dit décidable (isToApprove), à venir ou non.
    ['responsable, demande à accepter', MANAGER, 'requested', true, true, LATER],
    ['président, officielle à valider', PRESIDENT, 'awaiting_approval', true, true, LATER],
    // Sans le droit de décider, l'API ne la dit pas à accepter.
    ['encadrant, demande', INSTRUCTOR, 'requested', false, false, STARTED],
    // « À remettre » et « À récupérer » : qui prête le matériel (loan.write).
    ['encadrant, à remettre, commencée', INSTRUCTOR, 'to_hand_over', false, true, STARTED],
    [
      'encadrant, à remettre, commencée hier',
      INSTRUCTOR,
      'to_hand_over',
      false,
      true,
      '2026-12-14',
    ],
    // H196 : une sortie à venir n'attend rien aujourd'hui.
    ['encadrant, à remettre, à venir', INSTRUCTOR, 'to_hand_over', false, false, LATER],
    ['responsable, à remettre, à venir', MANAGER, 'to_hand_over', false, false, LATER],
    ['encadrant, à récupérer', INSTRUCTOR, 'to_collect', false, true, '2026-12-01'],
    ['responsable, à récupérer', MANAGER, 'to_collect', false, true, '2026-12-01'],
    ['président, à remettre', PRESIDENT, 'to_hand_over', false, false, STARTED],
    ['adhérent, sa sortie à remettre', MEMBER, 'to_hand_over', false, false, STARTED],
    // Rien à faire.
    ['encadrant, en cours', INSTRUCTOR, 'in_progress', false, false, STARTED],
    ['encadrant, terminée', INSTRUCTOR, 'finished', false, false, STARTED],
    ['encadrant, refusée', INSTRUCTOR, 'refused', false, false, STARTED],
    ['encadrant, en attente de validation', INSTRUCTOR, 'awaiting_approval', false, false, STARTED],
  ] as const)('%s → %s', (_label, permissions, state, toApprove, expected, startOn) => {
    expect(outingNeedsAction({ state, toApprove, startOn: d(startOn) }, permissions, TODAY)).toBe(
      expected,
    );
  });

  it('H196 : accepter une demande à venir fait baisser le nombre de qui accepte et prête', () => {
    const before = { state: 'requested', toApprove: true, startOn: d(LATER) } as const;
    const after = { state: 'to_hand_over', toApprove: false, startOn: d(LATER) } as const;
    expect(outingNeedsAction(before, MANAGER, TODAY)).toBe(true);
    expect(outingNeedsAction(after, MANAGER, TODAY)).toBe(false);
    // Le jour venu, la remise attend.
    expect(outingNeedsAction(after, MANAGER, d(LATER))).toBe(true);
  });
});

describe('H188 : les anomalies ouvertes, pour une personne habilitée qui décide', () => {
  const ADMIN = ROLE_PERMISSIONS.administrator;
  it.each([
    ['responsable du matériel habilité', ROLE_PERMISSIONS.equipment_manager, true, true],
    ['responsable du matériel sans habilitation', ROLE_PERMISSIONS.equipment_manager, false, false],
    ['administrateur habilité', ADMIN, true, true],
    // Proposer un rebut suffit (disposal.propose), avec l'habilitation.
    ['habilité, seulement disposal.propose', ['disposal.propose'] as Permission[], true, true],
    // H170 : le président habilité ne décide rien.
    ['président habilité', ROLE_PERMISSIONS.president, true, false],
    ['trésorier habilité', ROLE_PERMISSIONS.treasurer, true, false],
    ['adhérent', ROLE_PERMISSIONS.member, true, false],
  ] as const)('%s → %s', (_label, permissions, qualified, expected) => {
    expect(decidesAnomalies(permissions, qualified)).toBe(expected);
  });
});

describe('Décision du 12/12 : les pastilles de nombre', () => {
  const outings = [
    { state: 'requested', toApprove: true, startOn: d('2026-12-20') },
    { state: 'to_hand_over', toApprove: false, startOn: TODAY },
    // H196 : à remettre, mais pas encore commencée.
    { state: 'to_hand_over', toApprove: false, startOn: d('2026-12-20') },
    { state: 'to_collect', toApprove: false, startOn: d('2026-12-01') },
    { state: 'in_progress', toApprove: false, startOn: d('2026-12-10') },
    { state: 'finished', toApprove: false, startOn: d('2026-12-10') },
  ] as const;

  it.each([
    // profil, permissions, habilité, voit les contrôles, sorties, anomalies, contrôles, rebuts,
    // total
    ['responsable habilité', ROLE_PERMISSIONS.equipment_manager, true, true, 3, 4, 7, 0, 14],
    [
      'responsable sans habilitation',
      ROLE_PERMISSIONS.equipment_manager,
      false,
      false,
      3,
      0,
      0,
      0,
      3,
    ],
    // L'encadrant n'accepte pas les demandes : seulement à remettre et à récupérer.
    ['encadrant habilité', ROLE_PERMISSIONS.instructor, true, true, 2, 4, 7, 0, 13],
    ['président habilité', ROLE_PERMISSIONS.president, true, false, 0, 0, 0, 0, 0],
    ['adhérent', ROLE_PERMISSIONS.member, false, false, 0, 0, 0, 0, 0],
    // Q86, décision du 15/12 : les rebuts à valider, pour qui a `disposal.approve`, et dans le
    // total ; même sans habilitation EPI, valider un rebut n'en demande pas.
    ['administrateur habilité', ROLE_PERMISSIONS.administrator, true, true, 3, 4, 7, 2, 16],
    [
      'administrateur sans habilitation',
      ROLE_PERMISSIONS.administrator,
      false,
      false,
      3,
      0,
      0,
      2,
      5,
    ],
  ] as const)(
    '%s : %i sorties, %i anomalies, %i contrôles, %i rebuts, %i en tout',
    (
      _label,
      permissions,
      qualified,
      seesInspections,
      nOutings,
      nAnomalies,
      nInspections,
      nDisposals,
      total,
    ) => {
      // Le président verrait la demande à accepter si l'API la disait décidable pour lui : elle
      // ne le dit pas (isToApprove) ; le tableau le reflète.
      const seen = outings.map((o) =>
        permissions.includes('reservation.approve') ? o : { ...o, toApprove: false },
      );
      expect(
        taskCounts(
          {
            permissions,
            qualified,
            outings: seen,
            openAnomalies: 4,
            inspectionsDue: 7,
            seesInspections,
            disposalsToApprove: 2,
          },
          TODAY,
        ),
      ).toEqual({
        outings: nOutings,
        anomalies: nAnomalies,
        inspections: nInspections,
        disposals: nDisposals,
        total,
      });
    },
  );

  it('rien à faire : tout à 0', () => {
    expect(
      taskCounts(
        {
          permissions: ROLE_PERMISSIONS.equipment_manager,
          qualified: true,
          outings: [],
          openAnomalies: 0,
          inspectionsDue: 0,
          seesInspections: true,
          disposalsToApprove: 0,
        },
        TODAY,
      ),
    ).toEqual({ outings: 0, anomalies: 0, inspections: 0, disposals: 0, total: 0 });
  });
});
