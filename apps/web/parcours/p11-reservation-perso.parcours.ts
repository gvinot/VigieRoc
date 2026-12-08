/**
 * P11 · Réserver pour une sortie perso (phase B, section 11, validée le 07/12). Les adhérents du
 * jeu fictif (H158) : N. Girard, à jour, et P. Dumas, sans licence. A. Roux, responsable du
 * matériel, accepte la demande depuis le filtre « À accepter » de l'onglet Sorties (décision du
 * 08/12, H174) ; la sortie perso acceptée y apparaît avec son matériel réservé.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir, pastille } from './outils';

/** Étapes 1 à 3 : les dates, Louis Blanc, le lieu de la sortie et deux casques. */
async function remplirDemande(page: Page): Promise<void> {
  await page.getByLabel('Du').fill(jourIso(20));
  await page.getByLabel('Au').fill(jourIso(21));
  await page.getByRole('button', { name: 'Louis Blanc' }).click();
  await page.getByLabel('Lieu de la sortie').fill('Calanques de Marseille');
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  await quantites.getByRole('button', { name: /^Casques\s: ajouter$/ }).click();
  await quantites.getByRole('button', { name: /^Casques\s: ajouter$/ }).click();
  await expect(quantites.getByRole('status', { name: 'Casques à réserver' })).toHaveText('2');
}

test('P11 : un adhérent à jour réserve, le responsable accepte, l’adhérent voit l’acceptation', async ({
  page,
}) => {
  await demarrer(page, 'N. Girard', '/inventaire');

  // La barre de l'adhérent : Inventaire, Réserver, Scanner, Mon compte (H156).
  const barre = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(barre.getByRole('link')).toHaveText(['Inventaire', 'Réserver', 'Mon compte']);
  await expect(barre.getByRole('button', { name: 'Scanner' })).toBeVisible();
  await barre.getByRole('link', { name: 'Réserver' }).click();

  // Étapes 1 à 4 : son nom vient de son compte ; la demande part, en attente d'acceptation.
  await remplirDemande(page);
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByRole('heading', { name: 'En attente d’acceptation' })).toBeVisible();
  await expect(page.getByText('Nina Girard')).toBeVisible();
  await expect(page.getByText(/pensez à payer votre cotisation/)).toHaveCount(0);

  // Étape 5 : le responsable du matériel accepte, depuis le filtre « À accepter » de l'onglet
  // Sorties (décision du 08/12), au lieu d'emprunt qu'il choisit.
  await changerDeProfil(page, 'A. Roux');
  await ouvrir(page, '/operations/sorties');
  await expect(page.getByRole('tab', { name: /^Sorties/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: /Réservations/ })).toHaveCount(0);
  const filtre = page.getByRole('button', { name: /À accepter/ });
  await expect(filtre).toHaveText(/À accepter\s*1/);
  await filtre.click();
  await expect(filtre).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Nina Girard/ }).click();
  const lieu = page.getByRole('group', { name: "Lieu d'emprunt" });
  await expect(lieu.getByRole('button', { name: 'Louis Blanc' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();
  await expect(page.getByRole('heading', { name: 'Réservation acceptée', level: 2 })).toBeVisible();
  const email = page.getByRole('region', { name: "Email à l'adhérent" });
  await expect(email).toContainText('nina.girard@exemple.invalid');
  await expect(email).toContainText(/Lieu d'emprunt\s: Louis Blanc\./);

  // Terminer revient au filtre, vide ; dans « Toutes », la sortie perso acceptée, avec son
  // matériel réservé, comme une sortie officielle.
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page.getByText('Aucune demande à accepter.')).toBeVisible();
  await page.getByRole('button', { name: 'Toutes' }).click();
  const perso = page
    .getByRole('list', { name: 'Sorties' })
    .getByRole('listitem')
    .filter({ hasText: 'Calanques de Marseille' });
  await expect(perso).toContainText('Perso');
  await expect(perso).toContainText('Acceptée');
  await expect(perso).toContainText(/Matériel réservé\s: 2 casques/);

  // L'adhérent voit l'acceptation et le lieu d'emprunt dans Mon compte.
  await changerDeProfil(page, 'N. Girard');
  await ouvrir(page, '/compte');
  const reservations = page.getByRole('list', { name: 'Mes réservations' });
  await expect(reservations).toContainText('Acceptée');
  await expect(reservations).toContainText(/Lieu d'emprunt\s: Louis Blanc\./);
});

test('P11 : un adhérent sans licence est refusé, avec la raison', async ({ page }) => {
  await demarrer(page, 'P. Dumas', '/reserver');
  await remplirDemande(page);
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByRole('alert')).toContainText(
    /Réservation refusée\s: votre licence n’est pas enregistrée pour l’exercice/,
  );
  await expect(page.getByRole('heading', { name: 'En attente d’acceptation' })).toHaveCount(0);
});

test('P11 : un adhérent ne voit aucun nom d’emprunteur', async ({ page }) => {
  // CAS-00026 est prêté à Léa Bernard dans le jeu fictif.
  await demarrer(page, 'N. Girard', '/fiche/CAS-00026');
  await expect(pastille(page, 'Emprunté')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Bernard');
  await ouvrir(page, '/inventaire?availability=on_loan');
  await expect(page.getByRole('main')).toContainText('emprunté · retour le');
  await expect(page.getByRole('main')).not.toContainText('Bernard');
});

test('Scanner d’un adhérent : ni « En rafale », et Retour mène à l’Inventaire (H168)', async ({
  page,
}) => {
  await demarrer(page, 'N. Girard', '/scanner');
  await expect(page.getByRole('button', { name: /Saisir le code/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Mode de scan' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'En rafale' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.waitForURL((url) => url.pathname === '/inventaire');

  // Avec loan.write, rien ne change : le sélecteur est là.
  await changerDeProfil(page, 'A. Roux');
  await ouvrir(page, '/scanner');
  await expect(page.getByRole('button', { name: 'En rafale' })).toBeVisible();
});
