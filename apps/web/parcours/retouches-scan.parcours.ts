/**
 * Retouches du scan, décisions du 07/12 : l'application s'ouvre sur l'Accueil ; sans consigne sous
 * le viseur, le cadre et les boutons tiennent dans l'écran de 390 × 844, sur chaque écran de scan,
 * en rafale compris ; la barre des voisins garde son centre au centre de l'écran.
 *
 * Chromium simule ici une caméra ([HYPOTHÈSE H155]) : la caméra tourne comme sur un téléphone,
 * sans aucune consigne sous le viseur. Sans elle, l'écran dirait « Caméra indisponible ».
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { charger, demarrer, saisirCode } from './outils';

test.use({
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

/** Ce qui doit rester entier à l'écran : dans la fenêtre, et dans le viseur qui ne défile pas. */
async function entierDansLeViseur(page: Page, element: Locator, nom: string): Promise<void> {
  const fenetre = page.viewportSize() ?? { width: 390, height: 844 };
  const viseur = await page.locator('.viseur').boundingBox();
  const boite = await element.boundingBox();
  expect(viseur, 'le viseur').not.toBeNull();
  expect(boite, nom).not.toBeNull();
  if (!viseur || !boite) return;
  const haut = Math.max(0, viseur.y);
  const bas = Math.min(fenetre.height, viseur.y + viseur.height);
  expect(boite.y, `${nom} : le haut est dans l'écran`).toBeGreaterThanOrEqual(haut - 0.5);
  expect(boite.y + boite.height, `${nom} : le bas est dans l'écran`).toBeLessThanOrEqual(bas + 0.5);
  expect(boite.x, `${nom} : à gauche`).toBeGreaterThanOrEqual(-0.5);
  expect(boite.x + boite.width, `${nom} : à droite`).toBeLessThanOrEqual(fenetre.width + 0.5);
}

/** Le cadre de visée et chaque bouton sous le viseur, entiers ; aucune consigne. */
async function viseurEntier(page: Page): Promise<void> {
  // La caméra simulée tourne : la ligne d'état ne dit rien.
  await expect(page.locator('.viseur__texte')).toBeHidden();
  await expect(page.getByText(/Visez l'étiquette|Éloignez un peu|Caméra indisponible/)).toHaveCount(
    0,
  );
  await entierDansLeViseur(page, page.locator('.viseur__cadre'), 'le cadre de visée');
  const boutons = page.locator('.viseur__bas').getByRole('button');
  const n = await boutons.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i += 1) {
    const bouton = boutons.nth(i);
    await entierDansLeViseur(page, bouton, `« ${(await bouton.innerText()).trim()} »`);
  }
}

test('Écran d’ouverture : l’Accueil ; le scanner reste au centre de la barre du bas', async ({
  page,
}) => {
  await charger(page, '/');
  await expect(page).toHaveURL(/\/accueil$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accueil');
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: 'Scanner' })
    .click();
  await expect(page).toHaveURL(/\/scanner$/);
  await viseurEntier(page);
});

test('Le viseur tient dans l’écran : retour en rafale (P6)', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/retour');
  await saisirCode(page, 'CAS-00026', 'Ajouter au retour');
  await expect(page.getByRole('button', { name: 'Voir le retour (1)' })).toBeVisible();
  await viseurEntier(page);
  // Un refus, plus long, après un scan accepté.
  await saisirCode(page, 'BAU-00001', 'Ajouter au retour');
  await expect(page.getByRole('alert')).toContainText('BAU-00001 refusé');
  await page
    .getByRole('dialog', { name: 'Saisir le code' })
    .getByRole('button', { name: 'Annuler' })
    .click();
  await viseurEntier(page);
});

test('Le viseur tient dans l’écran : prêt perso en rafale (P5)', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/equipement/BAU-00004/pret');
  await page.getByRole('button', { name: /Scanner un autre équipement/ }).click();
  await saisirCode(page, 'BAU-00230', 'Ajouter au prêt');
  await expect(page.getByRole('alert')).toContainText('BAU-00230 refusé');
  await expect(page.getByRole('button', { name: 'Voir le prêt (2)' })).toBeVisible();
  await viseurEntier(page);
});

