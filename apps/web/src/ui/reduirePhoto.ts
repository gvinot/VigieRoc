/**
 * Phase D, stockage : « photos réduites sur le téléphone avant envoi ». Le frontend du prototype est
 * celui de la production (D-01). [PROPOSITION H58] Le grand côté est ramené à 1600 px au plus, en
 * JPEG de qualité 0,8 ; une photo plus petite n'est pas agrandie. Une image que le navigateur ne
 * sait pas lire est refusée, avec sa raison. Les limites de H54 restent la garde de l'API.
 */

export const PHOTO_MAX_SIDE = 1600;
export const PHOTO_QUALITY = 0.8;

/** Les dimensions après réduction : le grand côté à `max` au plus, sans agrandir. */
export function reducedSize(
  width: number,
  height: number,
  max: number = PHOTO_MAX_SIDE,
): { width: number; height: number } {
  const side = Math.max(width, height);
  if (side <= max) return { width, height };
  const scale = max / side;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** « IMG_1234.HEIC » devient « IMG_1234.jpg » : le fichier envoyé est un JPEG. */
export function jpegName(name: string): string {
  const base = name.replace(/\.[^./]*$/, '');
  return `${base || 'photo'}.jpg`;
}

/** Une image que le navigateur ne sait pas lire : la photo est refusée, avec cette raison. */
export class UnreadablePhotoError extends Error {
  constructor() {
    super('Le téléphone ne sait pas lire cette image.');
  }
}

/** Dessine l'image réduite et l'encode en JPEG. */
function encode(image: ImageBitmap, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new UnreadablePhotoError());
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new UnreadablePhotoError());
      },
      'image/jpeg',
      PHOTO_QUALITY,
    );
  });
}

/** La photo réduite, prête à partir au stockage. */
export async function reducePhoto(file: File): Promise<File> {
  let image: ImageBitmap;
  try {
    // L'orientation de l'appareil photo est appliquée (EXIF) ; les métadonnées ne partent pas.
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new UnreadablePhotoError();
  }
  try {
    const { width, height } = reducedSize(image.width, image.height);
    const blob = await encode(image, width, height);
    return new File([blob], jpegName(file.name), { type: 'image/jpeg' });
  } finally {
    image.close();
  }
}
