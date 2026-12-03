/**
 * Routes du contrat v0 (phase D, « Ressources du contrat v0 »). Les opérations d'écriture
 * s'ajoutent parcours par parcours ; elles exigent une clé d'idempotence.
 */
import { API_PREFIX } from './common';

export const ROUTES = {
  dashboardSummary: `${API_PREFIX}/dashboard/summary`,
  alerts: `${API_PREFIX}/alerts`,
  equipmentList: `${API_PREFIX}/equipment`,
  equipment: `${API_PREFIX}/equipment/:id`,
  equipmentEvents: `${API_PREFIX}/equipment/:id/events`,
  /** OPS-02, ajoutée au contrat v0 le 02/12 pour le glissement. */
  equipmentNeighbors: `${API_PREFIX}/equipment/:id/neighbors`,
  scan: `${API_PREFIX}/scan/:code`,
  /** P5 : POST, emprunt perso. */
  loans: `${API_PREFIX}/loans`,
  /** P5, OPS-13 : GET, recherche d'emprunteurs, avec leur participation de l'exercice. */
  borrowers: `${API_PREFIX}/borrowers`,
  /** P5, OPS-13 : POST, participation de l'exercice (RM-18). */
  borrowerParticipations: `${API_PREFIX}/borrowers/:id/participations`,
  /** P6 : POST, retour d'une liste de codes scannés (RM-21). */
  returns: `${API_PREFIX}/returns`,
  /**
   * P6, OPS-04 : POST, rattachement des codes scannés à leurs emprunts, sans rien écrire. Ajoutée
   * au contrat v0 pour afficher ce qui revient et ce qui manque avant de valider.
   */
  returnPreview: `${API_PREFIX}/returns/preview`,
  sites: `${API_PREFIX}/sites`,
  equipmentTypes: `${API_PREFIX}/equipment-types`,
  me: `${API_PREFIX}/me`,
  demoProfiles: `${API_PREFIX}/demo/profiles`,
  demoProfile: `${API_PREFIX}/demo/profile`,
  demoReset: `${API_PREFIX}/demo/reset`,
} as const;

/** Remplace les paramètres « :nom » d'une route. */
export function route(template: string, params: Readonly<Record<string, string>> = {}): string {
  return template.replace(/:(\w+)/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Paramètre manquant : ${name}`);
    return encodeURIComponent(value);
  });
}
