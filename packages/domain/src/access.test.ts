import { describe, expect, it } from 'vitest';
import {
  effectivePermissions,
  hasMemberInterface,
  hasReserveEntry,
  isQualifiedOn,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  seesDisposalQueue,
  seesInspectionQueue,
  withQualification,
} from './access';
import { isoDate as d } from './dates';

const today = d('2026-12-02');
const qualified = [{ grantedOn: d('2025-09-01') }];

describe('Matrice des permissions (phase B section 7, révision 119, et section 11)', () => {
  // Q93 (18/12) : label.print, la 24e.
  it('compte 24 permissions et 6 rôles par défaut', () => {
    expect(PERMISSIONS).toHaveLength(24);
    expect(Object.keys(ROLE_PERMISSIONS)).toEqual([
      'administrator',
      'president',
      'equipment_manager',
      'instructor',
      'treasurer',
      'member',
    ]);
  });

  it.each([
    ['administrator', 22],
    ['president', 6],
    ['equipment_manager', 16],
    ['instructor', 14],
    ['treasurer', 8],
    ['member', 4],
  ] as const)('le rôle %s accorde %i permissions', (role, count) => {
    expect(new Set(ROLE_PERMISSIONS[role]).size).toBe(count);
  });

  it('aucun rôle n’accorde l’emprunt autonome en V1', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) expect(perms).not.toContain('loan.self');
  });

  // Une ligne par permission : qui l'a, dans l'ordre des colonnes du tableau de docs/02.
  it.each([
    ['dashboard.read', [1, 1, 1, 1, 1, 1]],
    ['equipment.read', [1, 1, 1, 1, 1, 1]],
    ['anomaly.report', [1, 1, 1, 1, 1, 1]],
    ['equipment.write', [1, 0, 1, 0, 0, 0]],
    // Q93 (18/12) : imprimer les étiquettes, l'administrateur, le responsable et l'encadrant.
    ['label.print', [1, 0, 1, 1, 0, 0]],
    ['loan.write', [1, 0, 1, 1, 0, 0]],
    ['reservation.write', [1, 0, 1, 1, 0, 0]],
    ['reservation.request', [1, 0, 1, 1, 0, 1]],
    ['reservation.approve', [1, 0, 1, 0, 0, 0]],
    ['outing.write', [1, 0, 1, 1, 0, 0]],
    ['outing.approve', [0, 1, 0, 0, 0, 0]],
    ['movement.write', [1, 0, 1, 1, 0, 0]],
    ['safety.restrict', [1, 0, 1, 1, 0, 0]],
    ['inspection.record', [1, 0, 1, 1, 0, 0]],
    ['disposal.propose', [1, 0, 1, 1, 0, 0]],
    ['disposal.approve', [1, 0, 0, 0, 0, 0]],
    ['borrower.read', [1, 1, 1, 1, 1, 0]],
    ['borrower.write', [1, 0, 1, 1, 1, 0]],
    ['membership.write', [1, 0, 0, 0, 1, 0]],
    ['finance.read', [1, 1, 0, 0, 1, 0]],
    ['finance.write', [1, 0, 0, 0, 1, 0]],
    ['settings.write', [1, 0, 0, 0, 0, 0]],
    ['users.manage', [1, 0, 0, 0, 0, 0]],
    ['loan.self', [0, 0, 0, 0, 0, 0]],
  ] as const)('%s', (permission, granted) => {
    expect(ROLES.map((r) => Number(ROLE_PERMISSIONS[r].includes(permission)))).toEqual(granted);
  });

  it('un adhérent peut signaler une anomalie, mais ne voit ni emprunteurs ni prix', () => {
    const p = effectivePermissions(['member'], [], today);
    expect(p.has('anomaly.report')).toBe(true);
    expect(p.has('borrower.read')).toBe(false);
    expect(p.has('finance.read')).toBe(false);
  });

  it('l’encadrant ne touche pas aux équipements ni aux réservations perso', () => {
    const p = effectivePermissions(['instructor'], qualified, today);
    expect(p.has('equipment.write')).toBe(false);
    // Q93 (18/12) : il réimprime une étiquette, sans modifier l'équipement.
    expect(p.has('label.print')).toBe(true);
    expect(p.has('reservation.approve')).toBe(false);
    expect(p.has('inspection.record')).toBe(true);
    expect(p.has('outing.write')).toBe(true);
  });

  it('le responsable du matériel a tout ce qu’avait l’éditeur, plus reservation.approve', () => {
    const editor = [
      'dashboard.read',
      'equipment.read',
      'anomaly.report',
      'equipment.write',
      'loan.write',
      'reservation.write',
      'outing.write',
      'movement.write',
      'safety.restrict',
      'inspection.record',
      'disposal.propose',
      'borrower.read',
      'borrower.write',
    ] as const;
    // Q93 (18/12) : label.print, que l'éditeur tenait d'equipment.write.
    expect(new Set(ROLE_PERMISSIONS.equipment_manager)).toEqual(
      new Set([...editor, 'reservation.request', 'reservation.approve', 'label.print']),
    );
  });

  it('section 11 : qui peut réserver (reservation.write) peut aussi demander', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      if (perms.includes('reservation.write')) expect(perms).toContain('reservation.request');
    }
  });

  it.each([
    [['inspection.record', 'loan.write'], false, ['loan.write']],
    [['inspection.record', 'loan.write'], true, ['inspection.record', 'loan.write']],
    [['loan.write'], true, ['loan.write']],
  ] as const)(
    'permissions lues en base : %j, habilité %s, donne %j',
    (granted, isQualified, expected) => {
      const qualifications = isQualified ? [{ grantedOn: today }] : [];
      expect([...withQualification(granted, qualifications, today)]).toEqual(expected);
    },
  );

  it('section 11 : l’adhérent demande une réservation perso, sans l’accepter ni réserver', () => {
    const p = effectivePermissions(['member'], [], today);
    expect(p.has('reservation.request')).toBe(true);
    expect(p.has('reservation.write')).toBe(false);
    expect(p.has('reservation.approve')).toBe(false);
    expect(p.has('membership.write')).toBe(false);
  });
});

