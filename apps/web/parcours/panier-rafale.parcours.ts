/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») : le scanner en rafale remplit le panier, gardé par l'API ; les
 * actions groupées en partent, un équipement après l'autre, et les refusés y restent ; contrôler
 * en file, jamais en groupe. Profil A. Roux, responsable du matériel habilité EPI.
 *
 * Jeu fictif : BAU-00008 à BAU-00010, baudriers d'Aplemont prêtables ; DEG-00059, ensemble
 * d'Aplemont (Coffre) ; RAQ-00213, emprunté ; BAU-00011 à BAU-00013, contrôle annuel échu (S1).
 */
import { expect, test, type Page } from '@playwright/test';
import { charger, demarrer, jourIso, ouvrir, saisirCode } from './outils';

/** Le scanner en rafale : chaque code entre au panier, le compteur suit. */
async function rafale(page: Page, codes: readonly string[]): Promise<void> {
  await ouvrir(page, '/scanner');
  await page.getByRole('button', { name: 'En rafale' }).click();
  await expect(page.getByRole('button', { name: 'En rafale', pressed: true })).toBeVisible();
  for (const [i, code] of codes.entries()) {
    await saisirCode(page, code, 'Ajouter au panier');
    const n = i + 1;
    await expect(
      page.getByText(`${String(n)} équipement${n > 1 ? 's' : ''} dans le panier`, { exact: true }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: `Voir le panier (${String(codes.length)})` }).click();
  await expect(page).toHaveURL(/\/panier$/);
}

/** La liste du panier, nommée par son nombre (« 5 équipements »). */
const panier = (page: Page, n: number) =>
  page.getByRole('list', { name: `${String(n)} équipement${n > 1 ? 's' : ''}`, exact: true });

/** Les codes de la liste du panier, dans son ordre. */
async function codesDuPanier(page: Page, n: number): Promise<string[]> {
  const liens = panier(page, n).getByRole('link');
  await expect(liens).toHaveCount(n);
  return (await liens.allTextContents()).map((t) => t.slice(0, 9));
}

/** Un contrôle conforme, de la grille à « Contrôle enregistré ». */
async function controleConforme(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Tout conforme', exact: true }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Bon', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer le contrôle' }).click();
  await expect(page.getByRole('heading', { name: 'Contrôle enregistré' })).toBeVisible();
}

const CINQ = ['BAU-00008', 'BAU-00009', 'BAU-00010', 'DEG-00059', 'RAQ-00213'] as const;

test('12/12 : une rafale de 5 scans remplit le panier, retrouvé après rechargement', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/accueil');
  // Panier vide : pas d'icône dans l'en-tête.
  await expect(page.getByRole('link', { name: /^Panier/ })).toHaveCount(0);

  await rafale(page, CINQ);
  expect(await codesDuPanier(page, 5)).toEqual([...CINQ]);
  // Chaque équipement garde son verdict.
  await expect(
    panier(page, 5).getByRole('listitem').filter({ hasText: 'RAQ-00213' }),
  ).toContainText('Utilisable');

  // Gardé côté serveur : la page rechargée retrouve le panier, et l'icône son nombre.
  await charger(page, '/accueil');
  await expect(page.getByRole('link', { name: 'Panier, 5 équipements' })).toBeVisible();
  await page.getByRole('link', { name: 'Panier, 5 équipements' }).click();
  expect(await codesDuPanier(page, 5)).toEqual([...CINQ]);
});

test('12/12 : un mouvement groupé ; l’équipement refusé reste dans le panier', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  await rafale(page, CINQ);
  await page.getByRole('button', { name: 'Déplacer' }).click();
  await page.getByLabel('Site').selectOption({ label: 'Louis Blanc' });
  await page.getByRole('button', { name: 'Déplacer 5 équipements' }).click();

  await expect(page.getByRole('heading', { name: 'Mouvement enregistré' })).toBeVisible();
  const refus = page.getByRole('alert');
  await expect(refus).toContainText('RAQ-00213 refusé, resté dans le panier');
  await expect(refus).toContainText('emprunté');

  await page.getByRole('button', { name: 'Retour au panier' }).click();
  expect(await codesDuPanier(page, 1)).toEqual(['RAQ-00213']);
  // Le déplacé est à son nouveau lieu, sur sa fiche.
  await ouvrir(page, '/fiche/BAU-00008');
  await expect(page.getByRole('region', { name: 'Verdict' })).toBeVisible();
  await expect(page.getByText('Louis Blanc').first()).toBeVisible();
});

test('12/12 : un prêt depuis le panier ; le refusé y reste', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  await rafale(page, ['BAU-00008', 'RAQ-00213']);
  await page.getByRole('button', { name: 'Prêter' }).click();

  // Chaque équipement avec son verdict pour un prêt perso.
  await expect(page.getByText('Étape 1 sur 3 · Matériel')).toBeVisible();
  await expect(
    page.getByText('RAQ-00213 ne sera pas prêté. Il reste dans le panier.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continuer avec 1 équipement' }).click();
  await page.getByLabel('Adhérent').fill('Perrin');
  await page.getByRole('radio', { name: /Thomas Perrin/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Date de retour').fill(jourIso(7));
  await page.getByRole('button', { name: "Valider l'emprunt" }).click();
  await expect(page.getByText('1 équipement prêté à Thomas Perrin')).toBeVisible();

  await ouvrir(page, '/panier');
  expect(await codesDuPanier(page, 1)).toEqual(['RAQ-00213']);
});

test('12/12 : une file de contrôle de 3 fiches, interrompue puis reprise', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  await rafale(page, ['BAU-00011', 'BAU-00012', 'BAU-00013']);

  await page.getByRole('button', { name: 'Contrôler' }).click();
  await expect(page.getByText('Contrôle 1 sur 3')).toBeVisible();
  await expect(page).toHaveURL(/\/equipement\/BAU-00011\/controle$/);
  await controleConforme(page);
  await page.getByRole('button', { name: 'Contrôle suivant · 2 restants' }).click();
  await expect(page.getByText('Contrôle 2 sur 3')).toBeVisible();

  // On s'arrête : ce qui reste à contrôler reste dans le panier.
  await page.getByRole('button', { name: 'Retour' }).click();
  expect(await codesDuPanier(page, 2)).toEqual(['BAU-00012', 'BAU-00013']);

  // On reprend : BAU-00012 est passé, BAU-00013 contrôlé.
  await page.getByRole('button', { name: 'Contrôler' }).click();
  await expect(page.getByText('Contrôle 1 sur 2')).toBeVisible();
  await page.getByRole('button', { name: 'Passer' }).click();
  await expect(page.getByText('Contrôle 2 sur 2')).toBeVisible();
  await expect(page).toHaveURL(/\/equipement\/BAU-00013\/controle$/);
  await controleConforme(page);
  await page.getByRole('button', { name: 'Retour au panier' }).click();
  expect(await codesDuPanier(page, 1)).toEqual(['BAU-00012']);
});
