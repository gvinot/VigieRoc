/**
 * Décisions de Guillaume du 16/12 : le panier devient le sac ; la section Prêts de l'Accueil ;
 * l'écran du sac ; l'appui long qui ouvre la sélection, dans l'Inventaire et dans le sac. Au
 * format d'un téléphone de 390 × 844, au doigt (événements tactiles de Chromium).
 *
 * Jeu fictif : BAU-00008 à BAU-00010, baudriers d'Aplemont prêtables.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { demarrer } from './outils';

/**
 * Un doigt posé au milieu de `cible`, qui glisse de `glisser` px vers le haut s'il le faut, tenu
 * 700 ms puis levé : comme sur un téléphone, par le protocole de Chromium.
 */
async function appui(page: Page, cible: Locator, glisser = 0): Promise<void> {
  const boite = await cible.boundingBox();
  if (!boite) throw new Error('Ligne invisible');
  const x = boite.x + boite.width / 2;
  const y = boite.y + boite.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let pas = 1; pas <= 4 && glisser > 0; pas++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - (glisser * pas) / 4 }],
    });
  }
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** La ligne d'un équipement, dans une liste. */
const ligne = (liste: Locator, code: string) =>
  liste.getByRole('link').filter({ hasText: new RegExp(`^${code}`) });
const caseDe = (page: Page, code: string) =>
  page.getByRole('checkbox', { name: new RegExp(`^${code}`) });

