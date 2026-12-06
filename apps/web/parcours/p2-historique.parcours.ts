/**
 * P2, étape 3 · Consulter l'historique d'un équipement (INV-02, onglet Historique ; OPS-12 ;
 * H106, H107), profil J. Durand, lecteur : « tout utilisateur ». S3 : la corde coupée, COR-00035,
 * contrôlée et coupée au cours de l'année.
 */
import { expect, test } from '@playwright/test';
import { demarrer } from './outils';

test('P2 : ouvrir une fiche, voir l’historique, filtrer sur Contrôles, ouvrir un contrôle', async ({
  page,
}) => {
  await demarrer(page, 'J. Durand', '/fiche/COR-00035');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('COR-00035');
  await page
    .getByRole('region', { name: 'Verdict' })
    .getByRole('link', { name: "Voir l'historique" })
    .click();

  // Un écran enfant de la fiche, titré avec son code.
  await expect(page).toHaveURL(/\/equipement\/COR-00035\/historique$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('COR-00035');
  await expect(
    page.getByText(
      'Le journal ne s’efface jamais : une erreur se corrige par un événement d’annulation.',
    ),
  ).toBeVisible();
  const journal = page.getByRole('list', { name: 'Historique' });
  // S3 : la coupe, avec sa longueur avant et après, et son motif.
  await expect(
    journal.getByRole('listitem').filter({ hasText: 'Longueur modifiée' }),
  ).toContainText('70 m → 66 m. Motif : Usure en bout de corde : 4 m coupés.');

  await page.getByRole('button', { name: 'Contrôles' }).click();
  await expect(page.getByRole('button', { name: 'Contrôles' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Tous les événements' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(journal.getByRole('listitem').filter({ hasText: 'Longueur modifiée' })).toHaveCount(
    0,
  );
  const controles = journal.getByRole('listitem');
  await expect(controles.first()).toContainText(/Contrôle · \S/);
  await expect(controles.first()).toContainText(
    /Conforme\. Prochaine échéance le \d{2}\/\d{2}\/\d{4}\./,
  );

  await controles.first().getByRole('link', { name: 'Voir le contrôle' }).click();
  await expect(page).toHaveURL(/\/equipement\/COR-00035\/controles\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contrôle');
  await expect(page.getByText('Contrôle périodique · Conforme')).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Contrôlé le' })).toBeVisible();

  // Retour ramène à l'historique.
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveURL(/\/equipement\/COR-00035\/historique$/);
});
