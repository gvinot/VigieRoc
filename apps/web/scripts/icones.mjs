/**
 * Les icônes PNG de PeakMat (décision du club du 06/12), rendues depuis les SVG de
 * public/icones par le Chromium de Playwright : symbole blanc sur brun #584D4B.
 * - icone.svg : écran d'accueil et manifeste (« any »), le symbole sur 75 % du carré ;
 * - icone-masquable.svg : manifeste (« maskable »), le symbole dans le cercle central de 80 %
 *   que tout masque garde ;
 * - favicon.svg : onglet du navigateur, coins arrondis.
 * Relancer après un changement des SVG : node scripts/icones.mjs (depuis apps/web).
 */
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dossier = new URL('../public/icones/', import.meta.url);
const sorties = [
  ['favicon.svg', 'favicon-32.png', 32],
  ['icone.svg', 'apple-touch-icon.png', 180],
  ['icone.svg', 'icone-192.png', 192],
  ['icone.svg', 'icone-512.png', 512],
  ['icone-masquable.svg', 'icone-masquable-192.png', 192],
  ['icone-masquable.svg', 'icone-masquable-512.png', 512],
];

const navigateur = await chromium.launch();
const page = await navigateur.newPage();
for (const [source, cible, taille] of sorties) {
  const svg = readFileSync(new URL(source, dossier), 'utf8').replace(
    '<svg ',
    `<svg width="${taille}" height="${taille}" `,
  );
  await page.setViewportSize({ width: taille, height: taille });
  await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${svg}`);
  await page.locator('svg').screenshot({
    path: fileURLToPath(new URL(cible, dossier)),
    omitBackground: true,
  });
}
await navigateur.close();
