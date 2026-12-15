/**
 * Décisions du 12/12 (phase B, fin de la section 11) : réserver sur plusieurs sites, une demande
 * au-delà du disponible (Q71), une demande qui occupe le stock et la priorité d'une sortie
 * officielle (Q72), l'annulation par l'adhérent (Q73) ; et la clôture d'une anomalie qui laisse
 * l'équipement en service (Q80, proposition du 15/12).
 *
 * Le jeu fictif, sur la période du parcours : 4 casques prêtables en perso à Aplemont, 5 à Louis
 * Blanc. N. Girard, adhérente à jour, demande ; A. Roux, responsable du matériel, décide ;
 * C. Martin, habilité EPI, clôt l'anomalie mineure de BAU-00019.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir } from './outils';

/** Étapes 1 à 3 de Réserver : les dates, les sites cochés, le lieu, des casques. */
async function demander(page: Page, sites: readonly string[], casques: number): Promise<void> {
  await ouvrir(page, '/reserver');
  await page.getByLabel('Du').fill(jourIso(20));
  await page.getByLabel('Au').fill(jourIso(21));
  const choix = page.getByRole('group', { name: 'Sites de retrait' });
  for (const site of sites) await choix.getByRole('button', { name: site }).click();
  await page.getByLabel('Lieu de la sortie').fill('Falaise de Saint-Jouin');
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  const ajouter = quantites.getByRole('button', { name: /^Casques\s: ajouter$/ });
  for (let i = 0; i < casques; i++) await ajouter.click();
  await expect(quantites.getByRole('status', { name: 'Casques à réserver' })).toHaveText(
    String(casques),
  );
}

async function envoyer(page: Page): Promise<void> {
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

test('12/12 : une demande sur deux sites, acceptée avec sa répartition par site', async ({
  page,
}) => {
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, ['Aplemont', 'Louis Blanc'], 6);
  // Le disponible est la somme sur les sites cochés : 4 + 5, assez pour six casques.
  await expect(
    page
      .getByRole('list', { name: 'Quantités à réserver' })
      .getByRole('listitem')
      .filter({ hasText: 'Casques' }),
  ).toContainText('9 disponibles');
  await expect(page.getByText(/Le stock disponible ne suffit pas/)).toHaveCount(0);
  await envoyer(page);

  await ouvrirDemande(page);
  await expect(page.getByText('Aplemont, Louis Blanc')).toBeVisible();
  // Le responsable choisit le lieu de remise : la répartition se préremplit, ce lieu d'abord.
  await page
    .getByRole('group', { name: "Lieu d'emprunt" })
    .getByRole('button', { name: 'Louis Blanc' })
    .click();
  const repartition = page.getByRole('list', { name: 'Répartition : Casques' });
  await expect(repartition.getByRole('status', { name: 'Casques à Louis Blanc' })).toHaveText('5');
  await expect(repartition.getByRole('status', { name: 'Casques à Aplemont' })).toHaveText('1');
  // Il la modifie : un casque de plus d'Aplemont.
  await repartition.getByRole('button', { name: /^Casques à Louis Blanc\s: retirer$/ }).click();
  await expect(repartition).toContainText(/Réparti\s: 5 sur 6/);
  await repartition.getByRole('button', { name: /^Casques à Aplemont\s: ajouter$/ }).click();
  await expect(repartition.getByRole('status', { name: 'Casques à Aplemont' })).toHaveText('2');
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();
  await expect(page.getByRole('heading', { name: 'Réservation acceptée', level: 2 })).toBeVisible();
  const deplacer = /À déplacer avant la remise\s: 2 casques d'Aplemont vers Louis Blanc\./;
  await expect(page.getByText(deplacer)).toBeVisible();

  // Sur la fiche de la sortie perso, le même déplacement.
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByRole('button', { name: 'Toutes' }).click();
  await page
    .getByRole('list', { name: 'Sorties' })
    .getByRole('listitem')
    .filter({ hasText: 'Falaise de Saint-Jouin' })
    .getByRole('button')
    .click();
  await expect(
    page.getByRole('heading', { name: 'Falaise de Saint-Jouin', level: 2 }),
  ).toBeVisible();
  await expect(page.getByText(deplacer)).toBeVisible();
});

test('Q71 : une demande au-delà du disponible part, avec un avertissement', async ({ page }) => {
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, ['Louis Blanc'], 6);
  await expect(page.getByText(/5 disponibles\s: il en manque 1/)).toBeVisible();
  await expect(
    page.getByText('Le stock disponible ne suffit pas ; le responsable du matériel décidera.'),
  ).toBeVisible();
  await envoyer(page);

  // Le responsable du matériel voit l'écart sur la demande.
  await ouvrirDemande(page);
  await expect(page.getByText(/Stock insuffisant\s: il manque 1 casque\./)).toBeVisible();
});

