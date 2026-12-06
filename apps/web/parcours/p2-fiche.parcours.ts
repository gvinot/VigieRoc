/**
 * P2 · Retrouver un équipement et sa fiche de vie (INV-01, INV-02), profil J. Durand, lecteur :
 * « tout utilisateur ». S3 : la corde de 70 m coupée, COR-00035.
 */
import { expect, test } from '@playwright/test';
import { demarrer } from './outils';

test('P2 : chercher par identifiant dans l’inventaire, ouvrir la fiche et lire son verdict', async ({
  page,
}) => {
  await demarrer(page, 'J. Durand', '/inventaire');
  await page.getByRole('searchbox', { name: 'Identifiant, n° de série ou nom' }).fill('COR-00035');

  await expect(page.getByRole('status').filter({ hasText: 'hors rebutés' })).toHaveText(
    '1 équipement, hors rebutés',
  );
  const ligne = page.getByRole('list', { name: 'Équipements' }).getByRole('link');
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText('COR-00035');
  await ligne.click();

  await expect(page).toHaveURL(/\/fiche\/COR-00035$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('COR-00035');
  await expect(page.getByRole('heading', { name: 'Corde à simple, 70 m' })).toBeVisible();
  // Ouverte depuis l'inventaire, sans scan (H7).
  await expect(page.getByText('Non scannée')).toBeVisible();

  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Prêtable');
  await expect(verdict.getByRole('term')).toHaveText(['Utiliser', 'Prêter']);
  await expect(verdict.getByRole('definition')).toHaveText(['Oui', 'Oui']);
  await expect(verdict).toContainText(/contrôle conforme le \d{2}\/\d{2}\/\d{4}/);
  await expect(verdict.getByRole('link', { name: "Voir l'historique" })).toBeVisible();
  // Un lecteur ne prête pas (phase B, section 7).
  await expect(page.getByRole('button', { name: 'Prêter' })).toHaveCount(0);
});
