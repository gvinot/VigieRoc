/**
 * Réponses du club du 18/12 (branche `f1/finitions-demo`) : une sortie à remettre compte dans les
 * pastilles de nombre une semaine avant son premier jour (Q87) ; un encadrant imprime une étiquette
 * (Q93, `label.print`) ; le motif d'une acceptation partielle part dans l'email (Q105).
 *
 * Le jeu fictif, sur la période du parcours : 5 casques prêtables en perso à Louis Blanc.
 * N. Girard, adhérente à jour, demande ; A. Roux, responsable du matériel, décide ; C. Martin,
 * encadrant, prête le matériel sans accepter les demandes.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir } from './outils';

/** N. Girard demande des casques à Louis Blanc pour une sortie dans `jours` jours. */
async function demander(page: Page, jours: number, lieu: string, casques = 1): Promise<void> {
  // Après une demande envoyée, l'écran Réserver garde sa confirmation : on repart de l'Inventaire.
  await ouvrir(page, '/inventaire');
  await ouvrir(page, '/reserver');
  await page.getByLabel('Du').fill(jourIso(jours));
  await page.getByLabel('Au').fill(jourIso(jours + 1));
  await page
    .getByRole('group', { name: 'Sites de retrait' })
    .getByRole('button', { name: 'Louis Blanc' })
    .click();
  await page.getByLabel('Lieu de la sortie').fill(lieu);
  const ajouter = page
    .getByRole('list', { name: 'Quantités à réserver' })
    .getByRole('button', { name: /^Casques\s: ajouter$/ });
  for (let i = 0; i < casques; i++) await ajouter.click();
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByRole('heading', { name: 'En attente d’acceptation' })).toBeVisible();
}

/** A. Roux ouvre une demande depuis le filtre « À accepter », par le lieu de la sortie. */
async function ouvrirDemande(page: Page, lieu: string): Promise<void> {
  await ouvrir(page, '/operations/sorties');
  await page.getByRole('button', { name: /À accepter/ }).click();
  await page.getByRole('button', { name: new RegExp(lieu) }).click();
  await expect(page.getByRole('heading', { name: 'Nina Girard', level: 2 })).toBeVisible();
}

/** L'onglet Sorties d'Opérations. */
const ongletSorties = (page: Page): Locator =>
  page
    .getByRole('tablist', { name: 'Files de travail' })
    .getByRole('tab', { name: /^Sorties(, \d+ à traiter)?$/ });

/** Le nombre « à traiter » que porte le nom de l'onglet ; 0 s'il n'en porte pas. */
async function aTraiter(element: Locator): Promise<number> {
  const texte = (await element.getAttribute('aria-label')) ?? '';
  const nombre = /, (\d+) à traiter/.exec(texte);
  return nombre ? Number(nombre[1]) : 0;
}

test('Q87 : une sortie à remettre compte dans le nombre 7 jours avant, pas 8', async ({ page }) => {
  // Deux demandes : une sortie dans 7 jours, une dans 8 jours.
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, 7, 'Falaise de Saint-Jouin');
  await demander(page, 8, 'Calanques de Marseille');

  // C. Martin prête le matériel ; les demandes ne sont pas à lui d'accepter.
  await changerDeProfil(page, 'C. Martin');
  await ouvrir(page, '/operations/sorties');
  await expect(ongletSorties(page)).toBeVisible();
  const avant = await aTraiter(ongletSorties(page));

  // A. Roux accepte les deux.
  await changerDeProfil(page, 'A. Roux');
  for (const lieu of ['Falaise de Saint-Jouin', 'Calanques de Marseille']) {
    await ouvrirDemande(page, lieu);
    await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();
    await expect(
      page.getByRole('heading', { name: 'Réservation acceptée', level: 2 }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Terminer' }).click();
  }

  // Pour C. Martin, seule la sortie dans 7 jours s'ajoute au nombre.
  await changerDeProfil(page, 'C. Martin');
  await ouvrir(page, '/operations/sorties');
  await expect(ongletSorties(page)).toHaveAccessibleName(`Sorties, ${String(avant + 1)} à traiter`);
  // Les deux sont « À remettre » : la pastille d'état ne change pas.
  for (const lieu of ['Falaise de Saint-Jouin', 'Calanques de Marseille']) {
    await expect(page.getByRole('button', { name: new RegExp(lieu) })).toContainText('À remettre');
  }
});

test('Q93 : un encadrant imprime une étiquette depuis la sélection', async ({ page }) => {
  await demarrer(page, 'C. Martin', '/inventaire?q=BAU-00008');
  await page.getByRole('button', { name: 'Sélectionner' }).click();
  await page.getByRole('checkbox', { name: /^BAU-00008/ }).tap();
  await page.getByRole('button', { name: 'Imprimer les étiquettes' }).click();
  await expect(page.getByRole('img', { name: 'QR BAU-00008' })).toBeVisible();
  // L'impression du navigateur n'a pas de fenêtre dans les parcours.
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Imprimer' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'BAU-00008 noté' })).toContainText(
    'BAU-00008 noté « étiquette imprimée ». Il sera confirmé au premier scan par la caméra.',
  );
});

test('Q105 : le motif d’une acceptation partielle suit, dans l’email, ce qui n’est pas accepté', async ({
  page,
}) => {
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, 20, 'Falaise de Saint-Jouin', 3);
  await changerDeProfil(page, 'A. Roux');
  await ouvrirDemande(page, 'Falaise de Saint-Jouin');

  // Tout accepté : pas de motif.
  await expect(page.getByLabel('Motif (facultatif)')).toHaveCount(0);
  await page
    .getByRole('list', { name: 'Répartition : Casques' })
    .getByRole('button', { name: /^Casques, quantité acceptée\s: retirer$/ })
    .click();
  await page.getByLabel('Motif (facultatif)').fill('Un casque part en contrôle.');
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();

  await expect(
    page.getByRole('heading', { name: 'Réservation acceptée en partie', level: 2 }),
  ).toBeVisible();
  const email = page.getByRole('region', { name: "Email à l'adhérent" });
  await expect(email).toContainText(
    /N'est pas accepté : 1 × Casque\.\s*Motif : Un casque part en contrôle\.\s*Lieu d'emprunt : Louis Blanc\./,
  );
});
