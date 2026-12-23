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

/** Écrit les 24 permissions et les 6 rôles ; rend l'identifiant de chaque rôle. */
export async function seedAccess(db: Database): Promise<ReadonlyMap<string, string>> {
  await db
    .insert(permissions)
    .values(PERMISSIONS.map((code) => ({ code, description: PERMISSION_DESCRIPTIONS[code] })));
  const inserted = await db
    .insert(roles)
    .values(ROLES.map((code) => ({ code, name: ROLE_NAMES[code], isSystem: true })))
    .returning({ id: roles.id, code: roles.code });
  const roleIds = new Map(inserted.map((r) => [r.code, r.id]));
  await db.insert(rolePermissions).values(
    ROLES.flatMap((role) =>
      // Un rôle peut recevoir deux fois une permission, de deux listes : une seule ligne.
      [...new Set(ROLE_PERMISSIONS[role])].map((permissionCode) => ({
        roleId: lookup(roleIds, role),
        permissionCode,
      })),
    ),
  );
  return roleIds;
}

/** La valeur d'une clé qui doit exister. */
export function lookup<V>(map: ReadonlyMap<string, V>, key: string): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Donnée initiale introuvable : ${key}`);
  return value;
}
