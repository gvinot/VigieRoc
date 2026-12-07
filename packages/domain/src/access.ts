/**
 * Droits : 22 permissions, 6 rôles par défaut cumulables (D-11, phase B section 7, révision 119,
 * « Rôles par défaut », validé le 07/12).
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
  'reservation.approve',
  'outing.write',
  'outing.approve',
  'movement.write',
  'safety.restrict',
  'inspection.record',
  'disposal.propose',
  'disposal.approve',
  'borrower.read',
  'borrower.write',
  'membership.write',
  'finance.read',
  'finance.write',
  'settings.write',
  'users.manage',
  'loan.self',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * Les six rôles par défaut (validé le 07/12), qui remplacent lecteur, éditeur, trésorier et
 * administrateur : l'éditeur devient responsable du matériel ou encadrant, le lecteur adhérent.
 */
export const ROLES = [
  'administrator',
  'president',
  'equipment_manager',
  'instructor',
  'treasurer',
  'member',
] as const;
export type Role = (typeof ROLES)[number];

/** Adhérent : l'ancien lecteur. La réservation perso viendra avec les comptes adhérents. */
const MEMBER: readonly Permission[] = ['dashboard.read', 'equipment.read', 'anomaly.report'];
/**
 * Encadrant [VALIDÉ le 07/12] : ce que faisait l'éditeur, sauf créer ou modifier un équipement,
 * importer et imprimer les étiquettes (`equipment.write`) ; il n'accepte pas les réservations
 * perso et ne voit pas l'onglet Rebuts. Il note la validation d'une sortie (`outing.write`).
 */
const INSTRUCTOR: readonly Permission[] = [
  ...MEMBER,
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
/** Responsable du matériel [VALIDÉ le 07/12] : tout ce qu'avait l'éditeur, plus l'acceptation des réservations perso. */
const EQUIPMENT_MANAGER: readonly Permission[] = [
  ...INSTRUCTOR,
  'equipment.write',
  'reservation.approve',
];
/** Président : il consulte tout, et valide lui-même une sortie officielle (`outing.approve`). */
const PRESIDENT: readonly Permission[] = [
  ...MEMBER,
  'outing.approve',
  'borrower.read',
  'finance.read',
];
/** Trésorier : la finance, les emprunteurs, et les licences et cotisations (phase B section 11). */
const TREASURER: readonly Permission[] = [
  ...MEMBER,
  'borrower.read',
  'borrower.write',
  'membership.write',
  'finance.read',
  'finance.write',
];

/**
 * Matrice de la phase B, section 7, révision 119. « loan.self » n'est accordé à aucun rôle en V1.
 * [HYPOTHÈSE H143] L'administrateur a tout ce qu'a le responsable du matériel, sans
 * `outing.approve` : la validation d'une sortie est celle du président ; l'administrateur la note.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  administrator: [
    ...EQUIPMENT_MANAGER,
    'disposal.approve',
    'membership.write',
    'finance.read',
    'finance.write',
    'settings.write',
    'users.manage',
  ],
  president: PRESIDENT,
  equipment_manager: EQUIPMENT_MANAGER,
  instructor: INSTRUCTOR,
  treasurer: TREASURER,
  member: MEMBER,
};

/**
 * [VALIDÉ le 07/12] L'onglet « Rebuts » d'Opérations : l'administrateur et le responsable du
 * matériel. [HYPOTHÈSE H144] Lu sur les permissions, pas sur les rôles (D-11, rôles modifiables) :
 * valider un rebut (`disposal.approve`) ou gérer les équipements (`equipment.write`). Valider et
 * refuser restent à `disposal.approve` (RM-06).
 */
export function seesDisposalQueue(permissions: ReadonlySet<Permission>): boolean {
  return permissions.has('disposal.approve') || permissions.has('equipment.write');
}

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