test('16/12 : dans l’Inventaire, l’appui long ouvre la sélection, cette ligne cochée', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire?q=BAU-000');
  const liste = page.getByRole('list', { name: 'Équipements' });
  await appui(page, ligne(liste, 'BAU-00008'));

  await expect(page.getByRole('heading', { name: '1 sélectionné' })).toBeVisible();
  // Le doigt levé n'a pas ouvert la fiche, ni décoché la ligne.
  await expect(page).toHaveURL(/\/inventaire\?/);
  await expect(caseDe(page, 'BAU-00008')).toBeChecked();
  // Ensuite, un toucher coche ou décoche.
  await caseDe(page, 'BAU-00009').tap();
  await expect(caseDe(page, 'BAU-00009')).toBeChecked();
  await expect(page.getByRole('heading', { name: '2 sélectionnés' })).toBeVisible();
  await caseDe(page, 'BAU-00009').tap();
  await expect(caseDe(page, 'BAU-00009')).not.toBeChecked();
  // La sélection garde ses actions.
  await expect(page.getByRole('button', { name: 'Ajouter au sac' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Contrôler 1' })).toBeVisible();
});

test('16/12 : un doigt qui défile n’ouvre pas la sélection', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/inventaire');
  const liste = page.getByRole('list', { name: 'Équipements' });
  await appui(page, liste.getByRole('link').nth(3), 60);
  await expect(page.getByRole('heading', { name: 'Inventaire' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /sélectionné/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('16/12 : dans le sac, une action groupée sur une partie seulement', async ({ page }) => {
  // Trois baudriers entrent au sac par la sélection de l'Inventaire.
  await demarrer(page, 'A. Roux', '/inventaire?q=BAU-000');
  const liste = page.getByRole('list', { name: 'Équipements' });
  await appui(page, ligne(liste, 'BAU-00008'));
  await caseDe(page, 'BAU-00009').tap();
  await caseDe(page, 'BAU-00010').tap();
  await page.getByRole('button', { name: 'Ajouter au sac' }).click();
  await expect(page.getByText('3 équipements ajoutés au sac.')).toBeVisible();

  await page.getByRole('link', { name: 'Sac, 3 équipements' }).click();
  await expect(page.getByRole('heading', { name: 'Sac' })).toBeVisible();
  const sac = page.getByRole('list', { name: '3 équipements' });
  // Le retrait de chaque ligne garde son nom, sur une cible de 44 px.
  const retrait = await page
    .getByRole('button', { name: 'Retirer BAU-00010 du sac' })
    .boundingBox();
  expect(retrait?.height).toBeGreaterThanOrEqual(44);
  expect(retrait?.width).toBeGreaterThanOrEqual(44);

  await appui(page, ligne(sac, 'BAU-00008'));
  await expect(page.getByRole('heading', { name: '1 sélectionné' })).toBeVisible();
  await expect(caseDe(page, 'BAU-00008')).toBeChecked();
  await caseDe(page, 'BAU-00009').tap();
  await expect(page.getByRole('button', { name: 'Retirer la sélection' })).toBeVisible();
  await page.getByRole('button', { name: 'Déplacer 2', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Déplacer' })).toBeVisible();
  await page.getByLabel('Site').selectOption({ label: 'Louis Blanc' });
  await page.getByRole('button', { name: 'Déplacer 2 équipements' }).click();
  await expect(page.getByRole('heading', { name: 'Mouvement enregistré' })).toBeVisible();
  await expect(page.getByText('2 équipements déplacés vers Louis Blanc')).toBeVisible();
  await page.getByRole('button', { name: 'Retour au sac' }).click();

  // BAU-00010, pas sélectionné, reste seul au sac.
  const reste = page.getByRole('list', { name: '1 équipement', exact: true });
  await expect(reste.getByRole('link')).toHaveCount(1);
  await expect(ligne(reste, 'BAU-00010')).toBeVisible();
});

test('16/12 : la section Prêts de l’Accueil à 390 × 844', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  const carte = page.getByRole('group', { name: 'Empruntés' });
  const parSortie = page.getByRole('link', { name: /^Empruntés, \d+, par sortie$/ });
  const parEmprunteur = page.getByRole('link', { name: /^Empruntés, \d+, par emprunteur$/ });
  await expect(parEmprunteur).toBeVisible();

  const boiteCarte = await carte.boundingBox();
  const section = await page.getByRole('region', { name: 'Prêts' }).boundingBox();
  if (!boiteCarte || !section) throw new Error('Section Prêts invisible');
  // Sur toute la largeur de la section.
  expect(Math.abs(boiteCarte.width - section.width)).toBeLessThanOrEqual(1);

  // Les deux chevrons ont le même bord droit, dans la carte.
  const bords: number[] = [];
  for (const partie of [parSortie, parEmprunteur]) {
    const boite = await partie.boundingBox();
    const chevron = await partie.locator('svg').boundingBox();
    if (!boite || !chevron) throw new Error('Partie invisible');
    expect(boite.height).toBeGreaterThanOrEqual(44);
    expect(boite.x).toBeGreaterThanOrEqual(boiteCarte.x);
    expect(chevron.x + chevron.width).toBeLessThanOrEqual(boiteCarte.x + boiteCarte.width - 8);
    bords.push(chevron.x + chevron.width);
  }
  expect(Math.abs((bords[0] ?? 0) - (bords[1] ?? 0))).toBeLessThanOrEqual(0.5);
  // À droite du nombre et du libellé, sur la même rangée.
  const libelle = await carte.getByText('Empruntés', { exact: true }).boundingBox();
  if (!libelle) throw new Error('Libellé invisible');
  for (const partie of [parSortie, parEmprunteur]) {
    const boite = await partie.boundingBox();
    expect(boite?.x ?? 0).toBeGreaterThan(libelle.x + libelle.width);
  }
  // L'une sous l'autre.
  const [a, b] = [await parSortie.boundingBox(), await parEmprunteur.boundingBox()];
  expect((b?.y ?? 0) >= (a?.y ?? 0) + (a?.height ?? 0) - 1).toBe(true);

  // En dessous, « Prêtables » et « Réservés » côte à côte, chacune de sa hauteur.
  const pretables = await page.getByRole('link', { name: /^\d+ Prêtables/ }).boundingBox();
  const reserves = await page.getByRole('link', { name: /^\d+ Réservés/ }).boundingBox();
  if (!pretables || !reserves) throw new Error('Tuiles invisibles');
  expect(pretables.y).toBeGreaterThanOrEqual(boiteCarte.y + boiteCarte.height);
  expect(Math.abs(pretables.y - reserves.y)).toBeLessThanOrEqual(1);
  expect(reserves.x).toBeGreaterThan(pretables.x + pretables.width - 1);

  // Sans borrower.read, une seule partie, dans la carte.
  await demarrer(page, 'J. Durand', '/accueil');
  const seule = page.getByRole('link', { name: /^Empruntés, \d+, par sortie$/ });
  await expect(seule).toBeVisible();
  await expect(page.getByRole('link', { name: /par emprunteur$/ })).toHaveCount(0);
  const boiteSeule = await seule.boundingBox();
  const chevronSeul = await seule.locator('.tuile__partie svg').boundingBox();
  if (!boiteSeule || !chevronSeul) throw new Error('Carte invisible');
  expect(chevronSeul.x + chevronSeul.width).toBeLessThanOrEqual(
    boiteSeule.x + boiteSeule.width - 8,
  );
});
