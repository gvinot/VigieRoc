/**
 * P6 · Enregistrer un retour (OPS-01 en rafale, OPS-04), depuis l'onglet Sorties, profil A. Roux, responsable du
 * matériel. Le prêt perso de Léa Bernard du jeu fictif : un baudrier, BAU-00007, et un casque,
 * CAS-00026. Seul le casque revient, fêlé ; le baudrier manque.
 */
import { expect, test } from '@playwright/test';
import { demarrer, ouvrir, pastille, saisirCode } from './outils';

test('P6 : retour avec un manquant et un problème signalé', async ({ page }) => {
  // Décision du 12/12 : le scanner en rafale remplit le panier ; le retour part de l'onglet
  // Sorties d'Opérations ([HYPOTHÈSE H210]).
  await demarrer(page, 'A. Roux', '/operations/sorties');
  await page.getByRole('button', { name: 'Enregistrer un retour' }).click();

  // Le scan répond aussitôt avec l'emprunt auquel il se rattache.
  await saisirCode(page, 'CAS-00026', 'Ajouter au retour');
  await expect(page.getByText('Casque · emprunt de Léa Bernard')).toBeVisible();
  await expect(page.getByText('1 scanné', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Voir le retour (1)' }).click();

  // Ce qui revient, ce qui manque.
  const emprunt = page.getByRole('list', { name: /^Emprunt de Léa Bernard · sortie perso du/ });
  await expect(emprunt.getByRole('listitem').filter({ hasText: 'BAU-00007' })).toContainText(
    'Manquant',
  );
  await expect(emprunt.getByRole('listitem').filter({ hasText: 'CAS-00026' })).toContainText(
    'Sans remarque',
  );

  // Un geste pour signaler un problème ; majeur, il impose l'immobilisation (Q39).
  await page.getByRole('button', { name: 'Signaler un problème sur CAS-00026' }).click();
  const feuille = page.getByRole('dialog', { name: 'Problème sur CAS-00026' });
  await feuille.getByLabel('Ce qui ne va pas').fill('Fêlure sur la coque');
  // [VALIDÉ le 07/12] La nature, puis, pour un dégât constaté, l'état physique constaté,
  // parmi Usé, Endommagé, Hors d'usage.
  await feuille.getByRole('button', { name: 'Dégât constaté' }).click();
  await feuille.getByRole('button', { name: 'Majeure' }).click();
  await expect(feuille.getByRole('switch', { name: 'Immobiliser maintenant' })).toBeChecked();
  await expect(
    feuille.getByRole('group', { name: 'État physique constaté' }).getByRole('button'),
  ).toHaveText(['Usé', 'Endommagé', "Hors d'usage"]);
  await feuille.getByRole('button', { name: 'Endommagé' }).click();
  await feuille.getByRole('button', { name: 'Enregistrer le signalement' }).click();
  await expect(feuille).toBeHidden();
  const casque = emprunt.getByRole('listitem').filter({ hasText: 'CAS-00026' });
  await expect(casque).toContainText('Majeure');
  await expect(casque).toContainText(/Fêlure sur la coque · immobilisé/);

  await page.getByRole('button', { name: 'Valider le retour de 1 équipement' }).click();

  // Le verdict de l'API : le manquant reste emprunté et l'emprunteuse en reçoit la liste ; le
  // casque rendu est immobilisé, avec une anomalie ouverte.
  await expect(page.getByRole('heading', { name: 'Retour enregistré' })).toBeVisible();
  await expect(page.getByRole('status', { name: '1 équipement manquant' })).toContainText(
    /reste emprunté, emprunt de Léa Bernard du \d{2}\/\d{2}\/\d{4}\./,
  );
  await expect(page.getByRole('status', { name: '1 équipement immobilisé' })).toContainText(
    /Fêlure sur la coque\. Une anomalie est ouverte\./,
  );
  const email = page.getByRole('region', { name: 'Email à Léa Bernard' });
  await expect(email).toContainText('lea.bernard@exemple.invalid');
  await expect(email).toContainText(/BAU-00007 · Baudrier/);
  await expect(email).not.toContainText('CAS-00026');

  await ouvrir(page, '/fiche/CAS-00026');
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Immobilisé');
  await expect(verdict.getByRole('definition')).toHaveText(['Non', 'Non']);
  await expect(pastille(page, 'Disponible')).toBeVisible();
  await ouvrir(page, '/fiche/BAU-00007');
  await expect(pastille(page, 'Emprunté')).toBeVisible();
});
