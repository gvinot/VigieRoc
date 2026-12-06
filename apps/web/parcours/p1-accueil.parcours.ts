/**
 * P1 · Piloter depuis une alerte (TDB-01, INV-01, INV-02), profil A. Roux, responsable du
 * matériel. Le nombre d'une tuile ou d'une alerte est celui de l'inventaire qu'elle ouvre.
 */
import { expect, test, type Page } from '@playwright/test';
import { demarrer } from './outils';

/** Le nombre de l'inventaire : « 8 équipements, hors rebutés ». */
async function nombreInventaire(page: Page): Promise<number> {
  const statut = page
    .getByRole('main')
    .getByRole('status')
    .filter({ hasText: /hors rebutés/ });
  await expect(statut).toBeVisible();
  const texte = (await statut.textContent()) ?? '';
  return Number(/^(\d+) équipements?/.exec(texte)?.[1]);
}

const lignes = (page: Page) =>
  page.getByRole('list', { name: 'Équipements' }).getByRole('listitem');

test('P1 : l’alerte « Contrôles échus » ouvre l’inventaire filtré, puis la fiche et son verdict', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/accueil');
  await page.getByRole('tab', { name: 'Alertes' }).click();

  // Les alertes, la sécurité d'abord : les critiques avant les hautes.
  const alertes = page.getByRole('tabpanel', { name: 'Alertes' }).getByRole('link');
  await expect(alertes.first()).toHaveText(/^Critique/);
  const alerte = alertes.filter({ hasText: 'Contrôles échus' });
  const nombre = Number(/(\d+)/.exec((await alerte.textContent()) ?? '')?.[1]);
  expect(nombre).toBeGreaterThan(0);

  await alerte.click();
  await expect(page).toHaveURL(/\/inventaire\?alert=inspection_overdue$/);
  await expect(page.getByRole('button', { name: 'Retirer le filtre Contrôle échu' })).toBeVisible();
  expect(await nombreInventaire(page)).toBe(nombre);
  await expect(lignes(page)).toHaveCount(nombre);

  // La fiche : le bandeau donne le verdict et sa raison.
  await lignes(page).first().getByRole('link').click();
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('À contrôler');
  await expect(verdict).toContainText(/contrôle/i);
  await expect(page.getByRole('button', { name: 'Contrôler' })).toBeVisible();
});

test('P1 : la tuile « Anomalies ouvertes » ouvre l’inventaire filtré, au même nombre', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/accueil');
  const tuile = page
    .getByRole('region', { name: 'Sécurité et échéances' })
    .getByRole('link', { name: /Anomalies ouvertes/ });
  const nombre = Number(/^(\d+)/.exec((await tuile.textContent()) ?? '')?.[1]);
  expect(nombre).toBeGreaterThan(0);

  await tuile.click();
  await expect(page).toHaveURL(/\/inventaire\?alert=open_anomaly$/);
  expect(await nombreInventaire(page)).toBe(nombre);
  await expect(lignes(page)).toHaveCount(nombre);
});
