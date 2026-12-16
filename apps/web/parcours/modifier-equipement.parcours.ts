/**
 * Décisions du 16/12 (branche `f1/modifier-equipement`), profil A. Roux, responsable du matériel
 * habilité EPI : modifier une date qui lève une fin de vie (RM-34), donner une durée de vie à un
 * type créé sur téléphone ([HYPOTHÈSE H217]), déplacer depuis la fiche (OPS-10), créer 3 unités
 * d'un coup (décision du 12/12) et enregistrer le retour depuis une sortie « À récupérer » (Q94).
 *
 * Jeu fictif : BAU-00002 (V7), en Fin de vie, seule l'année de fabrication connue ; DEG-00059,
 * ensemble d'Aplemont ; la Sortie couenne, finie, ses 14 équipements pas rendus.
 */
import { expect, test, type Page } from '@playwright/test';
import { demarrer, ficheAffichee, ouvrir, saisirCode } from './outils';

const BAUDRIER = 'Baudrier réglable, taille M · Fabricant A';

test('16/12 : une date de fabrication corrigée lève la fin de vie ; l’équipement passe « À contrôler »', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/fiche/BAU-00002');
  await expect(ficheAffichee(page).getByRole('region', { name: 'Verdict' })).toContainText(
    'Fin de vie',
  );
  await page.getByRole('button', { name: "Modifier l'équipement" }).click();
  await expect(page).toHaveURL(/\/equipement\/BAU-00002\/modifier$/);

  // RM-32 : au mois près, cette fois.
  const fabrication = page.getByRole('group', { name: 'Date de fabrication' });
  await fabrication.getByRole('button', { name: 'Mois' }).click();
  await fabrication.getByLabel('Le mois').fill('2024-03');
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  // RM-34 : dans la même opération, « à contrôler » et l'événement avec son motif.
  await expect(page.getByRole('heading', { name: 'BAU-00002 est modifié' })).toBeVisible();
  await expect(page.getByText('Fin de vie levée par une modification de date')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Verdict' })).not.toContainText('Autorisé');
  await page.getByRole('button', { name: 'Voir la fiche' }).click();
  await expect(ficheAffichee(page).getByText('À contrôler').first()).toBeVisible();

  // Le changement est au journal, avant et après.
  await ouvrir(page, '/equipement/BAU-00002/historique');
  await expect(page.getByText(/Date de fabrication.*→ 03\/2024/).first()).toBeVisible();
});

test('16/12 : un type EPI créé sur téléphone reçoit sa durée de vie depuis la fiche', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire/nouveau');
  await page.getByLabel('Chercher un modèle').fill('Piolet traction PT-1');
  await page.getByRole('button', { name: 'Nouveau modèle' }).click();
  const modele = page.getByRole('dialog', { name: 'Nouveau modèle' });
  await modele.getByRole('button', { name: 'Nouveau type' }).click();
  const type = page.getByRole('dialog', { name: 'Nouveau type' });
  await type.getByLabel('Nom').fill('Piolet traction');
  await type.getByLabel('Catégorie').selectOption({ label: 'Neige et avalanche' });
  await type.getByLabel('Code').fill('PTR');
  await type.getByRole('button', { name: 'Oui' }).click();
  await type.getByLabel('Liste de contrôle').selectOption({ index: 1 });
  await type.getByRole('button', { name: 'Créer le type' }).click();
  await modele.getByLabel('Fabricant').fill('Fabricant E');
  await modele.getByLabel('Référence').fill('PT-1');
  await modele.getByRole('button', { name: 'Créer le modèle' }).click();

  await page.getByText('Non fourni par le fabricant').click();
  await page.getByLabel('Fabrication').fill('03/2025');
  await page.getByLabel('Site').selectOption({ label: 'Aplemont' });
  await page.getByRole('button', { name: "Créer l'équipement" }).click();
  await expect(page.getByRole('heading', { name: 'Équipement créé' })).toBeVisible();
  // Sans durée de vie, la date limite est inconnue : « Non autorisé ».
  await expect(page.getByText('Non autorisé').first()).toBeVisible();
  await page.getByRole('link', { name: 'Voir la fiche' }).click();

  await page.getByRole('button', { name: 'Donner une durée de vie' }).click();
  const feuille = page.getByRole('dialog', { name: 'Durée de vie du type Piolet traction' });
  await feuille.getByRole('button', { name: "D'après la notice" }).click();
  await feuille.getByLabel('Années depuis la fabrication').fill('7');
  await feuille.getByRole('button', { name: 'Enregistrer la durée de vie' }).click();
  await expect(feuille).toBeHidden();
  await expect(page.getByRole('button', { name: 'Donner une durée de vie' })).toHaveCount(0);
  // RM-26 : à contrôler jusqu'à son contrôle de mise en service.
  await expect(ficheAffichee(page).getByText('À contrôler').first()).toBeVisible();
});

