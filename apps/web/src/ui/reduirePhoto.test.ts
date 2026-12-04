// @vitest-environment jsdom
/**
 * Phase D, stockage : la photo réduite sur le téléphone avant l'envoi ([PROPOSITION H58]). Tests
 * par tables de cas ; jsdom ne lit pas les images, d'où le faux lecteur de src/test/images.ts.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { installImageStubs } from '../test/images';
import {
  PHOTO_MAX_SIDE,
  UnreadablePhotoError,
  jpegName,
  reducePhoto,
  reducedSize,
} from './reduirePhoto';

beforeAll(() => {
  installImageStubs();
});

describe('Le grand côté ramené à 1600 px au plus, sans agrandir', () => {
  it.each([
    // largeur, hauteur, après
    [4000, 3000, [1600, 1200]],
    [3000, 4000, [1200, 1600]],
    [4032, 3024, [1600, 1200]],
    [1601, 900, [1600, 899]],
    [1600, 1200, [1600, 1200]],
    [800, 600, [800, 600]],
    [12000, 1, [1600, 1]],
  ] as const)('%i × %i → %j', (width, height, [w, h]) => {
    expect(reducedSize(width, height)).toEqual({ width: w, height: h });
  });

  it('le grand côté ne dépasse jamais la limite, et rien n’est agrandi', () => {
    for (const width of [1, 799, 1600, 1601, 3000, 9999]) {
      for (const height of [1, 600, 1600, 2400, 9999]) {
        const after = reducedSize(width, height);
        expect(Math.max(after.width, after.height)).toBeLessThanOrEqual(PHOTO_MAX_SIDE);
        expect(after.width).toBeLessThanOrEqual(width);
        expect(after.height).toBeLessThanOrEqual(height);
      }
    }
  });
});

describe('Le fichier envoyé est un JPEG', () => {
  it.each([
    ['IMG_1234.HEIC', 'IMG_1234.jpg'],
    ['coque.png', 'coque.jpg'],
    ['coque.jpg', 'coque.jpg'],
    ['photo.de.la.coque.webp', 'photo.de.la.coque.jpg'],
    ['sans-extension', 'sans-extension.jpg'],
    ['.heic', 'photo.jpg'],
    ['', 'photo.jpg'],
  ])('%s → %s', (name, expected) => {
    expect(jpegName(name)).toBe(expected);
  });

  it.each([
    // fichier, dimensions du JPEG produit
    ['grande-4000x3000.heic', '1600x1200'],
    ['portrait-3024x4032.png', '1200x1600'],
    ['petite-800x600.webp', '800x600'],
  ])('%s → JPEG %s, qualité 0,8', async (name, size) => {
    const reduced = await reducePhoto(new File(['x'], name, { type: 'image/heic' }));
    expect(reduced.type).toBe('image/jpeg');
    expect(reduced.name).toBe(jpegName(name));
    expect(await reduced.text()).toBe(`jpeg ${size}`);
  });

  it('une image que le navigateur ne sait pas lire est refusée, avec sa raison', async () => {
    const attempt = reducePhoto(new File(['x'], 'illisible.jpg', { type: 'image/jpeg' }));
    await expect(attempt).rejects.toBeInstanceOf(UnreadablePhotoError);
    await expect(attempt).rejects.toThrow('Le téléphone ne sait pas lire cette image.');
  });
});
