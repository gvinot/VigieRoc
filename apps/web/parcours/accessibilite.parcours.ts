/**
 * Accessibilité des écrans principaux (phase D, stratégie de tests : « axe, via Playwright »).
 *
 * Règles WCAG 2.2 A et AA, et bonnes pratiques d'axe. Une violation grave (impact « serious » ou
 * « critical ») fait échouer l'écran ; les autres (« moderate », « minor ») sont listées dans le
 * rapport, sans bloquer (H97).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { demarrer, saisirCode } from './outils';

const REGLES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const GRAVES = new Set(['serious', 'critical']);

/** Analyse l'écran affiché ; échoue sur une violation grave, note les autres. */
async function analyser(page: Page, ecran: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(REGLES).analyze();
  const resume = (v: (typeof violations)[number]) =>
    `${v.impact ?? 'inconnu'} · ${v.id} : ${v.help} (${String(v.nodes.length)} élément${
      v.nodes.length > 1 ? 's' : ''
    } : ${v.nodes
      .slice(0, 3)
      .map((n) => n.target.join(' '))
      .join(', ')})`;

  await test.info().attach(`axe · ${ecran}.json`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  for (const v of violations.filter((v) => !GRAVES.has(v.impact ?? ''))) {
    test
      .info()
      .annotations.push({ type: 'axe, non bloquant', description: `${ecran} · ${resume(v)}` });
    console.log(`[axe, non bloquant] ${ecran} · ${resume(v)}`);
  }
  const graves = violations.filter((v) => GRAVES.has(v.impact ?? '')).map(resume);
  expect(graves, `Violations graves d'axe sur ${ecran}`).toEqual([]);
}

test('Accessibilité : Accueil', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  await expect(page.getByRole('link', { name: /Parc en service/ })).toBeVisible();
  await analyser(page, 'Accueil, indicateurs');
  await page.getByRole('tab', { name: 'Alertes' }).click();
  await expect(
    page.getByRole('tabpanel', { name: 'Alertes' }).getByRole('link').first(),
  ).toBeVisible();
  await analyser(page, 'Accueil, alertes');
});

test('Accessibilité : inventaire', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/inventaire');
  await expect(
    page.getByRole('list', { name: 'Équipements' }).getByRole('link').first(),
  ).toBeVisible();
  await analyser(page, 'Inventaire');
});

test('Accessibilité : fiche', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/fiche/BAU-00001');
  await expect(page.getByRole('region', { name: 'Verdict' })).toBeVisible();
  await analyser(page, 'Fiche BAU-00001');
});

test('Accessibilité : prêt', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/equipement/BAU-00004/pret');
  await expect(page.getByRole('list', { name: 'Matériel du prêt' })).toContainText('BAU-00004');
  await analyser(page, 'Prêt, étape 1');

  await page.getByRole('button', { name: /^Continuer avec 1 équipement/ }).click();
  await page.getByLabel('Adhérent').fill('Bernard');
  await page.getByRole('radio', { name: /Léa Bernard/ }).click();
  await analyser(page, 'Prêt, étape 2');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.getByText('Étape 3 sur 3 · Valider')).toBeVisible();
  await analyser(page, 'Prêt, étape 3');
});

test('Accessibilité : contrôle', async ({ page }) => {
  await demarrer(page, 'C. Martin', '/operations');
  await page.getByRole('button', { name: 'Scanner pour contrôler' }).click();
  await saisirCode(page, 'BAU-00012', 'Contrôler');
  await expect(page.getByText('Étape 1 sur 2 · Grille, 0 sur 7')).toBeVisible();
  await analyser(page, 'Contrôle, grille');

  await page.getByRole('button', { name: 'Tout conforme', exact: true }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.getByText('Étape 2 sur 2 · État et résultat')).toBeVisible();
  await analyser(page, 'Contrôle, résultat');
});
