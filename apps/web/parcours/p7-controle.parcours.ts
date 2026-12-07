/**
 * P7 · Contrôler un équipement (OPS-11, OPS-07), profil C. Martin, éditeur habilité EPI. S1 : les
 * baudriers d'Aplemont au contrôle annuel échu, BAU-00011 à BAU-00016.
 */
import { expect, test, type Page } from '@playwright/test';
import { demarrer, jourAffiche, ouvrir, pastille, saisirCode } from './outils';

/** Les points de la grille : un groupe par point, nommé par son libellé. */
const points = (page: Page) =>
  page.getByRole('group').filter({ has: page.getByRole('button', { name: 'Non conforme' }) });

test('P7 : contrôle conforme avec « Tout conforme », depuis la file des contrôles', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations');
  await expect(page.getByRole('heading', { name: 'Contrôles à faire' })).toBeVisible();
  await page.getByRole('button', { name: /BAU-00012/ }).click();

  await expect(page.getByText('Étape 1 sur 2 · Grille, 0 sur 7')).toBeVisible();
  await expect(page.getByText('Recommandations EPI FFME 2009.')).toBeVisible();
  await page.getByRole('button', { name: 'Tout conforme', exact: true }).click();
  await expect(page.getByText('Étape 1 sur 2 · Grille, 7 sur 7')).toBeVisible();
  await expect(points(page).getByRole('button', { name: 'Conforme', pressed: true })).toHaveCount(
    7,
  );
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  await expect(page.getByText('Étape 2 sur 2 · État et résultat')).toBeVisible();
  await expect(page.getByLabel('Date du contrôle')).toBeVisible();
  await page.getByRole('button', { name: 'Bon', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer le contrôle' }).click();

  // Le verdict de l'API : autorisé, la prochaine échéance comptée depuis le contrôle.
  await expect(page.getByRole('heading', { name: 'Contrôle enregistré' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'BAU-00012 est de nouveau prêtable' }),
  ).toBeVisible();
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Prêtable');
  await expect(verdict).toContainText(`contrôle conforme le ${jourAffiche()}`);

  // Le contrôle est sorti de la file.
  await ouvrir(page, '/operations');
  await expect(page.getByRole('heading', { name: 'Contrôles à faire' })).toBeVisible();
  await expect(page.getByRole('button', { name: /BAU-00013/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /BAU-00012/ })).toHaveCount(0);
});

test('P7 : contrôle non conforme depuis le scan : l’équipement est immobilisé', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations');
  await page.getByRole('button', { name: 'Scanner pour contrôler' }).click();
  await saisirCode(page, 'BAU-00013', 'Contrôler');

  await expect(page.getByText('Étape 1 sur 2 · Grille, 0 sur 7')).toBeVisible();
  const premier = points(page).first();
  // Le libellé du point, que l'écran reprend dans son message et dans l'anomalie.
  const libelle = await premier.evaluate((groupe) =>
    (groupe.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' '),
  );
  expect(libelle).not.toBe('');
  await premier.getByRole('button', { name: 'Non conforme' }).click();
  // « Tout conforme » ne coche que les points sans réponse (P7, modifiée le 05/12).
  await page.getByRole('button', { name: 'Tout conforme · 6 points sans réponse' }).click();
  await expect(premier.getByRole('button', { name: 'Non conforme' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // Avant l'enregistrement, l'écran annonce ce que l'API fera.
  const annonce = page.locator('.ep-message').filter({ hasText: 'Contrôle non conforme' });
  await expect(annonce).toContainText(libelle);
  await expect(annonce).toContainText(
    "À l'enregistrement, BAU-00013 passe Immobilisé et une anomalie est ouverte.",
  );
  // Q69, répondue le 07/12 : « Bon » reste possible tant que le contrôle n'ouvre pas un dégât
  // constaté ; la nature de l'anomalie se choisit avec la gravité (Q39, H23).
  const etat = page.getByRole('group', { name: 'État physique' });
  await expect(etat.getByRole('button', { name: 'Bon' })).toHaveCount(1);
  await page
    .getByRole('group', { name: "Nature de l'anomalie" })
    .getByRole('button', { name: 'Dégât constaté' })
    .click();
  // Un dégât constaté, hors mise en service : Usé, Endommagé ou Hors d'usage, ni « Bon » ni « Neuf ».
  await expect(etat.getByRole('button')).toHaveText(['Usé', 'Endommagé', "Hors d'usage"]);
  await etat.getByRole('button', { name: 'Endommagé' }).click();
  await page
    .getByRole('group', { name: "Gravité de l'anomalie" })
    .getByRole('button', { name: 'Majeure' })
    .click();
  await page.getByLabel('Observations (facultatif)').fill('Sangle de cuisse entaillée sur 1 cm.');
  await page.getByRole('button', { name: 'Enregistrer et immobiliser' }).click();

  await expect(page.getByRole('heading', { name: 'Contrôle enregistré' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'BAU-00013 est immobilisé' })).toBeVisible();
  await expect(page.getByText('Anomalie ouverte · Majeure')).toBeVisible();
  await expect(page.getByRole('main')).toContainText(libelle);
  await expect(page.getByRole('main')).toContainText('Sangle de cuisse entaillée sur 1 cm.');

  await ouvrir(page, '/fiche/BAU-00013');
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Immobilisé');
  await expect(verdict.getByRole('definition')).toHaveText(['Non', 'Non']);
  await expect(pastille(page, 'Immobilisé')).toBeVisible();
  await expect(page.getByRole('button', { name: "Traiter l'anomalie" })).toBeVisible();
});
