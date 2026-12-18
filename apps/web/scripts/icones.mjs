/**
 * Les icônes de PeakMat (décision du club du 18/12, design system Logo) : le monogramme PM au
 * mousqueton, version brun (blanc, sable #CFC3BF) sur le brun #584D4B. Le symbole vient tel quel
 * de docs/design-system/assets/peakmat-symbole.svg ; seules ses couleurs sont posées, et sa
 * place dans le carré.
 * - icone.svg : écran d'accueil et manifeste (« any »), le symbole sur 75 % du carré ;
 * - icone-masquable.svg : manifeste (« maskable »), le symbole dans le cercle central de 80 %
 *   que tout masque garde ;
 * - favicon.svg : onglet du navigateur, coins arrondis.
 * Le dessin est centré dans le carré, d'après son cadre mesuré par le Chromium de Playwright,
 * qui rend ensuite les PNG. Relancer après un changement du symbole : node scripts/icones.mjs
 * (depuis apps/web).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dossier = new URL('../public/icones/', import.meta.url);
const source = new URL('../../../docs/design-system/assets/peakmat-symbole.svg', import.meta.url);

/** Version brun (Logo.md) : blanc, sable, et le fond brun sous le symbole. */
const BRUN = '#584D4B';
const SABLE = '#CFC3BF';
const BLANC = '#FFFFFF';

/** Les tracés du symbole, couleurs posées : les variables CSS ne valent rien dans une icône. */
const dessin = readFileSync(source, 'utf8')
  .replace(/^<svg[^>]*>\s*/, '')
  .replace(/\s*<\/svg>\s*$/, '')
  .replaceAll('var(--marque-accent, currentColor)', SABLE)
  .replaceAll('var(--marque-fond, #FFF)', BRUN)
  .replaceAll('currentColor', BLANC);

const icones = [
  // fichier, échelle du symbole, coins arrondis
  ['icone.svg', 0.75, 0],
  ['icone-masquable.svg', 0.6, 0],
  ['favicon.svg', 0.8, 12],
];

const sorties = [
  ['favicon.svg', 'favicon-32.png', 32],
  ['icone.svg', 'apple-touch-icon.png', 180],
  ['icone.svg', 'icone-192.png', 192],
  ['icone.svg', 'icone-512.png', 512],
  ['icone-masquable.svg', 'icone-masquable-192.png', 192],
  ['icone-masquable.svg', 'icone-masquable-512.png', 512],
];

const arrondi = (n) => Math.round(n * 100) / 100;

const navigateur = await chromium.launch();
const page = await navigateur.newPage();

// Le cadre du dessin dans ses 64 × 64, pour le centrer dans le carré.
await page.setContent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g>${dessin}</g></svg>`,
);
const cadre = await page
  .locator('g')
  .first()
  .evaluate((g) => {
    const b = g.getBBox();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  });
const centreX = cadre.x + cadre.width / 2;
const centreY = cadre.y + cadre.height / 2;

for (const [fichier, echelle, rayon] of icones) {
  const tx = arrondi(32 - echelle * centreX);
  const ty = arrondi(32 - echelle * centreY);
  const coins = rayon ? ` rx="${String(rayon)}"` : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64"${coins} fill="${BRUN}"/>` +
    `<g transform="translate(${String(tx)} ${String(ty)}) scale(${String(echelle)})">` +
    `${dessin.replace(/\n/g, '')}</g></svg>\n`;
  writeFileSync(new URL(fichier, dossier), svg);
}

for (const [sourceSvg, cible, taille] of sorties) {
  const svg = readFileSync(new URL(sourceSvg, dossier), 'utf8').replace(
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
