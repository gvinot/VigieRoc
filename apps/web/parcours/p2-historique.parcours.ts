/**
 * P2, étape 3 · Consulter l'historique d'un équipement (INV-02, onglet Historique ; OPS-12 ;
 * H106, H107, H110), profil J. Durand, lecteur : « tout utilisateur ». S3 : la corde coupée,
 * COR-00035, contrôlée et coupée au cours de l'année ; S1 : le baudrier BAU-00012, dont un
 * mouvement a été corrigé.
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
  // H110 : la règle du journal est derrière le bouton i du titre.
  const regle = page.getByText(
    'Le journal ne s’efface jamais : une erreur se corrige par un événement d’annulation.',
  );
  await expect(regle).toBeHidden();
  await page
    .getByRole('button', { name: 'Afficher la règle du journal : il ne s’efface jamais' })
    .click();
  await expect(regle).toBeVisible();
  await page
    .getByRole('button', { name: 'Masquer la règle du journal : il ne s’efface jamais' })
    .click();
  await expect(regle).toBeHidden();

  const journal = page.getByRole('list', { name: 'Historique' });
  // S3 : la coupe, avec sa longueur avant et après, et son motif.
  await expect(
    journal.getByRole('listitem').filter({ hasText: 'Longueur modifiée' }),
  ).toContainText('70 m → 66 m. Motif : Usure en bout de corde : 4 m coupés.');

  const puces = page.getByRole('group', { name: 'Filtrer le journal' });
  await puces.getByRole('button', { name: 'Contrôles' }).click();
  await expect(puces.getByRole('button', { name: 'Contrôles' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(puces.getByRole('button', { name: 'Tous' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(journal.getByRole('listitem').filter({ hasText: 'Longueur modifiée' })).toHaveCount(
    0,
  );
  // H110 : la date, puis « (Prochain : …) » ; le résultat après l'auteur.
  const controles = journal.getByRole('listitem');
  await expect(controles.first()).toContainText(/Contrôle · [^·]+ · Conforme/);
  await expect(controles.first()).toContainText(/\(Prochain\s: \d{2}\/\d{2}\/\d{4}\)/);
  await expect(controles.first()).not.toContainText(/points? conformes?/);

  await controles.first().getByRole('link', { name: 'Voir le contrôle' }).click();
  await expect(page).toHaveURL(/\/equipement\/COR-00035\/controles\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contrôle');
  await expect(page.getByText('Contrôle périodique · Conforme')).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Contrôlé le' })).toBeVisible();

  // Retour ramène à l'historique.
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveURL(/\/equipement\/COR-00035\/historique$/);
});

test.describe('Sur un petit téléphone, 390 × 560', () => {
  test.use({ viewport: { width: 390, height: 560 } });

  test('H110 : « Tous » et les puces des familles présentes ; le titre et les puces restent figés au défilement, collés sous l’en-tête', async ({
    page,
  }) => {
    await demarrer(page, 'J. Durand', '/equipement/BAU-00012/historique');
    const journal = page.getByRole('list', { name: 'Historique' });
    await expect(journal.getByRole('listitem').first()).toBeVisible();

    // S1 : des contrôles, un mouvement et sa correction, la fiche ; ni emprunt, ni anomalie, ni
    // composant, ni étiquette.
    const puces = page.getByRole('group', { name: 'Filtrer le journal' });
    await expect(puces.getByRole('button')).toHaveText([
      'Tous',
      'Contrôles',
      'Mouvements',
      'Fiches',
      'Corrections',
    ]);

    // Le contenu défile jusqu'en bas : le titre et les puces restent en haut, à la même place.
    const titre = page.getByRole('heading', { name: 'Historique', level: 2 });
    const contenu = page.locator('.ecran__contenu');
    const haut = (await contenu.boundingBox())?.y ?? 0;
    const avant = (await titre.boundingBox())?.y ?? 0;
    const defilement = await contenu.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    expect(defilement).toBeGreaterThan(0);
    await expect(titre).toBeInViewport();
    await expect(puces).toBeInViewport();
    const apres = (await titre.boundingBox())?.y ?? 0;
    expect(apres).toBeGreaterThanOrEqual(haut);
    expect(apres).toBeLessThanOrEqual(avant);
    // Demande du 07/12 : le bloc figé se colle sous l'en-tête, sans espace où les lignes se voient.
    const tete = await page.locator('.historique__tete').boundingBox();
    expect(Math.abs((tete?.y ?? -1) - haut)).toBeLessThan(1);
    // Les puces gardent leur taille (une ligne, 40 px) : la rangée défile au lieu de les tasser.
    for (const b of await puces.getByRole('button').all()) {
      expect((await b.boundingBox())?.height).toBeLessThan(48);
    }
    // La première ligne, elle, est passée sous l'en-tête figé.
    const premiere = (await journal.getByRole('listitem').first().boundingBox())?.y ?? 0;
    expect(premiere).toBeLessThan(apres);

    // Une puce reste utilisable une fois défilé.
    await puces.getByRole('button', { name: 'Corrections' }).click();
    await expect(journal.getByRole('listitem')).toHaveCount(1);
    await expect(journal.getByRole('listitem')).toContainText('Correction · C. Martin');
  });
});
