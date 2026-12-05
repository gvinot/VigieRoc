/**
 * INV-07 · Les gabarits d'étiquettes (demande du club du 05/12, [HYPOTHÈSE H88]) : chaque planche
 * tient sur une feuille A4, et chaque étiquette garde le QR, le code entier et le nom du club.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LABEL_SIZE,
  formatText,
  LABEL_FORMATS,
  LABEL_SIZES,
  labelsPerSheet,
  readLabelSize,
} from './gabarits';

const PT_MM = 25.4 / 72;
/** Une chasse de 0,6 em : celle des polices à chasse fixe du design system. */
const MONO_ADVANCE = 0.6;
/** Le plus long code : trois lettres, un tiret, cinq chiffres (D-24). */
const CODE_LENGTH = 'BAU-00011'.length;

describe('Les gabarits', () => {
  it.each([
    // taille, étiquettes par A4, grille
    [10, 160, '10 × 16, 20 × 17,5 mm'],
    [15, 77, '7 × 11, 28,5 × 26 mm'],
    [24, 24, '3 × 8, 70 × 37 mm'],
  ] as const)('QR de %i mm : %i étiquettes par planche A4 (%s)', (size, count, text) => {
    expect(labelsPerSheet(size)).toBe(count);
    expect(formatText(size)).toBe(text);
  });

  it.each(LABEL_SIZES)(
    'QR de %i mm : la planche remplit la feuille A4, marges comprises',
    (size) => {
      const f = LABEL_FORMATS[size];
      expect(f.columns * f.widthMm + 2 * f.marginSideMm).toBeCloseTo(210, 6);
      expect(f.rows * f.heightMm + 2 * f.marginTopMm).toBeCloseTo(297, 6);
    },
  );

  it.each(LABEL_SIZES)(
    'QR de %i mm : le QR, le code entier et le nom tiennent sur l’étiquette',
    (size) => {
      const f = LABEL_FORMATS[size];
      const inner = f.widthMm - 2 * f.paddingMm;
      expect(f.qrMm).toBeLessThanOrEqual(inner);
      expect(CODE_LENGTH * MONO_ADVANCE * f.codePt * PT_MM).toBeLessThanOrEqual(inner);
      // Hauteurs de ligne : 1 pour le code, 1,2 pour le nom (app.css).
      const height = f.qrMm + 2 * f.gapMm + f.codePt * PT_MM + 1.2 * f.clubPt * PT_MM;
      expect(height).toBeLessThanOrEqual(f.heightMm);
    },
  );

  it.each([
    ['', DEFAULT_LABEL_SIZE],
    ['taille=15', 15],
    ['taille=24', 24],
    ['taille=12', DEFAULT_LABEL_SIZE],
    ['taille=x', DEFAULT_LABEL_SIZE],
  ] as const)('l’adresse « %s » → %i mm, 10 mm par défaut', (search, size) => {
    expect(readLabelSize(new URLSearchParams(search))).toBe(size);
  });
});