test('Le viseur tient dans l’écran : remise d’une sortie officielle en rafale (P4)', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/operations/sorties');
  await page
    .getByRole('button', { name: /Sortie falaise/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remettre le matériel' }).click();
  await saisirCode(page, 'COR-00035', 'Ajouter à la remise');
  await expect(page.getByText('COR-00035 · Prêtable')).toBeVisible();
  await viseurEntier(page);
  // S5 : le refus, avec les dégaines qui restent sur le site.
  await saisirCode(page, 'DEG-00059', 'Ajouter à la remise');
  await expect(page.getByRole('alert')).toContainText('DEG-00059 refusé');
  await page
    .getByRole('dialog', { name: 'Saisir le code' })
    .getByRole('button', { name: 'Annuler' })
    .click();
  await viseurEntier(page);
});

/** Quinze équipements prêtables à Aplemont, de neuf types : l'avancement a une ligne par type. */
const QUINZE = [
  'COR-00035',
  'COR-00036',
  'DEG-00047',
  'DEG-00051',
  'BAU-00008',
  'BAU-00009',
  'BAU-00010',
  'CAS-00030',
  'CAS-00031',
  'CAS-00032',
  'LON-00243',
  'CDL-00244',
  'DES-00247',
  'FRE-00249',
  'MVR-00251',
];

test('Audit du 12/12 : remise de 15 équipements, « Terminer les scans » reste entier en bas', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/operations/sorties');
  await page
    .getByRole('button', { name: /Sortie falaise/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remettre le matériel' }).click();
  for (const code of QUINZE) {
    await saisirCode(page, code, 'Ajouter à la remise');
    await expect(page.getByText(`${code} · Prêtable`)).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: /^Matériel remis · 4 sur 30/ })).toBeAttached();
  // La liste défile au-dessus du bouton, qui reste entier dans l'écran de 390 × 844.
  const liste = page.getByRole('region', { name: 'Avancement de la remise' });
  const defile = await liste.evaluate((e) => e.scrollHeight > e.clientHeight);
  expect(defile, 'la liste du matériel remis défile').toBe(true);
  const terminer = page.getByRole('button', { name: 'Terminer les scans' });
  await expect(terminer).toBeVisible();
  await entierDansLeViseur(page, terminer, '« Terminer les scans »');
  await viseurEntier(page);

  // Le récapitulatif : « Continuer la remise » revient au scan sans rien perdre.
  await terminer.click();
  await expect(
    page.getByRole('button', { name: 'Valider la remise de 15 équipements' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continuer la remise' }).click();
  await expect(terminer).toBeVisible();
  await terminer.click();
  await expect(
    page.getByRole('button', { name: 'Valider la remise de 15 équipements' }),
  ).toBeVisible();
});

/** Le centre de la barre des voisins, et celui de l'écran, en pixels. */
async function ecartAuCentre(page: Page): Promise<number> {
  const centre = page.locator('.ep-voisins > :nth-child(2)');
  const boite = await centre.boundingBox();
  const fenetre = page.viewportSize() ?? { width: 390, height: 844 };
  expect(boite).not.toBeNull();
  return Math.abs((boite?.x ?? 0) + (boite?.width ?? 0) / 2 - fenetre.width / 2);
}

test('Voisins : « Non scannée » reste au centre de l’écran, quels que soient les codes', async ({
  page,
}) => {
  await demarrer(page, 'J. Durand', '/inventaire');
  await page.getByRole('searchbox', { name: 'Identifiant, n° de série ou nom' }).fill('RAQ-');
  const lignes = page.getByRole('list', { name: 'Équipements' }).getByRole('link');
  // La première de la liste : « Premier » à gauche, un code à droite.
  await lignes.first().click();
  await expect(page.getByText('Non scannée')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Premier/ })).toBeVisible();
  expect(await ecartAuCentre(page)).toBeLessThanOrEqual(1);
  // La suivante : un code de chaque côté.
  await page.getByRole('button', { name: /unité suivante$/ }).click();
  await expect(page.getByRole('button', { name: /unité précédente$/ })).toBeVisible();
  await expect(page.getByText('Non scannée')).toBeVisible();
  expect(await ecartAuCentre(page)).toBeLessThanOrEqual(1);
});
