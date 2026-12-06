/**
 * Les gestes communs des parcours.
 *
 * Chaque test reçoit de Playwright un contexte de navigateur neuf : IndexedDB est vide, et l'API
 * simulée démarre donc sur le jeu fictif du jour, comme après « Réinitialiser la démonstration »
 * (H96). Le profil se choisit ensuite dans Plus, comme le ferait un testeur.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Les profils de démonstration (docs/donnees-fictives.md). */
export type Profil = 'A. Roux' | 'C. Martin' | 'L. Petit' | 'A. Leroy' | 'J. Durand' | 'B. Morel';

/** Ouvre la démonstration avec un profil, puis l'écran demandé. */
export async function demarrer(page: Page, profil: Profil, adresse: string): Promise<void> {
  await page.goto('/plus');
  await changerDeProfil(page, profil);
  await ouvrir(page, adresse);
}

/**
 * Ouvre une adresse sans recharger la page, comme un lien de l'application. Recharger relirait
 * l'état gardé dans IndexedDB, écrit juste après chaque réponse de l'API simulée : une écriture
 * toute récente pourrait ne pas y être encore.
 */
export async function ouvrir(page: Page, adresse: string): Promise<void> {
  await page.evaluate((url) => {
    window.history.pushState(null, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, adresse);
  await page.waitForURL((url) => `${url.pathname}${url.search}` === adresse);
}

/** Choisit un autre profil en cours de parcours, sans réinitialiser. */
export async function changerDeProfil(page: Page, profil: Profil): Promise<void> {
  await ouvrir(page, '/plus');
  const radio = page
    .getByRole('radiogroup', { name: 'Profil de démonstration' })
    .getByRole('radio', { name: new RegExp(`^${echapper(profil)} `) });
  // Le bouton ne se coche qu'une fois le profil changé par l'API simulée ; A. Roux, le profil par
  // défaut, l'est d'avance.
  await radio.click();
  await expect(radio).toBeChecked();
  await expect(
    page.getByRole('region', { name: 'Mon profil' }).getByRole('definition').first(),
  ).toHaveText(profil);
}

/**
 * Le scan, sans caméra : « Saisir le code », le code de l'étiquette, puis le bouton de l'écran
 * (« Ouvrir la fiche », « Ajouter au prêt »…). Le scanner compte ce code comme un scan (H7).
 */
export async function saisirCode(page: Page, code: string, valider: string): Promise<void> {
  const feuille = page.getByRole('dialog', { name: 'Saisir le code' });
  // Après un refus, la feuille reste ouverte avec le code refusé, à corriger.
  if (!(await feuille.isVisible())) {
    await page.getByRole('button', { name: /Saisir le code/ }).click();
  }
  await feuille.getByLabel("Code de l'équipement").fill(code);
  await feuille.getByRole('button', { name: valider }).click();
}

/**
 * La fiche affichée. Ses unités voisines sont rendues de part et d'autre pour le glissement
 * (OPS-02), inertes et cachées aux technologies d'assistance : seul le bandeau de la fiche affichée
 * porte le nom « Verdict ».
 */
export function ficheAffichee(page: Page): Locator {
  return page
    .getByRole('main')
    .locator('div')
    .filter({ has: page.getByRole('region', { name: 'Verdict' }) })
    .last();
}

/**
 * Une pastille d'état de la fiche affichée : « Emprunté », « Disponible »… Elles sont sous le
 * bandeau du verdict, hors de lui : le titre du verdict peut porter le même mot (« Immobilisé »).
 */
export function pastille(page: Page, texte: string): Locator {
  return ficheAffichee(page).locator(':scope > div').getByText(texte, { exact: true });
}

/** Le jour, décalé de `jours`, dans le fuseau du navigateur des parcours (Europe/Paris). */
function jourDecale(jours: number): { iso: string; affiche: string } {
  const date = new Date(Date.now() + jours * 86_400_000);
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    iso: `${part('year')}-${part('month')}-${part('day')}`,
    affiche: `${part('day')}/${part('month')}/${part('year')}`,
  };
}

/** Pour un champ de date : 2026-12-13. */
export const jourIso = (jours = 0): string => jourDecale(jours).iso;
/** Comme l'écran l'affiche : 13/12/2026. */
export const jourAffiche = (jours = 0): string => jourDecale(jours).affiche;

function echapper(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
