/** L'API est choisie au build (VITE_API, voir vite.config.ts) ; seule l'API simulée existe (D-01). */
export function isSimulatedApi(): boolean {
  return import.meta.env.VITE_API === 'simulee';
}
