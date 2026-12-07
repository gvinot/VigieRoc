/**
 * P5 · Prêter pour une sortie perso (OPS-01 en rafale, OPS-03), profil A. Roux, responsable du
 * matériel. Le prêt part d'un scan ; le matériel se scanne en rafale (décision du 07/12) ; S10, le
 * baudrier réservé aux sorties officielles, est refusé.
 */
import { expect, test } from '@playwright/test';
import { demarrer, jourAffiche, jourIso, ouvrir, pastille, saisirCode } from './outils';

test('P5 : prêt perso avec date de retour, puis l’aperçu de l’email à l’emprunteur', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/scanner');

  // Le scan ouvre la fiche, marquée « Scannée » (H7).
  await saisirCode(page, 'BAU-00004', 'Ouvrir la fiche');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('BAU-00004');
  await expect(page.getByText('Scannée', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Verdict' }).getByRole('status')).toContainText(
    'Prêtable',
  );
  await page.getByRole('button', { name: 'Prêter' }).click();

  // Étape 1 : le matériel, scanné en rafale ; chaque scan répond sans fermer la caméra.
  await expect(page.getByText('Étape 1 sur 3 · Matériel')).toBeVisible();
  const materiel = page.getByRole('list', { name: 'Matériel du prêt' });
  await expect(materiel).toContainText('BAU-00004');
  await page.getByRole('button', { name: /Scanner un autre équipement/ }).click();
  await saisirCode(page, 'CAS-00030', 'Ajouter au prêt');
  await expect(page.getByRole('status').filter({ hasText: 'CAS-00030 · Prêtable' })).toBeVisible();
  await saisirCode(page, 'BAU-00230', 'Ajouter au prêt');
  await expect(page.getByRole('alert')).toContainText('BAU-00230 refusé');
  await expect(page.getByRole('alert')).toContainText('Réservé aux sorties officielles.');
  await page.getByRole('button', { name: 'Voir le prêt (3)' }).click();
  await expect(materiel).toContainText('CAS-00030');
  // RM-17 : réservé aux sorties officielles, refusé avec sa raison.
  await expect(materiel.getByRole('listitem').filter({ hasText: 'BAU-00230' })).toContainText(
    /Refusé\s: réservé aux sorties officielles/,
  );
  await expect(page.getByText('BAU-00230 ne sera pas prêté.')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer avec 2 équipements' }).click();

  // Étape 2 : l'emprunteur.
  await expect(page.getByText('Étape 2 sur 3 · Emprunteur')).toBeVisible();
  await page.getByLabel('Adhérent').fill('Bernard');
  await page.getByRole('radio', { name: /Léa Bernard/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // Étape 3 : la date de retour, obligatoire (RM-20, modifiée le 05/12).
  await expect(page.getByText('Étape 3 sur 3 · Valider')).toBeVisible();
  await page.getByRole('button', { name: "Valider l'emprunt" }).click();
  await expect(page.getByText('Choisissez la date de retour.')).toBeVisible();
  await page.getByLabel('Date de retour').fill(jourIso(7));
  await page.getByRole('button', { name: "Valider l'emprunt" }).click();

  // Le verdict de l'API : le prêt enregistré, et l'email en aperçu, jamais envoyé.
  await expect(page.getByText('2 équipements prêtés à Léa Bernard')).toBeVisible();
  await expect(page.getByText(`Retour prévu le ${jourAffiche(7)}`)).toBeVisible();
  const email = page.getByRole('region', { name: "Email à l'emprunteur" });
  await expect(email).toContainText('lea.bernard@exemple.invalid');
  await expect(email).toContainText(/BAU-00004 · Baudrier/);
  await expect(email).toContainText(/CAS-00030 · Casque/);
  await expect(email).toContainText(new RegExp(`Date de retour prévue\\s: ${jourAffiche(7)}\\.`));
  await expect(email).not.toContainText('BAU-00230');

  // La fiche le dit emprunté ; le baudrier refusé ne l'est pas.
  await ouvrir(page, '/fiche/BAU-00004');
  await expect(pastille(page, 'Emprunté')).toBeVisible();
  await ouvrir(page, '/fiche/BAU-00230');
  await expect(pastille(page, 'Disponible')).toBeVisible();
});
