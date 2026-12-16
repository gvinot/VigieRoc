/**
 * Décisions de Guillaume du 16/12 (branche `f1/retouches-creation`), profil A. Roux, responsable
 * du matériel habilité EPI : un type EPI créé avec ses deux durées de vie, la plus proche fixant la
 * date limite (Q99) ; un équipement trouvé par son nom interne (Q97) ; « Contrôler les 3 » après
 * une création en quantité (Q101).
 *
 * Jeu fictif : BAU-00002, un baudrier d'Aplemont, et le modèle « Baudrier réglable, taille M ».
 */
import { expect, test } from '@playwright/test';
import { demarrer, ouvrir } from './outils';

const BAUDRIER = 'Baudrier réglable, taille M · Fabricant A';

test('Q99 : un type EPI créé avec 15 ans après la fabrication et 10 ans d’utilisation ; la date limite est la plus proche', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire/nouveau');
  await page.getByLabel('Chercher un modèle').fill('Piolet de traction PT-2');
  await page.getByRole('button', { name: 'Nouveau modèle' }).click();
  const modele = page.getByRole('dialog', { name: 'Nouveau modèle' });
  await modele.getByRole('button', { name: 'Nouveau type' }).click();
  const type = page.getByRole('dialog', { name: 'Nouveau type' });
  await type.getByLabel('Nom').fill('Piolet de traction');
  await type.getByLabel('Catégorie').selectOption({ label: 'Neige et avalanche' });
  await type.getByLabel('Code').fill('PDT');
  await type.getByRole('button', { name: 'Oui' }).click();
  await type.getByLabel('Liste de contrôle').selectOption({ index: 1 });
  // La durée de vie, d'après la notice : les deux durées.
  await type.getByRole('button', { name: "D'après la notice" }).click();
  await type.getByRole('button', { name: 'Les deux' }).click();
  await type.getByLabel('Années depuis la fabrication').fill('15');
  await type.getByLabel('Années depuis la première utilisation').fill('10');
  await type.getByRole('button', { name: 'Créer le type' }).click();
  await modele.getByLabel('Fabricant').fill('Fabricant E');
  await modele.getByLabel('Référence').fill('PT-2');
  await modele.getByRole('button', { name: 'Créer le modèle' }).click();

  await page.getByText('Non fourni par le fabricant').click();
  await page.getByLabel('Fabrication').fill('03/2025');
  await page.getByLabel('Site').selectOption({ label: 'Aplemont' });
  await page.getByRole('button', { name: "Créer l'équipement" }).click();
  await expect(page.getByRole('heading', { name: 'Équipement créé' })).toBeVisible();
  // La durée de vie est connue : « À contrôler » (RM-26), pas « Non autorisé ».
  await expect(
    page.getByText('Contrôle de mise en service à faire avant toute utilisation.'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Voir la fiche' }).click();
  await expect(page.getByRole('button', { name: 'Donner une durée de vie' })).toHaveCount(0);
  const code = /\/fiche\/(PDT-\d{5})$/.exec(page.url())?.[1] ?? '';
  expect(code).toMatch(/^PDT-\d{5}$/);

  // La première utilisation saisie : 06/2026 + 10 ans est plus proche que 03/2025 + 15 ans.
  await page.getByRole('button', { name: "Modifier l'équipement" }).click();
  const miseEnService = page.getByRole('group', { name: 'Date de mise en service' });
  await miseEnService.getByRole('button', { name: 'Mois' }).click();
  await miseEnService.getByLabel('Le mois').fill('2026-06');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: `${code} est modifié` })).toBeVisible();

  await ouvrir(page, `/equipement/${code}/historique`);
  await expect(page.getByText(/Date limite\s?: 01\/03\/2040 → 01\/06\/2036\./)).toBeVisible();
});

test('Q97 : un équipement se trouve par son nom interne, affiché sous le modèle', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/fiche/BAU-00002');
  await page.getByRole('button', { name: "Modifier l'équipement" }).click();
  await page.getByLabel('Nom interne (facultatif)').fill('Baudrier rouge du mur');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'BAU-00002 est modifié' })).toBeVisible();

  await ouvrir(page, '/inventaire');
  await page
    .getByRole('searchbox', { name: 'Identifiant, n° de série ou nom' })
    .fill('rouge du mur');
  const lignes = page.getByRole('list', { name: 'Équipements' }).getByRole('listitem');
  await expect(lignes).toHaveCount(1);
  await expect(lignes.first()).toContainText('BAU-00002');
  await expect(lignes.first()).toContainText('Baudrier rouge du mur');
});

test('Q101 : « Contrôler les 3 » après une création en quantité ouvre la file', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire/nouveau');
  await page.getByLabel('Modèle', { exact: true }).selectOption({ label: BAUDRIER });
  await page.getByLabel('Quantité').fill('3');
  await page.getByLabel('Fabrication').fill('03/2026');
  await page.getByLabel('Site').selectOption({ label: 'Aplemont' });
  await page.getByRole('button', { name: 'Créer les 3 équipements' }).click();
  await expect(page.getByRole('heading', { name: '3 équipements créés' })).toBeVisible();

  await page.getByRole('button', { name: 'Contrôler les 3' }).click();
  await expect(page).toHaveURL(/\/equipement\/BAU-\d{5}\/controle$/);
  await expect(page.getByText('Contrôle 1 sur 3')).toBeVisible();
  await page.getByRole('button', { name: 'Passer' }).click();
  await expect(page.getByText('Contrôle 2 sur 3')).toBeVisible();
});
