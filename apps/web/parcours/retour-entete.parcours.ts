/**
 * Le bouton Retour de l'en-tête (design system, EnTete, mis à jour le 06/12 ; [VALIDÉ le 06/12],
 * H99). Le tour des écrans : les racines de la barre du bas n'ont pas de Retour ; tout autre écran
 * en a un, qui revient à l'écran précédent, ou à l'écran parent s'il a été ouvert directement.
 * Quitter une saisie par Retour demande la même confirmation que le geste retour du téléphone.
 */
import { expect, test, type Page } from '@playwright/test';
import { changerDeProfil, charger, demarrer, ouvrir, saisirCode } from './outils';

const enTete = (page: Page) => page.getByRole('banner');
const retour = (page: Page) => enTete(page).getByRole('button', { name: 'Retour' });

/** L'adresse affichée, sans l'origine. */
const adresse = (page: Page) => {
  const url = new URL(page.url());
  return `${url.pathname}${url.search}`;
};

/** Ouvre l'écran directement, comme un lien ou un QR, puis Retour : on arrive au parent. */
async function retourDepuis(page: Page, depart: string, parent: string): Promise<void> {
  await ouvrir(page, depart);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await retour(page).click();
  await page.waitForURL((url) => url.pathname === parent);
}

/**
 * L'adresse du premier élément d'une file de travail, ouvert depuis la file ; parmi les lignes qui
 * portent ce texte, s'il est donné (la file Sorties mêle sorties officielles et perso).
 */
async function premierElement(
  page: Page,
  file: string,
  prefixe: string,
  texte?: string,
): Promise<string> {
  await ouvrir(page, file);
  const lignes = page.getByRole('main').getByRole('listitem');
  await (texte ? lignes.filter({ hasText: texte }) : lignes).getByRole('button').first().click();
  await page.waitForURL((url) => url.pathname.startsWith(prefixe));
  return new URL(page.url()).pathname;
}

test('Retour : les racines de la barre du bas n’en ont pas, le logo PeakMat y est', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/accueil');
  const racines = ['/accueil', '/inventaire', '/operations', '/operations/anomalies', '/plus'];
  for (const racine of racines) {
    await ouvrir(page, racine);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(retour(page), racine).toHaveCount(0);
    const logo = enTete(page).getByRole('img', { name: 'PeakMat' });
    await expect(logo, racine).toBeVisible();
    // Le symbole en 36 px (décision du club du 18/12, design system Logo).
    expect(await logo.boundingBox(), racine).toMatchObject({ width: 36, height: 36 });
  }
  await ouvrir(page, '/operations/sorties');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(retour(page)).toHaveCount(0);
  await changerDeProfil(page, 'A. Leroy');
  await ouvrir(page, '/operations/rebuts');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(retour(page)).toHaveCount(0);
});

test('Retour : chaque écran ouvert directement mène à son parent', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/accueil');
  const ecrans: [string, string][] = [
    ['/scanner', '/accueil'],
    ['/fiche/BAU-00001', '/inventaire'],
    ['/equipement/BAU-00001/historique', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/signalement', '/fiche/BAU-00001'],
    ['/inventaire/nouveau', '/inventaire'],
    ['/etiquettes', '/inventaire'],
    ['/pret', '/scanner'],
    // Décision du 12/12 : le retour part de l'onglet Sorties ([HYPOTHÈSE H210]).
    ['/retour', '/operations/sorties'],
    ['/sac', '/inventaire'],
    ['/sac/deplacer', '/sac'],
    ['/controle', '/operations'],
    ['/sorties/nouvelle', '/operations/sorties'],
    ['/demonstration', '/plus'],
    // Un « Écran à venir » mène à l'Accueil.
    ['/parametres', '/accueil'],
  ];
  for (const [depart, parent] of ecrans) await retourDepuis(page, depart, parent);

  // Les écrans d'une file de travail mènent à leur file.
  const anomalie = await premierElement(page, '/operations/anomalies', '/anomalies/');
  await retourDepuis(page, anomalie, '/operations/anomalies');
  const sortie = await premierElement(page, '/operations/sorties', '/sorties/', 'Officielle');
  await retourDepuis(page, sortie, '/operations/sorties');
  await changerDeProfil(page, 'A. Leroy');
  const rebut = await premierElement(page, '/operations/rebuts', '/rebuts/');
  await retourDepuis(page, rebut, '/operations/rebuts');
});

test('Retour : une page rechargée sur une fiche mène à l’Inventaire', async ({ page }) => {
  // A. Roux est le profil par défaut : la page peut s'ouvrir telle quelle, sans passer par Plus.
  await charger(page, '/fiche/BAU-00001');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('BAU-00001');
  await retour(page).click();
  await page.waitForURL((url) => url.pathname === '/inventaire');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventaire');
});

test('Retour : depuis l’inventaire filtré, la fiche revient à l’inventaire et à ses filtres', async ({
  page,
}) => {
  await demarrer(page, 'A. Roux', '/inventaire?availability=on_loan');
  const liste = page.getByRole('list', { name: 'Équipements' });
  await liste.getByRole('link').first().click();
  await page.waitForURL((url) => url.pathname.startsWith('/fiche/'));
  await retour(page).click();
  await page.waitForURL((url) => url.pathname === '/inventaire');
  expect(adresse(page)).toBe('/inventaire?availability=on_loan');
});

test('Retour : quitter une saisie demande la même confirmation que le geste retour', async ({
  page,
}) => {
  // Par l'application : le geste retour ne se bloque que vers un écran qu'elle a ouvert.
  await demarrer(page, 'A. Roux', '/scanner');
  await saisirCode(page, 'BAU-00004', 'Ouvrir la fiche');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('BAU-00004');
  await page.getByRole('button', { name: 'Prêter' }).click();
  await expect(page.getByText('Étape 1 sur 3 · Matériel')).toBeVisible();

  // Par le bouton Retour de l'en-tête.
  await retour(page).click();
  const feuille = page.getByRole('dialog', { name: "Quitter l'emprunt ?" });
  await expect(feuille).toBeVisible();
  await feuille.getByRole('button', { name: "Continuer l'emprunt" }).click();
  await expect(feuille).toBeHidden();
  expect(adresse(page)).toBe('/equipement/BAU-00004/pret');

  // Par le geste retour du téléphone : la même feuille.
  await page.goBack();
  await expect(feuille).toBeVisible();
  await feuille.getByRole('button', { name: 'Quitter sans prêter' }).click();
  await page.waitForURL((url) => url.pathname === '/fiche/BAU-00004');
});