test('16/12 : déplacer un ensemble depuis sa fiche ; ses composants le suivent', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/fiche/DEG-00059');
  await page.getByRole('button', { name: 'Déplacer' }).click();
  await expect(page).toHaveURL(/\/equipement\/DEG-00059\/deplacer$/);
  await expect(page.getByText(/composants le suivent\./)).toBeVisible();
  await page.getByLabel('Site').selectOption({ label: 'Louis Blanc' });
  await page.getByRole('button', { name: 'Déplacer', exact: true }).click();
  await expect(page.getByText('DEG-00059 déplacé vers Louis Blanc')).toBeVisible();
  await page.getByRole('button', { name: 'Voir la fiche' }).click();
  await expect(page).toHaveURL(/\/fiche\/DEG-00059$/);
  await expect(ficheAffichee(page)).toContainText('Louis Blanc');
});

test('12/12 : 3 unités d’un coup ; le n° de série de chacune se saisit ensuite', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire/nouveau');
  await page.getByLabel('Modèle', { exact: true }).selectOption({ label: BAUDRIER });
  await page.getByLabel('Quantité').fill('3');
  await expect(page.getByLabel('N° de série', { exact: true })).toHaveCount(0);
  await page.getByLabel('Fabrication').fill('03/2026');
  await page.getByLabel('Site').selectOption({ label: 'Aplemont' });
  await page.getByRole('button', { name: 'Créer les 3 équipements' }).click();

  await expect(page.getByRole('heading', { name: '3 équipements créés' })).toBeVisible();
  const unites = page.getByRole('list', { name: 'N° de série à saisir' });
  await expect(unites.getByRole('listitem')).toHaveCount(3);
  await expect(unites.getByText('N° de série à saisir')).toHaveCount(3);

  // La première unité, dans « Modifier », puis retour au récapitulatif.
  await unites
    .getByRole('link', { name: /^Saisir le n° de série de / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/equipement\/BAU-\d{5}\/modifier$/);
  await page.getByLabel('N° de série', { exact: true }).fill('QX-001');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: 'Revenir aux équipements créés' }).click();
  await expect(unites.getByText('N° QX-001')).toBeVisible();
  await expect(unites.getByText('N° de série à saisir')).toHaveCount(2);

  // « Créer un autre, identique » reste.
  await page.getByRole('button', { name: 'Créer un autre, identique' }).click();
  await expect(page.getByLabel('Quantité')).toHaveValue('3');
});

/** Un équipement de la Sortie couenne, lu dans l'inventaire trié par sortie. */
async function unEquipementDeLaCouenne(page: Page): Promise<string> {
  await ouvrir(page, '/inventaire?availability=on_loan&sort=outing');
  const lignes = page.getByRole('list', { name: 'Équipements' }).getByRole('listitem');
  await expect(lignes.filter({ hasText: /^Sortie couenne$/ })).toBeVisible();
  const textes = await lignes.allTextContents();
  const suivante = textes[textes.indexOf('Sortie couenne') + 1] ?? '';
  return suivante.slice(0, 9);
}

test('Q94 : enregistrer le retour depuis la fiche de la Sortie couenne, « À récupérer »', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/accueil');
  const code = await unEquipementDeLaCouenne(page);
  expect(code).toMatch(/^[A-Z]{3}-\d{5}$/);

  await ouvrir(page, '/operations/sorties');
  await page
    .getByRole('list', { name: 'Sorties' })
    .getByRole('listitem')
    .filter({ hasText: 'Sortie couenne' })
    .getByRole('button')
    .click();
  await page.getByRole('button', { name: 'Enregistrer le retour' }).click();

  // RM-21 : chaque équipement se scanne ; le compte dit où en est la sortie.
  await expect(page.getByRole('heading', { name: 'Retour · Sortie couenne' })).toBeVisible();
  await expect(page.getByText('0 sur 14 scanné', { exact: true })).toBeVisible();
  await saisirCode(page, code, 'Ajouter au retour');
  await expect(page.getByText('1 sur 14 scanné', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Voir le retour (1)' }).click();
  await page.getByRole('button', { name: 'Valider le retour de 1 équipement' }).click();
  await expect(page.getByRole('heading', { name: 'Retour enregistré' })).toBeVisible();
});
