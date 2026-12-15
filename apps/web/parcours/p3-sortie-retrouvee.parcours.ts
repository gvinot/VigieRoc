/**
 * P3 · Une sortie créée se retrouve (défaut signalé le 06/12) : après « Terminer », puis après
 * « Voir la sortie » et Retour, la sortie est dans la file, avec son statut. Profil A. Roux.
 *
 * La sortie n'est pas validée : elle est « En attente de validation » (demande du 06/12). Le
 * président la valide lui-même (décision du 07/12, H145) : profils C. Martin, puis M. Garnier.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir } from './outils';

async function creerSortie(page: Page, nom: string): Promise<void> {
  await page.getByRole('button', { name: 'Nouvelle sortie' }).click();
  await page.getByLabel('Nom de la sortie', { exact: true }).fill(nom);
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

test('P3 : l’encadrant crée la sortie, le président la valide lui-même (07/12)', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations/sorties');
  await creerSortie(page, 'Sortie grande voie');
  await page.getByRole('button', { name: 'Voir la sortie' }).click();
  await expect(page.getByText('En attente de validation', { exact: true })).toBeVisible();
  // L'encadrant note la validation ; il ne valide pas lui-même.
  await expect(page.getByRole('button', { name: 'Noter la validation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider la sortie' })).toHaveCount(0);
  const adresse = new URL(page.url()).pathname;

  await changerDeProfil(page, 'M. Garnier');
  await ouvrir(page, adresse);
  await page.getByRole('button', { name: 'Valider la sortie' }).click();
  const feuille = page.getByRole('dialog', { name: 'Valider la sortie' });
  await feuille.getByRole('button', { name: 'Valider la sortie' }).click();
  await expect(feuille).toBeHidden();
  await expect(page.getByText('En attente de validation', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('le président, M. Garnier, le');
});
