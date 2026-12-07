/**
 * P3 · Une sortie créée se retrouve (défaut signalé le 06/12) : après « Terminer », puis après
 * « Voir la sortie » et Retour, la sortie est dans la file, avec son statut. Profil A. Roux.
 *
 * La sortie n'est pas validée : elle est « En attente de validation » (demande du 06/12).
 */
import { expect, test, type Page } from '@playwright/test';
import { demarrer, jourIso } from './outils';

async function creerSortie(page: Page, nom: string): Promise<void> {
  await page.getByRole('button', { name: 'Nouvelle sortie' }).click();
  await page.getByLabel('Nom', { exact: true }).fill(nom);
  await page.getByLabel('Du', { exact: true }).fill(jourIso(20));
  await page.getByLabel('Au', { exact: true }).fill(jourIso(21));
  await page.getByLabel('Lieu', { exact: true }).fill('Falaise (lieu de démonstration)');
  await page.getByLabel('Responsable de sortie').selectOption({ label: 'Paul Lemoine' });
  await page.getByRole('button', { name: 'Continuer : réserver le matériel' }).click();
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  await quantites.getByRole('button', { name: /^Cordes à simple.*ajouter/ }).click();
  await page.getByRole('button', { name: 'Réserver 1 équipement' }).click();
  await expect(page.getByRole('heading', { name: `${nom}, matériel réservé` })).toBeVisible();
}

test('P3 : une sortie créée se retrouve après « Terminer »', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/operations/sorties');
  await creerSortie(page, 'Sortie couenne');
  await page.getByRole('button', { name: 'Terminer' }).click();

  const file = page.getByRole('list', { name: 'Sorties' });
  const ligne = file.getByRole('button', { name: /Sortie couenne/ });
  await expect(ligne).toBeVisible();
  await expect(ligne).toContainText('En attente de validation');
});

test('P3 : une sortie créée se retrouve après « Voir la sortie » puis Retour', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/operations/sorties');
  await creerSortie(page, 'Sortie bloc');
  await page.getByRole('button', { name: 'Voir la sortie' }).click();
  await expect(page.getByRole('heading', { name: 'Sortie bloc' })).toBeVisible();
  await expect(page.getByText('En attente de validation', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveURL(/\/operations\/sorties$/);
  await expect(page.getByRole('list', { name: 'Sorties' })).toContainText('Sortie bloc');

  // Le geste retour du téléphone ne rouvre pas une saisie vide.
  await page.goBack();
  await expect(page.getByText('Étape 1 sur 2 · La sortie')).toHaveCount(0);
});
