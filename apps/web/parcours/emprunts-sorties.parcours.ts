/**
 * Décisions du 12/12 (phase B, fin de la section 11, « Emprunts sans sortie » et « Pastilles de
 * nombre ») : tout prêt perso est une sortie perso ; l'état de chaque sortie, calculé par l'API ;
 * les tris Sortie et Emprunteur de l'inventaire ; une pastille de nombre qui baisse quand une
 * demande est acceptée.
 *
 * Le jeu fictif : la Sortie couenne, finie, son matériel pas rendu (« À récupérer ») ; la Sortie
 * falaise, validée, rien de remis (« À remettre ») ; trois prêts perso en cours sans réservation,
 * qui ont reçu leur sortie (H. Lambert, L. Bernard, J. Roche).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { changerDeProfil, demarrer, jourIso, ouvrir, saisirCode } from './outils';

/** Une ligne de l'onglet Sorties d'Opérations, par son titre. */
function sortie(page: Page, titre: string): Locator {
  return page
    .getByRole('list', { name: 'Sorties' })
    .getByRole('listitem')
    .filter({ hasText: titre });
}

/** Choisit un tri dans la feuille « Trier par » de l'inventaire. */
async function trier(page: Page, tri: string): Promise<void> {
  await page.getByRole('button', { name: /^Trier, actuellement/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Trier par' });
  await feuille.getByRole('button', { name: tri }).click();
  // L'espace avant les deux-points est insécable (Rédaction du design system).
  await expect(
    page.getByRole('button', { name: new RegExp(`^Trier, actuellement.*${tri.toLowerCase()}$`) }),
  ).toBeVisible();
}

/** L'intitulé d'une section de l'inventaire trié par sortie ou par emprunteur. */
function section(page: Page, titre: string): Locator {
  return page
    .getByRole('list', { name: 'Équipements' })
    .getByRole('listitem')
    .filter({ hasText: new RegExp(`^${titre}$`) });
}

test('12/12 : un prêt perso sans réservation apparaît dans Sorties, avec les pastilles d’état', async ({
  page,
}) => {
  // A. Roux prête un baudrier à Thomas Perrin, sans réservation.
  await demarrer(page, 'A. Roux', '/scanner');
  await saisirCode(page, 'BAU-00004', 'Ouvrir la fiche');
  await page.getByRole('button', { name: 'Prêter' }).click();
  await page.getByRole('button', { name: 'Continuer avec 1 équipement' }).click();
  await expect(page.getByText('Étape 2 sur 3 · Emprunteur')).toBeVisible();
  await page.getByLabel('Adhérent').fill('Perrin');
  await page.getByRole('radio', { name: /Thomas Perrin/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Date de retour').fill(jourIso(7));
  await page.getByRole('button', { name: "Valider l'emprunt" }).click();
  await expect(page.getByText('1 équipement prêté à Thomas Perrin')).toBeVisible();

  // Le prêt a sa sortie perso, « Sortie perso de T. Perrin », en cours.
  await ouvrir(page, '/operations/sorties');
  await page.getByRole('button', { name: 'Toutes' }).click();
  const perrin = sortie(page, 'Sortie perso de T. Perrin');
  await expect(perrin).toContainText('Perso');
  await expect(perrin).toContainText('En cours');

  // Les deux autres états : le matériel à remettre, le matériel à récupérer.
  await expect(sortie(page, 'Sortie falaise')).toContainText('À remettre');
  await expect(sortie(page, 'Sortie couenne')).toContainText('À récupérer');
  // Le prêt en retard du jeu fictif, fait sans réservation, est aussi dans Sorties.
  await expect(sortie(page, 'Sortie perso de H. Lambert')).toContainText('À récupérer');

  // La fiche de la sortie perso : son matériel prêté, son état.
  await perrin.getByRole('button').click();
  await expect(
    page.getByRole('heading', { name: 'Sortie perso de T. Perrin', level: 2 }),
  ).toBeVisible();
  await expect(page.getByText('En cours', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Matériel prêté' })).toBeVisible();
});

test('12/12 : l’inventaire trié par sortie, puis par emprunteur', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/inventaire');

  await trier(page, 'Sortie');
  await expect(section(page, 'Sortie couenne')).toBeVisible();
  await expect(section(page, 'Sortie perso de H. Lambert')).toBeVisible();
  // Les équipements qui ne sont pas empruntés, en fin de liste.
  await expect(section(page, 'Non emprunté')).toBeVisible();

  await trier(page, 'Emprunteur');
  await expect(section(page, 'Hugo Lambert')).toBeVisible();
  await expect(section(page, 'Léa Bernard')).toBeVisible();
  await expect(section(page, 'Non emprunté')).toBeVisible();
});

test('15/12 : la carte « Empruntés » de l’Accueil ouvre l’inventaire trié par sortie, ou par emprunteur', async ({
  page,
}) => {
  // Décision de Guillaume du 15/12 : plus d'onglets « Emprunts par sortie / par emprunteur » ;
  // la carte a deux parties, comme des vues filtrées favorites.
  await demarrer(page, 'A. Roux', '/accueil');
  await expect(page.getByRole('tab', { name: /^Emprunts par/ })).toHaveCount(0);
  await page.getByRole('link', { name: /^Empruntés, \d+, par sortie$/ }).click();
  await page.waitForURL(
    (url) => url.pathname === '/inventaire' && url.search === '?availability=on_loan&sort=outing',
  );
  await expect(section(page, 'Sortie couenne')).toBeVisible();

  await ouvrir(page, '/accueil');
  await page.getByRole('link', { name: /^Empruntés, \d+, par emprunteur$/ }).click();
  await page.waitForURL(
    (url) => url.pathname === '/inventaire' && url.search === '?availability=on_loan&sort=borrower',
  );
  await expect(section(page, 'Léa Bernard')).toBeVisible();
});

test('12/12 : sans borrower.read, pas de tri Emprunteur', async ({ page }) => {
  await demarrer(page, 'J. Durand', '/inventaire');
  await page.getByRole('button', { name: /^Trier, actuellement/ }).click();
  const tris = page.getByRole('dialog', { name: 'Trier par' }).getByRole('group');
  await expect(tris.getByRole('button', { name: 'Sortie' })).toBeVisible();
  await expect(tris.getByRole('button', { name: 'Emprunteur' })).toHaveCount(0);
});

/** Le nombre « à traiter » que porte le nom d'un lien ou d'un onglet ; 0 s'il n'en porte pas. */
async function aTraiter(element: Locator): Promise<number> {
  const texte = (await element.getAttribute('aria-label')) ?? '';
  const nombre = /, (\d+) à traiter/.exec(texte);
  return nombre ? Number(nombre[1]) : 0;
}

test('12/12 : la pastille de nombre baisse quand on accepte une demande', async ({ page }) => {
  // N. Girard demande deux casques pour une sortie dans vingt jours.
  await demarrer(page, 'N. Girard', '/reserver');
  await page.getByLabel('Du').fill(jourIso(20));
  await page.getByLabel('Au').fill(jourIso(21));
  await page
    .getByRole('group', { name: 'Sites de retrait' })
    .getByRole('button', { name: 'Louis Blanc' })
    .click();
  await page.getByLabel('Lieu de la sortie').fill('Calanques de Marseille');
  await page
    .getByRole('list', { name: 'Quantités à réserver' })
    .getByRole('button', { name: /^Casques\s: ajouter$/ })
    .click();
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByRole('heading', { name: 'En attente d’acceptation' })).toBeVisible();

  // A. Roux : la barre du bas et l'onglet Sorties comptent la demande à accepter.
  await changerDeProfil(page, 'A. Roux');
  await ouvrir(page, '/operations/sorties');
  const operations = page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: /^Opérations, \d+ à traiter$/ });
  const onglet = page
    .getByRole('tablist', { name: 'Files de travail' })
    .getByRole('tab', { name: /^Sorties, \d+ à traiter$/ });
  await expect(operations).toBeVisible();
  await expect(onglet).toBeVisible();
  const avantBarre = await aTraiter(operations);
  const avantOnglet = await aTraiter(onglet);
  expect(avantOnglet).toBeGreaterThan(0);
  expect(avantBarre).toBeGreaterThanOrEqual(avantOnglet);

  // Il accepte : la sortie, dans vingt jours, n'est pas encore à remettre (Q87 : une semaine avant).
  await page.getByRole('button', { name: /À accepter/ }).click();
  await page.getByRole('button', { name: /Nina Girard/ }).click();
  await page.getByRole('button', { name: "Accepter, lieu d'emprunt Louis Blanc" }).click();
  await expect(page.getByRole('heading', { name: 'Réservation acceptée', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page.getByText('Rien à accepter.')).toBeVisible();

  const apres = (n: number, nom: string) => (n > 0 ? `${nom}, ${String(n)} à traiter` : nom);
  await expect(
    page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', {
      name: apres(avantBarre - 1, 'Opérations'),
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('tablist', { name: 'Files de travail' }).getByRole('tab', {
      name: apres(avantOnglet - 1, 'Sorties'),
      exact: true,
    }),
  ).toBeVisible();
});
