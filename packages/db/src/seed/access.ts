/**
 * Données initiales de tous les environnements (phase C) : les permissions et les rôles par défaut.
 * La matrice vient de `packages/domain` ; les libellés, du tableau de la phase B, section 7.
 */
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS, type Permission, type Role } from '@app/domain';
import type { Database } from '../client';
import { permissions, rolePermissions, roles } from '../schema';

const PERMISSION_DESCRIPTIONS: Readonly<Record<Permission, string>> = {
  'dashboard.read': 'Voir le tableau de bord, hors valeur du parc',
  'equipment.read': "Consulter l'inventaire, les fiches et le journal",
  'anomaly.report': 'Signaler une anomalie',
  'equipment.write': 'Créer, modifier, importer',
  'label.print': 'Imprimer et réimprimer les étiquettes',
  'loan.write': 'Enregistrer emprunts et retours',
  'reservation.write': 'Créer et modifier des réservations',
  'reservation.request': 'Demander une réservation pour une sortie perso',
  'reservation.approve': 'Accepter ou refuser une réservation perso',
  'outing.write': 'Créer des sorties et noter la validation du président',
  'outing.approve': 'Valider soi-même une sortie officielle en attente',
  'movement.write': 'Déplacer, déclarer introuvable',
  'safety.restrict': 'Immobiliser',
  'inspection.record': 'Enregistrer un contrôle, remettre en service',
  'disposal.propose': 'Proposer un rebut',
  'disposal.approve': 'Valider ou annuler un rebut',
  'borrower.read': "Voir l'annuaire des emprunteurs (données personnelles)",
  'borrower.write': 'Créer un emprunteur, enregistrer une participation',
  'membership.write': 'Enregistrer licences et cotisations',
  'finance.read': 'Voir prix, valeur du parc, prévisions',
  'finance.write': 'Gérer achats, fournisseurs, budget',
  'settings.write': 'Paramétrer taxonomie, règles, lieux, checklists, champs, club',
  'users.manage': 'Gérer comptes, rôles et habilitations',
  'loan.self': 'Emprunt autonome par un adhérent autorisé (après la V1)',
};

const ROLE_NAMES: Readonly<Record<Role, string>> = {
  administrator: 'Administrateur',
  president: 'Président',
  equipment_manager: 'Responsable du matériel',
  instructor: 'Encadrant',
  treasurer: 'Trésorier',
  member: 'Adhérent',
};

/**
 * Écrit les 24 permissions et les 6 rôles par défaut (H245) ; rend l'identifiant de chaque rôle.
 *
 * Rejouable : seul ce qui manque est ajouté. Un rôle reçoit ses permissions par défaut quand il est
 * créé, puis celles qu'une nouvelle version ajoute. Une permission qu'un administrateur a retirée
 * d'un rôle (D-11) ne revient donc pas.
 */
export async function loadAccess(database: Database): Promise<ReadonlyMap<string, string>> {
  return database.transaction(async (tx) => {
    const newPermissions = await tx
      .insert(permissions)
      .values(PERMISSIONS.map((code) => ({ code, description: PERMISSION_DESCRIPTIONS[code] })))
      .onConflictDoNothing()
      .returning({ code: permissions.code });
    const newRoles = await tx
      .insert(roles)
      .values(ROLES.map((code) => ({ code, name: ROLE_NAMES[code], isSystem: true })))
      .onConflictDoNothing()
      .returning({ code: roles.code });
    const isNewPermission = new Set<string>(newPermissions.map((p) => p.code));
    const isNewRole = new Set(newRoles.map((r) => r.code));

    const rows = await tx.select({ id: roles.id, code: roles.code }).from(roles);
    const roleIds = new Map(rows.map((r) => [r.code, r.id]));
    const grants = ROLES.flatMap((role) =>
      ROLE_PERMISSIONS[role]
        .filter((permission) => isNewRole.has(role) || isNewPermission.has(permission))
        .map((permissionCode) => ({ roleId: lookup(roleIds, role), permissionCode })),
    );
    // Un rôle peut recevoir deux fois une permission, de deux listes : une seule ligne.
    if (grants.length > 0) await tx.insert(rolePermissions).values(grants).onConflictDoNothing();
    return roleIds;
  });
}

/** La valeur d'une clé qui doit exister. */
export function lookup<V>(map: ReadonlyMap<string, V>, key: string): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Donnée initiale introuvable : ${key}`);
  return value;
}
