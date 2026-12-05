/**
 * INV-07 · Les gabarits de la planche d'étiquettes, un par taille de QR (demande du club du 05/12 :
 * 10, 15 ou 24 mm, 10 mm par défaut). La taille du QR comprend sa zone de silence. Le code et le
 * nom du club restent sous le QR ; aux petites tailles leur corps diminue, et le nom se coupe
 * sur une ligne s'il dépasse l'étiquette.
 *
 * [HYPOTHÈSE H88] Les grilles sont les nôtres, sur une feuille A4 : 24 mm reprend le gabarit
 * 3 × 8 de 70 × 37 mm (H77), sans marge sur les côtés ; 10 et 15 mm gardent 5 mm de marge tout
 * autour, que toutes les imprimantes savent imprimer, pour une feuille à découper ou une planche
 * d'étiquettes du commerce de même pas. Le club confirmera la planche achetée.
 */

export const LABEL_SIZES = [10, 15, 24] as const;
export type LabelSize = (typeof LABEL_SIZES)[number];

export const DEFAULT_LABEL_SIZE: LabelSize = 10;

export interface LabelFormat {
  /** Côté du QR, zone de silence comprise, en mm. */
  readonly qrMm: number;
  readonly columns: number;
  readonly rows: number;
  /** Une étiquette, en mm. */
  readonly widthMm: number;
  readonly heightMm: number;
  /** La marge de la feuille, en haut et en bas, puis sur les côtés, en mm. */
  readonly marginTopMm: number;
  readonly marginSideMm: number;
  /** Le retrait du contenu sur les côtés de l'étiquette, puis l'écart entre QR, code et nom. */
  readonly paddingMm: number;
  readonly gapMm: number;
  /** Le corps du code et du nom du club, en points. */
  readonly codePt: number;
  readonly clubPt: number;
}

export const LABEL_FORMATS: Readonly<Record<LabelSize, LabelFormat>> = {
  10: {
    qrMm: 10,
    columns: 10,
    rows: 16,
    widthMm: 20,
    heightMm: 17.5,
    marginTopMm: 8.5,
    marginSideMm: 5,
    paddingMm: 1,
    gapMm: 0.5,
    codePt: 6,
    clubPt: 4.5,
  },
  15: {
    qrMm: 15,
    columns: 7,
    rows: 11,
    widthMm: 28.5,
    heightMm: 26,
    marginTopMm: 5.5,
    marginSideMm: 5.25,
    paddingMm: 1.5,
    gapMm: 0.75,
    codePt: 8,
    clubPt: 6,
  },
  24: {
    qrMm: 24,
    columns: 3,
    rows: 8,
    widthMm: 70,
    heightMm: 37,
    marginTopMm: 0.5,
    marginSideMm: 0,
    paddingMm: 3,
    gapMm: 1,
    codePt: 12,
    clubPt: 8,
  },
};

/** Le nombre d'étiquettes d'une planche A4. */
export const labelsPerSheet = (size: LabelSize): number =>
  LABEL_FORMATS[size].columns * LABEL_FORMATS[size].rows;

/** La taille de l'adresse (`taille=15`), 10 mm sinon. */
export function readLabelSize(params: URLSearchParams): LabelSize {
  const value = Number(params.get('taille'));
  return LABEL_SIZES.find((s) => s === value) ?? DEFAULT_LABEL_SIZE;
}

/** « 3 × 8, 70 × 37 mm » : la grille d'une planche, en mots. */
export function formatText(size: LabelSize): string {
  const f = LABEL_FORMATS[size];
  const mm = (n: number) => String(n).replace('.', ',');
  return `${String(f.columns)} × ${String(f.rows)}, ${mm(f.widthMm)} × ${mm(f.heightMm)} mm`;
}
