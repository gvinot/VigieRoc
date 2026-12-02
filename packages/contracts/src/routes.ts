/**
 * Routes de lecture du contrat v0 (phase D, « Ressources du contrat v0 »). Les opérations
 * d'écriture s'ajoutent parcours par parcours.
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
