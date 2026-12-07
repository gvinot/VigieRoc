/**
 * La zone de visée dans l'image de la caméra (décision du 07/12, [HYPOTHÈSE H140]). La vidéo
 * remplit le viseur (`object-fit: cover`) : une partie de l'image est coupée sur les bords. Le
 * décodage lit l'image en pleine résolution, recadrée sur le cadre de visée et un peu autour ; le
 * toucher de l'image se traduit en point de l'image, pour la mise au point.
 */

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Autour du cadre, la marge lue : un QR un peu décentré se lit encore. */
export const AIM_MARGIN = 1.5;

const valid = (s: Size) => s.width > 0 && s.height > 0;

/** `object-fit: cover` : l'échelle de l'image et son décalage dans le viseur. */
function cover(video: Size, view: Size) {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  return {
    scale,
    offsetX: (view.width - video.width * scale) / 2,
    offsetY: (view.height - video.height * scale) / 2,
  };
}

/**
 * La partie de l'image à décoder, en pixels de la caméra : le cadre de visée (coordonnées dans le
 * viseur), agrandi de `margin` autour de son centre, sans sortir de l'image. Sans tailles connues
 * ou sans cadre, toute l'image.
 */
export function aimRegion(
  video: Size,
  view: Size,
  frame: Rect | undefined,
  margin: number = AIM_MARGIN,
): Rect {
  const full = { x: 0, y: 0, width: video.width, height: video.height };
  if (!valid(video) || !valid(view) || !frame || frame.width <= 0 || frame.height <= 0) {
    return full;
  }
  const { scale, offsetX, offsetY } = cover(video, view);
  const centerX = (frame.x + frame.width / 2 - offsetX) / scale;
  const centerY = (frame.y + frame.height / 2 - offsetY) / scale;
  const halfW = (frame.width * margin) / scale / 2;
  const halfH = (frame.height * margin) / scale / 2;
  // Arrondi vers l'extérieur, sans compter les miettes du calcul en virgule flottante.
  const down = (n: number) => Math.floor(n + 1e-6);
  const up = (n: number) => Math.ceil(n - 1e-6);
  const left = Math.max(0, down(centerX - halfW));
  const top = Math.max(0, down(centerY - halfH));
  const right = Math.min(video.width, up(centerX + halfW));
  const bottom = Math.min(video.height, up(centerY + halfH));
  if (right <= left || bottom <= top) return full;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Un toucher dans le viseur, en point de l'image entre 0 et 1 (`pointsOfInterest`), borné à
 * l'image. Sans tailles connues, le centre.
 */
export function focusPoint(
  video: Size,
  view: Size,
  tap: { readonly x: number; readonly y: number },
): { x: number; y: number } {
  if (!valid(video) || !valid(view)) return { x: 0.5, y: 0.5 };
  const { scale, offsetX, offsetY } = cover(video, view);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return {
    x: clamp((tap.x - offsetX) / scale / video.width),
    y: clamp((tap.y - offsetY) / scale / video.height),
  };
}
