/**
 * P2 · La fiche et ses trois pastilles (OPS-02), demande du club du 07/12 : sécurité,
 * disponibilité et état physique côte à côte sur une ligne, alignées par le haut. La raison de
 * « Non autorisé » s'écrit en légende sous la pastille de sécurité, sans décaler les deux autres.
 * Au format d'un téléphone de 390 px (H96), sur les fiches du jeu fictif et sur un modèle au nom
 * long, créé pendant le parcours.
 */
import { expect, test, type Page } from '@playwright/test';
import { demarrer, ficheAffichee } from './outils';

/** Hauteur d'une pastille sur une seule ligne : 32 px au moins (design system, Pastille). */
const UNE_LIGNE = 40;

async function boite(page: Page, selecteur: string, rang = 0) {
  const b = await ficheAffichee(page).locator(selecteur).nth(rang).boundingBox();
  if (!b) throw new Error(`${selecteur} n'est pas affiché`);
  return b;
}

/** Compare les positions des trois pastilles, puis celle de la raison s'il y en a une. */
async function verifierPastilles(page: Page, securite: string, raison?: string) {
  const fiche = ficheAffichee(page);
  const pastilles = fiche.locator('.fiche__dimension > .ep-pastille');
  await expect(pastilles).toHaveCount(3);
  await expect(pastilles.first()).toHaveText(securite);
  const largeur = page.viewportSize()?.width ?? 390;
  expect(largeur).toBe(390);

  const [s, d, e] = await Promise.all(
    [0, 1, 2].map((i) => boite(page, '.fiche__dimension > .ep-pastille', i)),
  );
  if (!s || !d || !e) throw new Error('trois pastilles attendues');
  for (const p of [s, d, e]) {
    // Le même haut, à 1 px près : la raison ne fait pas descendre les autres.
    expect(Math.abs(p.y - s.y)).toBeLessThan(1);
    // La pastille n'est jamais coupée, et tient dans l'écran.
    expect(p.height).toBeLessThan(UNE_LIGNE);
    expect(p.x + p.width).toBeLessThanOrEqual(largeur);
  }
  // Côte à côte, dans l'ordre : sécurité, disponibilité, état physique.
  expect(d.x).toBeGreaterThanOrEqual(s.x + s.width);
  expect(e.x).toBeGreaterThanOrEqual(d.x + d.width);

  const legende = fiche.locator('.fiche__dimension').first().locator('.legende');
  if (raison === undefined) {
    await expect(legende).toHaveCount(0);
    return;
  }
  // La raison, en légende sous la pastille de sécurité, sur une ligne, dans l'écran.
  await expect(legende).toHaveText(`${raison} · automatique`);
  // Sa boîte n'a pas de largeur (elle ne compte pas dans celle de la cellule) : on mesure le texte.
  const l = await legende.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  expect(Math.abs(l.x - s.x)).toBeLessThan(1);
  expect(l.y).toBeGreaterThanOrEqual(s.y + s.height);
  expect(l.height).toBeLessThan(UNE_LIGNE / 2);
  expect(l.x + l.width).toBeLessThanOrEqual(largeur);
}

for (const [code, securite, raison] of [
  // V2 : prêtable.
  ['BAU-00001', 'Autorisé'],
  // S1 : échéance de contrôle dépassée.
  ['BAU-00011', 'À contrôler'],
  // S5 : immobilisé par une personne.
  ['DEG-00059', 'Immobilisé'],
  // V7, S11, V8 : « Non autorisé », calculé, avec sa raison.
  ['BAU-00002', 'Non autorisé', 'Fin de vie'],
  ['BAU-00003', 'Non autorisé', 'Date limite inconnue'],
  // La raison la plus longue.
  ['DEG-00063', 'Non autorisé', 'Composant non utilisable'],
  // S2 : le nom le plus long du jeu fictif, « Casque d'escalade, taille unique ».
  ['CAS-00023', 'Autorisé'],
] as const) {
  test(`P2 : les pastilles de ${code} sont alignées à 390 px (« ${securite} »)`, async ({
    page,
  }) => {
    await demarrer(page, 'J. Durand', `/fiche/${code}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(code);
    await verifierPastilles(page, securite, raison);
  });
}

test('P2 : un nom long ne décale pas les pastilles, « Non autorisé » compris', async ({ page }) => {
  const nom = 'Baudrier d’alpinisme réglable à boucles automatiques et porte-matériel, taille XL';
  await demarrer(page, 'A. Roux', '/inventaire/nouveau');
  await page.getByLabel('Chercher un modèle').fill(nom);
  await page.getByRole('button', { name: 'Nouveau modèle' }).click();
  const feuille = page.getByRole('dialog', { name: 'Nouveau modèle' });
  await feuille.getByLabel('Fabricant').fill('Fabricant A');
  await feuille.getByLabel('Référence').fill('BAL-XL-2010');
  await feuille.getByLabel('Type').selectOption('Baudrier · BAU');
  await feuille.getByRole('button', { name: 'Créer le modèle' }).click();
  await expect(feuille).toBeHidden();

  await page.getByLabel('N° de série').fill('PW-07-12');
  // Fabriqué en 2010 : la date limite est dépassée, l'équipement est en Fin de vie.
  await page.getByLabel('Fabrication').fill('01/2010');
  await page.getByLabel('Site').selectOption('Aplemont');
  await page.getByRole('button', { name: "Créer l'équipement" }).click();
  await page.getByRole('link', { name: 'Voir la fiche' }).click();

  await expect(page.getByRole('heading', { name: nom })).toBeVisible();
  await verifierPastilles(page, 'Non autorisé', 'Fin de vie');
});
