import { describe, expect, it } from 'vitest';
import { effectivePermissions, isQualifiedOn, PERMISSIONS, ROLE_PERMISSIONS } from './access';
import { isoDate as d } from './dates';

const today = d('2026-12-02');
const qualified = [{ grantedOn: d('2025-09-01') }];

describe('Matrice des permissions (phase B section 7)', () => {
  it('compte 19 permissions', () => {
    expect(PERMISSIONS).toHaveLength(19);
  });

  it.each([
    ['reader', 3],
    ['editor', 13],
    ['treasurer', 7],
    ['administrator', 18],
  ] as const)('le rôle %s accorde %i permissions', (role, count) => {
    expect(new Set(ROLE_PERMISSIONS[role]).size).toBe(count);
  });

  it('aucun rôle n’accorde l’emprunt autonome en V1', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) expect(perms).not.toContain('loan.self');
  });

  it('un lecteur peut signaler une anomalie, mais ne voit ni emprunteurs ni prix', () => {
    const p = effectivePermissions(['reader'], [], today);
    expect(p.has('anomaly.report')).toBe(true);
    expect(p.has('borrower.read')).toBe(false);
    expect(p.has('finance.read')).toBe(false);
  });
});

describe('Habilitation EPI', () => {
  it('sans habilitation, un éditeur ne peut pas enregistrer de contrôle', () => {
    expect(effectivePermissions(['editor'], [], today).has('inspection.record')).toBe(false);
    expect(effectivePermissions(['editor'], qualified, today).has('inspection.record')).toBe(true);
  });

  it('l’habilitation ne donne rien sans un rôle qui l’autorise', () => {
    expect(effectivePermissions(['treasurer'], qualified, today).has('inspection.record')).toBe(
      false,
    );
  });

  it('S15 : trésorier et éditeur sans habilitation cumule les droits, sauf le contrôle', () => {
    const p = effectivePermissions(['treasurer', 'editor'], [], today);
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
