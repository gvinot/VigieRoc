/**
 * Attendre la liste de l'inventaire dans un test d'écran.
 *
 * Une requête par rôle (`findByRole('link', { name })`) parcourt toute la page, calcule les rôles,
 * les noms accessibles et la visibilité de chaque élément (getComputedStyle de jsdom, avec les
 * feuilles de l'application) ; pendant l'attente, elle recommence à chaque changement du DOM, sur
 * le même fil que l'écran et l'API simulée. Sous charge, elle retarde ainsi la liste qu'elle attend
 * et dépasse l'attente d'1 s. On attend donc ce qui doit apparaître, par une requête par texte,
 * légère : l'identifiant de la ligne, ou le nombre d'équipements, rendu avec la liste. Puis on
 * prend le lien ou la liste une seule fois.
 */
import { screen, within } from '@testing-library/react';

/** Le nombre de l'inventaire, quel qu'il soit : « 144 équipements, hors rebutés · tri : site ». */
const ANY_COUNT = /^[\d\s]+ équipements?\b/;

/**
 * La liste « Équipements », une fois son nombre affiché. Après un changement de filtres, la liste
 * précédente reste affichée jusqu'à la nouvelle : passer alors le nombre attendu (`countText`).
 */
export async function listeInventaire(count: string | RegExp = ANY_COUNT): Promise<HTMLElement> {
  await screen.findByText(count);
  return screen.getByRole('list', { name: 'Équipements' });
}

/** Le lien de la ligne d'un équipement, une fois son identifiant affiché dans la liste. */
export async function ligneInventaire(code: string): Promise<HTMLElement> {
  const codeText = await screen.findByText(code, { selector: '.ep-ligne__code' });
  const row = codeText.closest('li');
  if (!row) throw new Error(`${code} n'est pas une ligne de l'inventaire`);
  return within(row).getByRole('link', { name: new RegExp(`^${code}`) });
}
