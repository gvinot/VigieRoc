/**
 * P8 · Décider après une anomalie (OPS-11, OPS-09), profil C. Martin, éditeur habilité EPI ;
 * A. Leroy, administrateur, valide le rebut (RM-06). Deux anomalies du jeu fictif :
 * - V8 : MOU-00064, mousqueton immobilisé de la dégaine DEG-00063, remplacé par MOU-00253 ;
 * - S5 : DEG-00059, dégaine immobilisée, remise en service après un contrôle conforme.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, ouvrir, pastille } from './outils';

/** Ouvre l'anomalie d'un équipement depuis la file « Anomalies ouvertes ». */
async function ouvrirAnomalie(page: Page, code: string): Promise<void> {
  const file = page.getByRole('list', { name: 'Anomalies ouvertes' });
  await file.getByRole('button', { name: new RegExp(`^${code} `) }).click();
  await expect(page.getByRole('radiogroup', { name: `Que faire de ${code} ?` })).toBeVisible();
}

test('Audit du 12/12 : une flèche flottante mène à la décision quand elle est loin en bas', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations/anomalies');
  await ouvrirAnomalie(page, 'DEG-00059');
  const question = page.getByRole('heading', { name: 'Que faire de DEG-00059 ?' });
  const fleche = page.getByRole('button', { name: 'Aller à la décision' });
  // À 390 × 844, la question est sous le bas de la zone qui défile : la flèche est au-dessus de
  // « Continuer », entière.
  await expect(question).not.toBeInViewport();
  await expect(fleche).toBeVisible();
  await expect(fleche).toBeInViewport({ ratio: 1 });
  const boiteFleche = await fleche.boundingBox();
  const boiteContinuer = await page
    .getByRole('button', { name: 'Continuer', exact: true })
    .boundingBox();
  expect((boiteFleche?.y ?? 0) + (boiteFleche?.height ?? 0)).toBeLessThanOrEqual(
    boiteContinuer?.y ?? 0,
  );
  // Elle y fait défiler, et disparaît dès que la question est visible ; le focus suit.
  await fleche.click();
  await expect(question).toBeInViewport();
  await expect(fleche).toHaveCount(0);
  await expect(question).toBeFocused();
  // Remonter la fait revenir.
  await page.getByRole('main').evaluate((main) => {
    main.scrollTop = 0;
  });
  await expect(fleche).toBeVisible();
});

test('P8 : remplacer le composant en cause, puis l’administrateur valide son rebut', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations/anomalies');
  await ouvrirAnomalie(page, 'MOU-00064');
  await expect(page.getByRole('main')).toContainText('marque de choc sur le doigt');
  await page.getByRole('radio', { name: /^Remplacer un composant/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // RM-15 : le composant en cause est choisi d'avance ; un mousqueton libre le remplace.
  await expect(page.getByRole('heading', { name: 'Remplacer un composant' })).toBeVisible();
  await expect(
    page
      .getByRole('radiogroup', { name: 'Composant à remplacer' })
      .getByRole('radio', { name: /^MOU-00064/ }),
  ).toBeChecked();
  await page
    .getByRole('radiogroup', { name: 'Nouveau composant · Mousqueton' })
    .getByRole('radio', { name: /^MOU-00253/ })
    .click();
  await page
    .getByRole('group', { name: 'Que devient MOU-00064 ?' })
    .getByRole('button', { name: 'Rebuté' })
    .click();
  await expect(page.getByText('Un administrateur devra valider le rebut.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le remplacement' }).click();
  await expect(
    page.getByRole('heading', { name: 'MOU-00064 remplacé par MOU-00253' }),
  ).toBeVisible();
  // Le verdict de l'API : la dégaine attend un contrôle conforme avant la remise en service.
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Immobilisé');
  await expect(verdict).toContainText('contrôle conforme attendu avant la remise en service');

  // L'anomalie est décidée : elle quitte la file.
  await ouvrir(page, '/operations/anomalies');
  const file = page.getByRole('list', { name: 'Anomalies ouvertes' });
  await expect(file.getByRole('button', { name: /^DEG-00059 / })).toBeVisible();
  await expect(file.getByRole('button', { name: /^MOU-00064 / })).toHaveCount(0);

  // RM-06 : le rebut proposé attend l'administrateur.
  await changerDeProfil(page, 'A. Leroy');
  await ouvrir(page, '/operations/rebuts');
  await page.getByRole('button', { name: /MOU-00064/ }).click();
  await page.getByRole('button', { name: 'Valider le rebut de MOU-00064' }).click();
  await expect(page.getByText('Rebut validé')).toBeVisible();

  // La fiche reste consultable, rebutée.
  await ouvrir(page, '/fiche/MOU-00064');
  await expect(pastille(page, 'Rebuté')).toBeVisible();
});

test('P8 : remettre en service après un contrôle conforme, avec un motif', async ({ page }) => {
  await demarrer(page, 'C. Martin', '/operations/anomalies');
  await ouvrirAnomalie(page, 'DEG-00059');
  await page.getByRole('radio', { name: /^Remettre en service/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // RM-05 : pas de remise en service sans contrôle conforme.
  await expect(page.getByText('Contrôle conforme requis')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remettre en service' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Faire le contrôle de DEG-00059' }).click();

  // P7, étape 5 : la grille de la dégaine couvre ses trois composants.
  await expect(page.getByText('Étape 1 sur 2 · Grille, 0 sur 11')).toBeVisible();
  await page.getByRole('button', { name: 'Tout conforme', exact: true }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Bon', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer le contrôle' }).click();

  // De retour sur la remise en service, avec le contrôle que l'API vient d'enregistrer.
  await expect(page.getByText('Contrôle conforme', { exact: true })).toBeVisible();
  // [VALIDÉ le 07/12] L'état physique, champ obligatoire, prérempli : confirmé ou corrigé.
  const etat = page.getByRole('group', { name: 'État physique (obligatoire)' });
  await etat.getByRole('button', { name: 'Bon', exact: true }).click();
  await expect(etat.getByRole('button', { name: 'Bon', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Remettre en service' }).click();
  await expect(page.getByText('Saisissez le motif de la remise en service.')).toBeVisible();
  await page
    .getByLabel('Motif de la remise en service (obligatoire)')
    .fill('Doigt du mousqueton changé, contrôle conforme.');
  await page.getByRole('button', { name: 'Remettre en service' }).click();

  // Le verdict de l'API.
  await expect(page.getByText('DEG-00059 est remis en service')).toBeVisible();
  const verdict = page.getByRole('region', { name: 'Verdict' });
  await expect(verdict.getByRole('status')).toContainText('Prêtable');
  await expect(verdict.getByRole('definition')).toHaveText(['Oui', 'Oui']);
});