describe('L’interface d’un adhérent sans autre rôle (section 11, H156)', () => {
  it.each([
    [['member'], true],
    [[], false],
    [['member', 'instructor'], false],
    [['treasurer', 'member'], false],
    [['equipment_manager'], false],
    [['president'], false],
  ] as const)('%j : %s', (roles, expected) => {
    expect(hasMemberInterface(roles)).toBe(expected);
  });
});

describe('L’entrée Réserver de l’adhérent (décision du 08/12, H169)', () => {
  it.each([
    // rôles, majorité confirmée → entrée Réserver
    [['member'], true, true],
    [['member'], false, false],
    [['member', 'instructor'], true, false],
    [['member', 'instructor'], false, false],
    [['equipment_manager'], true, false],
    [[], true, false],
  ] as const)('%j, majeur %s : %s', (roles, adult, expected) => {
    expect(hasReserveEntry(roles, adult)).toBe(expected);
  });
});

describe('L’onglet Contrôles d’Opérations (décision du 08/12, H170)', () => {
  const expired = [{ grantedOn: d('2024-01-01'), validUntil: d('2026-12-01') }];
  const revoked = [{ grantedOn: d('2024-01-01'), revokedOn: today }];
  const future = [{ grantedOn: d('2026-12-03') }];
  it.each([
    // rôles, habilitations → onglet visible
    ['encadrant habilité', ['instructor'], qualified, true],
    ['encadrant sans habilitation', ['instructor'], [], false],
    ['encadrant, habilitation expirée hier', ['instructor'], expired, false],
    ['encadrant, habilitation révoquée ce jour', ['instructor'], revoked, false],
    ['encadrant, habilitation à venir', ['instructor'], future, false],
    ['responsable du matériel habilité', ['equipment_manager'], qualified, true],
    ['administrateur sans habilitation', ['administrator'], [], false],
    ['trésorier et encadrant sans habilitation (S15)', ['treasurer', 'instructor'], [], false],
    ['président habilité, sans la permission', ['president'], qualified, false],
    ['adhérent habilité, sans la permission', ['member'], qualified, false],
  ] as const)('%s : %s', (_label, roles, qualifications, expected) => {
    expect(seesInspectionQueue(roles, qualifications, today)).toBe(expected);
  });

  it('suit la permission effective d’enregistrer un contrôle', () => {
    for (const roles of [['instructor'], ['president'], ['member'], ['administrator']] as const) {
      for (const q of [[], qualified]) {
        expect(seesInspectionQueue(roles, q, today)).toBe(
          effectivePermissions(roles, q, today).has('inspection.record'),
        );
      }
    }
  });
});

describe('L’onglet « Rebuts » (validé le 07/12, H144)', () => {
  it.each([
    [['administrator'], true],
    [['equipment_manager'], true],
    [['president'], false],
    [['instructor'], false],
    [['treasurer'], false],
    [['member'], false],
    [['treasurer', 'instructor'], false],
  ] as const)('%j : %s', (roles, expected) => {
    expect(seesDisposalQueue(effectivePermissions(roles, qualified, today))).toBe(expected);
  });
});

describe('Habilitation EPI', () => {
  it('sans habilitation, un encadrant ne peut pas enregistrer de contrôle', () => {
    expect(effectivePermissions(['instructor'], [], today).has('inspection.record')).toBe(false);
    expect(effectivePermissions(['instructor'], qualified, today).has('inspection.record')).toBe(
      true,
    );
  });

  it('l’habilitation ne donne rien sans un rôle qui l’autorise', () => {
    expect(effectivePermissions(['treasurer'], qualified, today).has('inspection.record')).toBe(
      false,
    );
  });

  it('S15 : trésorier et encadrant sans habilitation cumule les droits, sauf le contrôle', () => {
    const p = effectivePermissions(['treasurer', 'instructor'], [], today);
    expect(p.has('finance.read')).toBe(true);
    expect(p.has('loan.write')).toBe(true);
    expect(p.has('inspection.record')).toBe(false);
    expect(p.has('disposal.approve')).toBe(false);
  });

  it.each([
    ['valide', { grantedOn: d('2025-01-01') }, true],
    ['pas encore attribuée', { grantedOn: d('2026-12-03') }, false],
    ['expirée hier', { grantedOn: d('2024-01-01'), validUntil: d('2026-12-01') }, false],
    ['dernier jour de validité', { grantedOn: d('2024-01-01'), validUntil: today }, true],
    ['révoquée aujourd’hui', { grantedOn: d('2024-01-01'), revokedOn: today }, false],
  ])('habilitation %s', (_label, q, expected) => {
    expect(isQualifiedOn([q], today)).toBe(expected);
  });
});
