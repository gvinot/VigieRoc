/**
 * Une rangée qui défile horizontalement (onglets d'Opérations, puces de l'historique) : l'élément
 * choisi s'y montre en entier, sans faire défiler la page.
 */
export function revealInRow(item: HTMLElement): void {
  const row = item.parentElement;
  if (!row) return;
  const left = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
  const start = row.scrollLeft + left;
  const end = start + item.offsetWidth - row.clientWidth;
  if (end > row.scrollLeft) row.scrollLeft = end;
  else if (start < row.scrollLeft) row.scrollLeft = start;
}
