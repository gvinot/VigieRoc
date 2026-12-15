/**
 * Décision du 12/12 [VALIDÉ le 12/12] : les pastilles de nombre, sur l'entrée Opérations de la
 * barre du bas et sur les onglets d'Opérations ; le nombre vient de l'API (`tasks`), rien à 0.
 * Accessible : le nombre fait partie du nom (« Opérations, 5 à traiter »), donné par `aria-label` :
 * un texte masqué dans le lien laisserait Chromium composer « Opérations , 5 ». La pastille,
 * cachée des lecteurs d'écran, affiche le nombre par CSS (`data-nombre`) : le texte visible reste
 * le libellé, contenu dans le nom (WCAG 2.5.3).
 */

/** La pastille, visible seulement. */
export function PastilleNombre({ count, className }: { count: number; className: string }) {
  if (count <= 0) return null;
  return <span className={className} data-nombre={count} aria-hidden="true" />;
}

/** Le nom accessible, « Opérations, 5 à traiter » ; rien à 0, le libellé suffit. */
export function nomATraiter(label: string, count: number | undefined): string | undefined {
  return count !== undefined && count > 0 ? `${label}, ${String(count)} à traiter` : undefined;
}
