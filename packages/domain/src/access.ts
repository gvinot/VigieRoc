/**
 * Droits : 24 permissions, 6 rôles par défaut cumulables (D-11, phase B section 7, révision 119,
 * « Rôles par défaut », validé le 07/12 ; `reservation.request` ajoutée avec la section 11 ;
 * `label.print` avec la réponse du club du 18/12 à Q93).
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
  'label.print',
  'loan.write',
  'reservation.write',
  'reservation.request',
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

/** Ce que tout rôle par défaut permet : consulter et signaler une anomalie (section 7). */
const READER: readonly Permission[] = ['dashboard.read', 'equipment.read', 'anomaly.report'];
/**
 * Adhérent (phase B section 11, validée le 07/12) : l'ancien lecteur, plus la demande de
 * réservation pour une sortie perso (`reservation.request`), que le responsable du matériel
 * accepte ou refuse (P11).
 */
const MEMBER: readonly Permission[] = [...READER, 'reservation.request'];
/**
 * Encadrant [VALIDÉ le 07/12] : ce que faisait l'éditeur, sauf créer ou modifier un équipement et
 * importer (`equipment.write`) ; il n'accepte pas les réservations perso et ne voit pas l'onglet
 * Rebuts. Il note la validation d'une sortie (`outing.write`).
 * Q93, réponse du club du 18/12 [VALIDÉ le 18/12] : réimprimer une étiquette est un droit de rôle,
 * `label.print`, que l'encadrant a par défaut ; le responsable du matériel et l'administrateur le
 * reçoivent de lui. Valeur par défaut d'un réglage du club à venir sur ordinateur (D-11).
 */
const INSTRUCTOR: readonly Permission[] = [
  ...MEMBER,
  'label.print',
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
/**
 * Président : il consulte tout, et valide lui-même une sortie officielle (`outing.approve`).
 * [HYPOTHÈSE H156] Pas de `reservation.request` : elle va au rôle Adhérent et à qui réserve déjà
 * (`reservation.write`) ; un président qui réserve pour lui cumule le rôle Adhérent (D-11).
 */
const PRESIDENT: readonly Permission[] = [
  ...READER,
  'outing.approve',
  'borrower.read',
  'finance.read',
];
/** Trésorier : la finance, les emprunteurs, et les licences et cotisations (phase B section 11). */
const TREASURER: readonly Permission[] = [
  ...READER,
  'borrower.read',
  'borrower.write',
  'membership.write',
  'finance.read',
  'finance.write',
];

/**
 * Matrice de la phase B, section 7, révision 119, plus `reservation.request` (section 11) : le rôle
 * Adhérent, et tout rôle qui a `reservation.write` (encadrant, responsable du matériel,
 * administrateur), puisque réserver contient demander. « loan.self » n'est accordé à aucun rôle en
 * V1.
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

/**
 * Phase B section 11 (validée le 07/12) : la barre du bas d'un adhérent sans autre rôle compte
 * quatre entrées, Inventaire, Réserver, Scanner et Mon compte ; un adhérent qui a aussi un rôle de
 * bénévole garde l'interface complète. [HYPOTHÈSE H156] Lu sur les rôles, puisque c'est ce que dit
 * la section 11 : un rôle créé plus tard par l'administrateur (D-11) donnera l'interface complète.
 */
export function hasMemberInterface(roles: readonly Role[]): boolean {
  return roles.length > 0 && roles.every((r) => r === 'member');
}

/**
 * Décision du 08/12 (phase B, révision 135, item 1) [VALIDÉ le 08/12] : sans majorité confirmée,
 * pas d'entrée Réserver ; la barre de l'adhérent a alors trois entrées, Inventaire, Scanner et Mon
 * compte. L'entrée n'existe que dans l'interface de l'adhérent (`hasMemberInterface`) : la barre
 * complète n'en a pas. [HYPOTHÈSE H169] Sans fiche d'emprunteur, la majorité n'est pas confirmée.
 */
export function hasReserveEntry(roles: readonly Role[], adultConfirmed: boolean): boolean {
  return hasMemberInterface(roles) && adultConfirmed;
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

/**
 * Décision du 08/12 (phase B, révision 135, item 4) [VALIDÉ le 08/12] : l'onglet Contrôles
 * d'Opérations est masqué sans habilitation EPI valide à la date du jour ; la permission
 * d'enregistrer un contrôle, accordée par un rôle, ne suffit pas. [HYPOTHÈSE H170] Une habilitation
 * sans la permission ne l'ouvre pas non plus : le président habilité ne contrôle pas.
 */
export function seesInspectionQueue(
  roles: readonly Role[],
  qualifications: readonly PpeQualification[],
  date: IsoDate,
): boolean {
  const granted = roles.some((r) => ROLE_PERMISSIONS[r].includes('inspection.record'));
  return granted && isQualifiedOn(qualifications, date);
}

/**
 * Les permissions accordées par des rôles, moins celles qui demandent une habilitation EPI que la
 * personne n'a pas ce jour-là. Le serveur lui passe les permissions lues en base (D-11).
 */
export function withQualification(
  granted: Iterable<Permission>,
  qualifications: readonly PpeQualification[],
  date: IsoDate,
): Set<Permission> {
  const permissions = new Set(granted);
  if (!isQualifiedOn(qualifications, date)) {
    for (const p of QUALIFICATION_REQUIRED) permissions.delete(p);
  }
  return permissions;
}

/** Permissions effectives d'un utilisateur qui a des rôles par défaut, à une date donnée. */
export function effectivePermissions(
  roles: readonly Role[],
  qualifications: readonly PpeQualification[],
  date: IsoDate,
): Set<Permission> {
  return withQualification(
    roles.flatMap((r) => ROLE_PERMISSIONS[r]),
    qualifications,
    date,
  );
}

/** Ce que le journal des comptes retient (décisions du 24/12 et du 25/12 ; table `user_events`, H247). */
export const USER_EVENT_TYPES = [
  'user_created',
  'user_deactivated',
  'user_reactivated',
  'roles_changed',
  'password_reset',
] as const;
export type UserEventType = (typeof USER_EVENT_TYPES)[number];
