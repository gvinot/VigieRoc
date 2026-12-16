/**
 * Décisions du 16/12 (branche `f1/retouches-reservations`) : le responsable du matériel accepte
 * une partie d'une demande (Q81), l'adhérente annule une réservation acceptée et le responsable
 * est prévenu (Q82), la recherche de l'Inventaire sans accents (Q104).
 *
 * Le jeu fictif, sur la période du parcours : 5 casques prêtables en perso à Louis Blanc.
 * N. Girard, adhérente à jour, demande ; A. Roux, responsable du matériel, décide.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir } from './outils';

/** N. Girard demande des casques à Louis Blanc et envoie sa demande. */
async function demander(page: Page, casques: number): Promise<void> {
  await demarrer(page, 'N. Girard', '/inventaire');
  await ouvrir(page, '/reserver');
  await page.getByLabel('Du').fill(jourIso(20));
  await page.getByLabel('Au').fill(jourIso(21));
  await page
    .getByRole('group', { name: 'Sites de retrait' })
    .getByRole('button', { name: 'Louis Blanc' })
    .click();
  await page.getByLabel('Lieu de la sortie').fill('Falaise de Saint-Jouin');
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  const ajouter = quantites.getByRole('button', { name: /^Casques\s: ajouter$/ });
  for (let i = 0; i < casques; i++) await ajouter.click();
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByRole('heading', { name: 'En attente d’acceptation' })).toBeVisible();
}

/** A. Roux ouvre la demande de Nina Girard depuis le filtre « À accepter ». */
async function ouvrirDemande(page: Page): Promise<void> {
  await changerDeProfil(page, 'A. Roux');
  await ouvrir(page, '/operations/sorties');
  await page.getByRole('button', { name: /À accepter/ }).click();
  await page.getByRole('button', { name: /Nina Girard/ }).click();
  await expect(page.getByRole('heading', { name: 'Nina Girard', level: 2 })).toBeVisible();
}

test('Q81 : 2 casques acceptés sur 3, l’email dit ce qui ne l’est pas', async ({ page }) => {
  await demander(page, 3);
  await ouvrirDemande(page);
  const repartition = page.getByRole('list', { name: 'Répartition : Casques' });
  const acceptes = repartition.getByRole('status', { name: 'Casques, quantité acceptée' });
  await expect(acceptes).toHaveText('3');
  // Jamais au-dessus de la demande.
  await expect(
    repartition.getByRole('button', { name: /^Casques, quantité acceptée\s: ajouter$/ }),
  ).toBeDisabled();
  await repartition
    .getByRole('button', { name: /^Casques, quantité acceptée\s: retirer$/ })
    .click();
  await expect(acceptes).toHaveText('2');
  await expect(repartition).toContainText(/Accepté\s: 2 sur 3/);
  // La répartition suit la quantité acceptée.
  await expect(repartition.getByRole('status', { name: 'Casques à Louis Blanc' })).toHaveText('2');
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();

  await expect(
    page.getByRole('heading', { name: 'Réservation acceptée en partie', level: 2 }),
  ).toBeVisible();
  await expect(page.getByText(/Non accepté\s: 1 casque\./)).toBeVisible();
  const email = page.getByRole('region', { name: "Email à l'adhérent" });
  await expect(email).toContainText('réservation acceptée en partie');
  await expect(email).toContainText('- 2 × Casque');
  await expect(email).toContainText("N'est pas accepté : 1 × Casque.");
  await expect(email).toContainText("Lieu d'emprunt : Louis Blanc.");
  await page.getByRole('button', { name: 'Terminer' }).click();

  // Mon compte montre les quantités acceptées.
  await changerDeProfil(page, 'N. Girard');
  await ouvrir(page, '/compte');
  const sorties = page.getByRole('list', { name: 'Mes sorties' });
  await expect(sorties).toContainText('Acceptée');
  await expect(sorties).toContainText('2 casques · retrait demandé à Louis Blanc');
  await expect(sorties).toContainText(/Non accepté\s: 1 casque\./);
});

test('Q82 : l’adhérente annule une réservation acceptée, l’email part au responsable', async ({
  page,
}) => {
  await demander(page, 2);
  await ouvrirDemande(page);
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();
  await expect(page.getByRole('heading', { name: 'Réservation acceptée', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Terminer' }).click();

  await changerDeProfil(page, 'N. Girard');
  await ouvrir(page, '/compte');
  await page.getByRole('link', { name: 'Voir ou annuler la réservation' }).click();
  await page.getByRole('button', { name: 'Annuler la réservation…' }).click();
  await page.getByLabel("Motif de l'annulation (facultatif)").fill('Sortie reportée');
  await page.getByRole('button', { name: 'Annuler la réservation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Réservation annulée', level: 2 })).toBeVisible();
  const email = page.getByRole('region', { name: 'Email au responsable du matériel' });
  await expect(email).toContainText('a.roux@exemple.invalid');
  await expect(email).toContainText("réservation annulée par l'adhérent");
  await expect(email).toContainText('Nina Girard a annulé sa réservation pour la sortie perso');
  await expect(email).toContainText('(Falaise de Saint-Jouin)');
  await expect(email).toContainText('- 2 × Casque');
  await expect(email).toContainText('Lieu de remise : Louis Blanc.');
  await expect(page.getByRole('region', { name: "Email à l'adhérent" })).toHaveCount(0);
});

test('Q104 : la recherche de l’Inventaire ignore les accents et la casse', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/fiche/BAU-00002');
  await page.getByRole('button', { name: "Modifier l'équipement" }).click();
  await page.getByLabel('Nom interne (facultatif)').fill('Baudrier de sécurité du mur');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'BAU-00002 est modifié' })).toBeVisible();

  await ouvrir(page, '/inventaire');
  const recherche = page.getByRole('searchbox', { name: 'Identifiant, n° de série ou nom' });
  const lignes = page.getByRole('list', { name: 'Équipements' }).getByRole('listitem');
  // « securite » trouve « sécurité », pour le nom interne…
  await recherche.fill('SECURITE DU MUR');
  await expect(lignes).toHaveCount(1);
  await expect(lignes.first()).toContainText('BAU-00002');
  await expect(lignes.first()).toContainText('Baudrier de sécurité du mur');
  // … comme pour le reste : « degaine » trouve les dégaines.
  await recherche.fill('degaine');
  await expect(lignes.first()).toContainText('DEG-');
});