test('Q72 : une sortie officielle prend du stock à une demande en attente', async ({ page }) => {
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, ['Louis Blanc'], 5);
  await expect(page.getByText(/Le stock disponible ne suffit pas/)).toHaveCount(0);
  await envoyer(page);

  // La demande occupe le stock : un autre adhérent ne voit plus de casque à Louis Blanc.
  await changerDeProfil(page, 'S. Vidal');
  await demander(page, ['Louis Blanc'], 0);
  await expect(
    page
      .getByRole('list', { name: 'Quantités à réserver' })
      .getByRole('listitem')
      .filter({ hasText: 'Casques' }),
  ).toContainText('0 disponible');

  // Une sortie officielle sur la même période, deux casques à Louis Blanc : elle est prioritaire.
  await changerDeProfil(page, 'A. Roux');
  await ouvrir(page, '/operations/sorties');
  await page.getByRole('button', { name: 'Nouvelle sortie' }).click();
  await expect(page.getByRole('checkbox', { name: /Sortie officielle/ })).toBeChecked();
  await page.getByLabel('Nom de la sortie', { exact: true }).fill('Sortie école');
  await page.getByLabel('Du', { exact: true }).fill(jourIso(20));
  await page.getByLabel('Au', { exact: true }).fill(jourIso(21));
  await page.getByLabel('Lieu', { exact: true }).fill('Falaise école');
  await page.getByLabel('Responsable de sortie').selectOption({ label: 'Claire Fournier' });
  await page.getByRole('switch', { name: 'Validée par le président' }).click();
  await page.getByLabel('Par', { exact: true }).fill('M. Garnier');
  await page.getByLabel('Le', { exact: true }).fill(jourIso(-1));
  await page.getByRole('button', { name: 'Continuer : réserver le matériel' }).click();
  await page
    .getByRole('group', { name: 'Site' })
    .getByRole('button', { name: 'Louis Blanc' })
    .click();
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  const ajouter = quantites.getByRole('button', { name: /^Casques.*ajouter/ });
  await ajouter.click();
  await ajouter.click();
  await expect(quantites).not.toContainText('il en manque');
  await page.getByRole('button', { name: 'Réserver 2 équipements' }).click();
  await expect(page.getByRole('heading', { name: 'Sortie école, matériel réservé' })).toBeVisible();

  // La demande de Nina Girard affiche « Stock insuffisant » au responsable du matériel.
  await ouvrir(page, '/operations/sorties');
  await page.getByRole('button', { name: /À accepter/ }).click();
  await expect(
    page.getByRole('list', { name: 'Sorties' }).getByRole('listitem').filter({
      hasText: 'Nina Girard',
    }),
  ).toContainText(/Stock insuffisant\s: il manque 2 casques\./);
  await page.getByRole('button', { name: /Nina Girard/ }).click();
  await expect(page.getByText(/Stock insuffisant\s: il manque 2 casques\./)).toBeVisible();
});

test('Q73 : l’adhérente annule sa demande, le stock est libéré', async ({ page }) => {
  await demarrer(page, 'N. Girard', '/inventaire');
  await demander(page, ['Louis Blanc'], 5);
  await envoyer(page);

  await ouvrir(page, '/compte');
  await page.getByRole('link', { name: 'Voir ou annuler la réservation' }).click();
  await expect(
    page.getByRole('heading', { name: 'Falaise de Saint-Jouin', level: 2 }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Annuler la demande…' }).click();
  // Le motif est facultatif pour l'adhérente ; elle peut encore garder sa demande.
  await expect(page.getByLabel("Motif de l'annulation (facultatif)")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Garder la demande' })).toBeVisible();
  await page.getByRole('button', { name: 'Annuler la demande', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Réservation annulée', level: 2 })).toBeVisible();
  await expect(page.getByRole('region', { name: "Email à l'adhérent" })).toHaveCount(0);
  await page.getByRole('button', { name: 'Terminer' }).click();

  await ouvrir(page, '/compte');
  const reservations = page.getByRole('list', { name: 'Mes réservations' });
  await expect(reservations).toContainText('Annulée');
  await expect(reservations).toContainText('Annulée par N. Girard.');
  await expect(
    reservations.getByRole('link', { name: 'Voir ou annuler la réservation' }),
  ).toHaveCount(0);

  // Les cinq casques redeviennent disponibles.
  await demander(page, ['Louis Blanc'], 0);
  await expect(
    page
      .getByRole('list', { name: 'Quantités à réserver' })
      .getByRole('listitem')
      .filter({ hasText: 'Casques' }),
  ).toContainText('5 disponibles');
});

test('Q80 : clore une anomalie mineure, l’équipement reste en service', async ({ page }) => {
  await demarrer(page, 'C. Martin', '/operations/anomalies');
  await page
    .getByRole('list', { name: 'Anomalies ouvertes' })
    .getByRole('button', { name: /^BAU-00019 / })
    .click();
  await expect(page.getByRole('radiogroup', { name: 'Que faire de BAU-00019 ?' })).toBeVisible();
  await page.getByRole('radio', { name: /^Clore, reste en service/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Clore, reste en service' })).toBeVisible();
  await page.getByRole('button', { name: 'Clore l’anomalie' }).click();
  await expect(page.getByText('Saisissez le motif de la clôture.')).toBeVisible();
  await page
    .getByLabel('Motif de la clôture (obligatoire)')
    .fill('Usure normale de la sangle, contrôlée : rien à faire.');
  await page.getByRole('button', { name: 'Clore l’anomalie' }).click();
  await expect(
    page.getByRole('heading', { name: 'Anomalie close, BAU-00019 reste en service' }),
  ).toBeVisible();

  // L'anomalie a quitté la file.
  await ouvrir(page, '/operations/anomalies');
  await expect(
    page.getByRole('list', { name: 'Anomalies ouvertes' }).getByRole('button', {
      name: /^BAU-00019 /,
    }),
  ).toHaveCount(0);
});
