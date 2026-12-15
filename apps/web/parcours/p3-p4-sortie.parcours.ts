/**
 * P3 · Préparer une sortie officielle (OPS-05, OPS-06), puis P4 · Remettre son matériel (OPS-05,
 * OPS-01 en rafale, OPS-03), profil A. Roux, responsable du matériel.
 *
 * La sortie part demain, pour deux jours, à Aplemont : elle ne croise pas la Sortie falaise du jeu
 * fictif (S8, dans 4 jours), et ses 2 cordes et 2 dégaines sont disponibles.
 */
import { expect, test } from '@playwright/test';
import { demarrer, jourAffiche, jourIso, ouvrir, pastille, saisirCode } from './outils';

test('P3 puis P4 : créer une sortie validée, réserver à Aplemont, puis remettre son matériel', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/operations/sorties');

  // --- P3 : la sortie, puis la réservation par type et par site.
  await page.getByRole('button', { name: 'Nouvelle sortie' }).click();
  await expect(page.getByText('Étape 1 sur 2 · La sortie')).toBeVisible();
  await page.getByLabel('Nom de la sortie', { exact: true }).fill('Sortie grandes voies');
  await page.getByLabel('Du', { exact: true }).fill(jourIso(1));
  await page.getByLabel('Au', { exact: true }).fill(jourIso(2));
  await page.getByLabel('Lieu', { exact: true }).fill('Falaise (lieu de démonstration)');
  await page.getByLabel('Responsable de sortie').selectOption({ label: 'Paul Lemoine' });
  await page.getByRole('switch', { name: 'Validée par le président' }).click();
  await page.getByLabel('Par', { exact: true }).fill('M. Garnier');
  await page.getByLabel('Le', { exact: true }).fill(jourIso(-1));
  await page.getByRole('button', { name: 'Continuer : réserver le matériel' }).click();

  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  await expect(quantites).toBeVisible();
  await page.getByRole('group', { name: 'Site' }).getByRole('button', { name: 'Aplemont' }).click();
  for (const type of ['Cordes à simple', 'Dégaines']) {
    const ajouter = quantites.getByRole('button', { name: new RegExp(`^${type}.*ajouter`) });
    await ajouter.click();
    await ajouter.click();
    await expect(quantites.getByRole('status', { name: `${type} à réserver` })).toHaveText('2');
  }
  // Aucun manque sur la période (RM-27).
  await expect(quantites).not.toContainText('il en manque');
  await page.getByRole('button', { name: 'Réserver 4 équipements' }).click();

  // Le verdict de l'API : la sortie créée, sa réservation et le récapitulatif au responsable.
  await expect(
    page.getByRole('heading', { name: 'Sortie grandes voies, matériel réservé' }),
  ).toBeVisible();
  await expect(page.getByText('Récapitulatif envoyé à P. Lemoine par email')).toBeVisible();
  await expect(
    page.getByText(`Validée par M. Garnier, président, le ${jourAffiche(-1)}`),
  ).toBeVisible();
  await expect(page.getByText('2, Aplemont', { exact: true })).toHaveCount(2);
  await expect(page.getByText(/manquent/)).toHaveCount(0);

  // --- P4 : la réservation comme une liste à compléter, puis un scan par équipement.
  await page.getByRole('button', { name: 'Voir la sortie' }).click();
  await expect(page.getByRole('heading', { name: 'Sortie grandes voies' })).toBeVisible();
  await expect(page.getByText('Matériel à remettre · 0 sur 4')).toBeVisible();
  await page.getByRole('button', { name: 'Remettre le matériel' }).click();
  await expect(page.getByRole('heading', { name: 'Remise · Sortie grandes voies' })).toBeVisible();

  await saisirCode(page, 'COR-00035', 'Ajouter à la remise');
  await expect(page.getByText('COR-00035 · Prêtable')).toBeVisible();

  // S5 : la dégaine immobilisée est refusée, avec la raison et les dégaines qui restent.
  await saisirCode(page, 'DEG-00059', 'Ajouter à la remise');
  const refus = page.getByRole('alert');
  await expect(refus).toContainText('DEG-00059 refusé');
  await expect(refus).toContainText(/autres dégaines prêtables à Aplemont/);

  for (const code of ['COR-00036', 'DEG-00047', 'DEG-00051']) {
    await saisirCode(page, code, 'Ajouter à la remise');
    await expect(page.getByText(`${code} · Prêtable`)).toBeVisible();
  }
  await expect(page.getByRole('region', { name: 'Matériel remis · 4 sur 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Terminer les scans' }).click();

  // La validation : le responsable retire, la fin de sortie comme date de retour.
  await expect(page.getByLabel('Personne qui retire')).toHaveValue('P. Lemoine');
  await expect(page.getByLabel('Date de retour')).toHaveValue(jourIso(2));
  await page.getByRole('button', { name: 'Valider la remise de 4 équipements' }).click();

  await expect(
    page.getByRole('heading', { name: '4 équipements remis à Paul Lemoine' }),
  ).toBeVisible();
  await expect(page.getByText(`Retour prévu le ${jourAffiche(2)}`)).toBeVisible();
  await expect(page.getByText('4, rattachés à la sortie')).toBeVisible();
  await expect(page.getByText(/^DEG-00059, /)).toBeVisible();
  await expect(page.getByText('Manquent')).toHaveCount(0);

  // La sortie montre sa remise ; l'équipement remis est emprunté.
  await page.getByRole('button', { name: 'Voir la sortie' }).click();
  await expect(page.getByText('Matériel remis', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remettre le matériel' })).toHaveCount(0);
  await ouvrir(page, '/fiche/COR-00035');
  await expect(pastille(page, 'Emprunté')).toBeVisible();
});
