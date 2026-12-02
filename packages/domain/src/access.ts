/**
 * Droits : 19 permissions, 4 rôles prédéfinis cumulables (D-11, phase B section 7).
 *
 * Un utilisateur a l'union des permissions de ses rôles ; aucun rôle n'en retire une autre
 * (validé au J2). Enregistrer un contrôle ou remettre en service exige en plus une habilitation
 * EPI valide, quel que soit le rôle.
 */
import { compareDates, type IsoDate } from './dates';

export const PERMISSIONS = [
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
  'disposal.approve',
  'borrower.read',
  'borrower.write',
  'finance.read',
  'finance.write',
  'settings.write',
  'users.manage',
  'loan.self',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Rôles prédéfinis : lecteur, éditeur, trésorier, administrateur. */
export const ROLES = ['reader', 'editor', 'treasurer', 'administrator'] as const;
export type Role = (typeof ROLES)[number];

const READER: readonly Permission[] = ['dashboard.read', 'equipment.read', 'anomaly.report'];
const EDITOR: readonly Permission[] = [
  ...READER,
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
];
const TREASURER: readonly Permission[] = [
  ...READER,
  'borrower.read',
  'borrower.write',
  'finance.read',
  'finance.write',
];

/** Matrice de la phase B. « loan.self » n'est accordé à aucun rôle en V1. */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  reader: READER,
  editor: EDITOR,
  treasurer: TREASURER,
  administrator: [
    ...EDITOR,
    'disposal.approve',
    'finance.read',
    'finance.write',
    'settings.write',
    'users.manage',
  ],
};

/** Permissions qui demandent aussi une habilitation EPI valide. */
export const QUALIFICATION_REQUIRED: readonly Permission[] = ['inspection.record'];

/** Une habilitation EPI datée (ppe_qualifications). */
export interface PpeQualification {
  readonly grantedOn: IsoDate;
  /** Dernier jour de validité, inclus ; absent si sans limite. */
  readonly validUntil?: IsoDate;
  readonly revokedOn?: IsoDate;
}

/** L'habilitation est-elle valide ce jour-là ? Une révocation vaut dès son jour. */
export function isQualifiedOn(qualifications: readonly PpeQualification[], date: IsoDate): boolean {
  return qualifications.some(
    (q) =>
      compareDates(q.grantedOn, date) <= 0 &&
      (q.validUntil === undefined || compareDates(date, q.validUntil) <= 0) &&
      (q.revokedOn === undefined || compareDates(date, q.revokedOn) < 0),
  );
}

/** Permissions effectives d'un utilisateur, à une date donnée. */
export function effectivePermissions(
  roles: readonly Role[],
  qualifications: readonly PpeQualification[],
  date: IsoDate,
): Set<Permission> {
  const granted = new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r]));
  if (!isQualifiedOn(qualifications, date)) {
    for (const p of QUALIFICATION_REQUIRED) granted.delete(p);
  }
  return granted;
}
