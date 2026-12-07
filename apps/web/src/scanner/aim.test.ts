/**
 * La zone de visée et le point touché, dans l'image de la caméra (décision du 07/12, H140).
 * La vidéo remplit le viseur (`object-fit: cover`) : une partie de l'image est coupée.
 */
import { describe, expect, it } from 'vitest';
import { aimRegion, focusPoint } from './aim';
import { cameraRank, findStoredCamera, nextCamera, orderRearCameras } from './cameras';

const hd = { width: 1920, height: 1080 };
// Un téléphone en portrait : 390 × 600 ; l'image paysage est coupée à gauche et à droite.
const portrait = { width: 390, height: 600 };
// Le cadre de 240 px, au centre du viseur.
const frame = { x: 75, y: 180, width: 240, height: 240 };

describe('aimRegion', () => {
  it.each([
    // Échelle 600 / 1080 : 240 px à l'écran font 432 px de l'image, 648 avec la marge de 1,5.
    [
      'le cadre au centre, avec sa marge',
      hd,
      portrait,
      frame,
      1.5,
      { x: 636, y: 216, width: 648, height: 648 },
    ],
    ['sans marge', hd, portrait, frame, 1, { x: 744, y: 324, width: 432, height: 432 }],
    [
      'une marge qui sort de l’image : bornée',
      hd,
      portrait,
      frame,
      4,
      { x: 96, y: 0, width: 1728, height: 1080 },
    ],
    [
      'sans cadre : toute l’image',
      hd,
      portrait,
      undefined,
      1.5,
      { x: 0, y: 0, width: 1920, height: 1080 },
    ],
    [
      'vidéo pas encore lue : toute l’image (vide)',
      { width: 0, height: 0 },
      portrait,
      frame,
      1.5,
      { x: 0, y: 0, width: 0, height: 0 },
    ],
    [
      'viseur sans taille : toute l’image',
      hd,
      { width: 0, height: 0 },
      frame,
      1.5,
      { x: 0, y: 0, width: 1920, height: 1080 },
    ],
  ] as const)('%s', (_label, video, view, aim, margin, expected) => {
    expect(aimRegion(video, view, aim, margin)).toEqual(expected);
  });
});

describe('focusPoint', () => {
  it.each([
    ['le centre du viseur', { x: 195, y: 300 }, { x: 0.5, y: 0.5 }],
    ['le haut du viseur', { x: 195, y: 0 }, { x: 0.5, y: 0 }],
    ['hors de l’image : borné', { x: -500, y: 900 }, { x: 0, y: 1 }],
  ])('%s', (_label, tap, expected) => {
    const point = focusPoint(hd, portrait, tap);
    expect(point.x).toBeCloseTo(expected.x, 3);
    expect(point.y).toBeCloseTo(expected.y, 3);
  });

  it('sans tailles : le centre', () => {
    expect(focusPoint({ width: 0, height: 0 }, portrait, { x: 1, y: 1 })).toEqual({
      x: 0.5,
      y: 0.5,
    });
  });
});

describe('Le choix de la caméra arrière (H139)', () => {
  it.each([
    ['camera2 0, facing back', 0],
    ['Back Camera', 0],
    ['Caméra arrière', 0],
    ['Back Dual Camera', 1],
    ['Back Triple Camera', 1],
    ['Back Ultra Wide Camera', 2],
    ['Back Telephoto Camera', 2],
    ['Caméra arrière grand angle', 2],
    ['Macro camera, facing back', 2],
  ])('le rang de « %s » : %i', (label, rank) => {
    expect(cameraRank(label)).toBe(rank);
  });

  it('les caméras arrière, la principale d’abord ; la caméra avant et les noms vides écartés', () => {
    const devices = [
      { deviceId: 'a', label: 'camera2 2, facing back' },
      { deviceId: 'b', label: 'camera2 1, facing front' },
      { deviceId: 'c', label: 'camera2 0, facing back' },
      { deviceId: 'd', label: '' },
      { deviceId: 'e', label: 'Back Ultra Wide Camera' },
    ];
    expect(orderRearCameras(devices).map((d) => d.deviceId)).toEqual(['c', 'a', 'e']);
  });

  it('« Changer de caméra » fait le tour ; une seule caméra, pas de suivante', () => {
    const cams = [
      { deviceId: 'a', label: 'A back' },
      { deviceId: 'b', label: 'B back' },
    ];
    expect(nextCamera(cams, 'a')?.deviceId).toBe('b');
    expect(nextCamera(cams, 'b')?.deviceId).toBe('a');
    expect(nextCamera(cams, undefined)?.deviceId).toBe('a');
    expect(nextCamera(cams.slice(0, 1), 'a')).toBeUndefined();
  });

  it('la caméra gardée se retrouve par identifiant, sinon par nom', () => {
    const cams = [{ deviceId: 'nouveau', label: 'Back Camera' }];
    expect(findStoredCamera(cams, { deviceId: 'ancien', label: 'Back Camera' })).toBe(cams[0]);
    expect(findStoredCamera(cams, { deviceId: 'ancien', label: 'Autre' })).toBeUndefined();
    expect(findStoredCamera(cams, undefined)).toBeUndefined();
  });
});
