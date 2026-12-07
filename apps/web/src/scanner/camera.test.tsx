// @vitest-environment jsdom
/**
 * Décision du 07/12 ([HYPOTHÈSE H139 à H142]) et [PROPOSITION du 07/12, H127] : la caméra
 * principale avec la mise au point continue, « Changer de caméra » et le choix gardé, le
 * BarcodeDetector du navigateur ou zxing, au moins 8 lectures par seconde, toucher pour la mise au
 * point, « ×2 » et le conseil après 3 s. Les caméras sont simulées : jsdom n'en a pas. Avec et sans
 * BarcodeDetector, une ou plusieurs caméras arrière, avec et sans mise au point continue ; rien ne
 * casse si le téléphone ne permet rien de tout cela. Le vrai comportement se vérifie sur téléphone.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetQrDecoder } from './decoder';
import {
  forgetSessionCamera,
  SCAN_INTERVAL_MS,
  SHARP_BOUNDS,
  STALE_AFTER_MS,
  useQrCamera,
} from './useQrCamera';

const zxing = vi.hoisted(() => ({
  detect: vi.fn(() => Promise.resolve([] as { rawValue: string }[])),
}));
vi.mock('barcode-detector/ponyfill', () => ({
  BarcodeDetector: class {
    detect() {
      return zxing.detect();
    }
  },
  prepareZXingModule: () => undefined,
}));

interface FakeCamera {
  readonly deviceId: string;
  readonly label: string;
  /** Les capacités ; absentes, la piste n'a pas getCapabilities (Firefox, anciens Safari). */
  readonly capabilities?: Record<string, unknown>;
  readonly settings?: Record<string, unknown>;
}

type FakeTrack = ReturnType<typeof trackOf>;
function trackOf(camera: FakeCamera) {
  return {
    label: camera.label,
    stop: vi.fn(),
    applyConstraints: vi.fn<(constraints: unknown) => Promise<void>>(() => Promise.resolve()),
    getSettings: () => ({
      deviceId: camera.deviceId,
      width: 1920,
      height: 1080,
      ...camera.settings,
    }),
    ...(camera.capabilities ? { getCapabilities: () => camera.capabilities } : {}),
  };
}

/**
 * Le téléphone simulé : ses caméras, celle que le navigateur donne pour « arrière », et ce qu'il
 * permet. Chaque ouverture rend une piste neuve, gardée dans `opened`.
 */
function fakePhone({
  cameras,
  defaultCamera = cameras[0],
  refuseSharp = false,
  enumerate = true,
  pointsOfInterest = false,
}: {
  cameras: FakeCamera[];
  defaultCamera?: FakeCamera | undefined;
  refuseSharp?: boolean;
  enumerate?: boolean;
  pointsOfInterest?: boolean;
}) {
  const opened: { camera: FakeCamera; track: FakeTrack }[] = [];
  const getUserMedia = vi.fn((constraints: MediaStreamConstraints) => {
    const video = constraints.video as MediaTrackConstraints;
    if (refuseSharp && video.width !== undefined) {
      return Promise.reject(new DOMException('1280 × 720 impossible', 'OverconstrainedError'));
    }
    const exact = (video.deviceId as { exact?: string } | undefined)?.exact;
    const camera = exact === undefined ? defaultCamera : cameras.find((c) => c.deviceId === exact);
    if (!camera) return Promise.reject(new DOMException('absente', 'NotFoundError'));
    const track = trackOf(camera);
    opened.push({ camera, track });
    return Promise.resolve({ getTracks: () => [track], getVideoTracks: () => [track] });
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia,
      getSupportedConstraints: () => (pointsOfInterest ? { pointsOfInterest: true } : {}),
      ...(enumerate
        ? {
            enumerateDevices: () =>
              Promise.resolve([
                ...cameras.map((c) => ({
                  kind: 'videoinput',
                  deviceId: c.deviceId,
                  label: c.label,
                })),
                { kind: 'audioinput', deviceId: 'micro', label: 'Micro' },
              ]),
          }
        : {}),
    },
  });
  const last = () => {
    const found = opened.at(-1);
    if (!found) throw new Error('Aucune caméra ouverte');
    return found;
  };
  return { getUserMedia, opened, last };
}

const continuous = { focusMode: ['manual', 'continuous'], zoom: { min: 1, max: 8 } };
const fixed = { focusMode: ['fixed'] };
const main: FakeCamera = {
  deviceId: 'cam0',
  label: 'camera2 0, facing back',
  capabilities: continuous,
};
const ultraWide: FakeCamera = {
  deviceId: 'cam2',
  label: 'camera2 2, facing back',
  capabilities: fixed,
};
const front: FakeCamera = {
  deviceId: 'cam1',
  label: 'camera2 1, facing front',
  capabilities: continuous,
};

function start({ readable = false }: { readable?: boolean } = {}) {
  // La même référence d'un rendu à l'autre, comme useRef.
  const video = document.createElement('video');
  if (readable) Object.defineProperty(video, 'readyState', { value: 4 });
  const ref = { current: video };
  const onCode = vi.fn();
  const hook = renderHook(() => useQrCamera(ref, { paused: false, onCode }));
  return { ...hook, onCode, video };
}

const running = async (result: { current: { status: string } }) => {
  await vi.waitFor(() => {
    expect(result.current.status).toBe('running');
  });
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  // jsdom n'a pas de canevas : l'image se lit alors entière, sans recadrage.
  HTMLCanvasElement.prototype.getContext = () => null;
  window.localStorage.clear();
  forgetSessionCamera();
  forgetQrDecoder();
  zxing.detect.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  Reflect.deleteProperty(globalThis, 'BarcodeDetector');
});

describe('Une seule caméra arrière', () => {
  it('nette de près, avec la mise au point continue ; pas de « Changer de caméra »', async () => {
    const phone = fakePhone({ cameras: [main, front] });
    const { result } = start();
    await running(result);
    expect(phone.getUserMedia).toHaveBeenCalledTimes(1);
    expect(phone.getUserMedia.mock.calls[0]?.[0]).toEqual({
      video: { facingMode: { ideal: 'environment' }, ...SHARP_BOUNDS },
      audio: false,
    });
    expect(phone.last().track.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ focusMode: 'continuous' }],
    });
    expect(result.current.canSwitchCamera).toBe(false);
    expect(result.current.diagnostic).toMatchObject({
      cameraLabel: 'camera2 0, facing back',
      rearCameras: 1,
      resolution: { width: 1920, height: 1080 },
      focusModes: ['manual', 'continuous'],
      focusMode: 'continuous',
      zoom: { min: 1, max: 8 },
    });
  });

  it('sans mise au point continue : rien n’est demandé, le diagnostic le dit', async () => {
    const phone = fakePhone({ cameras: [{ ...main, capabilities: fixed }] });
    const { result } = start();
    await running(result);
    expect(phone.last().track.applyConstraints).not.toHaveBeenCalled();
    expect(result.current.diagnostic.focusModes).toEqual(['fixed']);
    expect(result.current.diagnostic.focusMode).toBeUndefined();
  });
});

describe('Plusieurs caméras arrière', () => {
  it('le navigateur donne le grand-angle : la principale, qui fait la mise au point, le remplace', async () => {
    const phone = fakePhone({ cameras: [front, ultraWide, main], defaultCamera: ultraWide });
    const { result } = start();
    await running(result);
    expect(phone.last().camera).toBe(main);
    expect(phone.opened[0]?.track.stop).toHaveBeenCalled();
    expect(phone.last().track.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ focusMode: 'continuous' }],
    });
    expect(result.current.canSwitchCamera).toBe(true);
    expect(result.current.diagnostic.rearCameras).toBe(2);
  });

  it('noms d’iPhone : « Back Camera » plutôt que l’ultra grand-angle', async () => {
    const back = { deviceId: 'b', label: 'Back Camera' };
    const ultra = { deviceId: 'u', label: 'Back Ultra Wide Camera' };
    const phone = fakePhone({ cameras: [ultra, back], defaultCamera: ultra });
    const { result } = start();
    await running(result);
    // Safari ne liste pas les modes de mise au point : la principale probable l'emporte.
    expect(phone.last().camera).toBe(back);
  });

  it('la première essayée ne fait pas la mise au point : la suivante qui la fait', async () => {
    const zero = { ...main, capabilities: fixed };
    const one = { deviceId: 'cam3', label: 'camera2 3, facing back', capabilities: continuous };
    const phone = fakePhone({ cameras: [zero, one], defaultCamera: zero });
    const { result } = start();
    await running(result);
    expect(phone.last().camera).toBe(one);
  });

  it('aucune ne fait la mise au point continue : la principale probable', async () => {
    const zero = { ...main, capabilities: fixed };
    const phone = fakePhone({ cameras: [ultraWide, zero], defaultCamera: ultraWide });
    const { result } = start();
    await running(result);
    expect(phone.last().camera).toBe(zero);
  });

  it('« Changer de caméra » ouvre la suivante, et le choix est gardé sur l’appareil', async () => {
    const phone = fakePhone({ cameras: [main, ultraWide] });
    const first = start();
    await running(first.result);
    expect(phone.last().camera).toBe(main);
    act(() => {
      first.result.current.switchCamera();
    });
    await vi.waitFor(() => {
      expect(phone.last().camera).toBe(ultraWide);
    });
    await running(first.result);
    expect(JSON.parse(window.localStorage.getItem('vigieroc.camera') ?? '{}')).toEqual({
      deviceId: 'cam2',
      label: 'camera2 2, facing back',
    });
    first.unmount();

    // Plus tard, un autre écran de scan : la caméra gardée s'ouvre directement.
    forgetSessionCamera();
    phone.getUserMedia.mockClear();
    const second = start();
    await running(second.result);
    expect(phone.getUserMedia).toHaveBeenCalledTimes(1);
    expect(phone.getUserMedia.mock.calls[0]?.[0]).toEqual({
      video: { deviceId: { exact: 'cam2' }, ...SHARP_BOUNDS },
      audio: false,
    });
  });

  it('la caméra gardée a disparu : le choix automatique reprend', async () => {
    window.localStorage.setItem('vigieroc.camera', JSON.stringify({ deviceId: 'x', label: 'X' }));
    const phone = fakePhone({ cameras: [main] });
    const { result } = start();
    await running(result);
    expect(phone.last().camera).toBe(main);
  });
});

describe('Le décodeur', () => {
  const native = (formats: string[], value?: string) => {
    const detect = vi.fn(() => Promise.resolve(value ? [{ rawValue: value }] : []));
    Object.defineProperty(globalThis, 'BarcodeDetector', {
      configurable: true,
      value: class {
        static getSupportedFormats = () => Promise.resolve(formats);
        detect = detect;
      },
    });
    return detect;
  };

  it('le BarcodeDetector du navigateur, s’il lit les QR (Chrome Android)', async () => {
    const detect = native(['ean_13', 'qr_code'], 'https://exemple.invalid/BAU-00001');
    fakePhone({ cameras: [main] });
    const { result, onCode } = start({ readable: true });
    await running(result);
    await vi.waitFor(() => {
      expect(onCode).toHaveBeenCalledWith('https://exemple.invalid/BAU-00001');
    });
    expect(detect).toHaveBeenCalled();
    expect(zxing.detect).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(result.current.diagnostic.decoder).toBe('native');
    });
  });

  it('un BarcodeDetector qui ne lit pas les QR : zxing', async () => {
    native(['ean_13']);
    fakePhone({ cameras: [main] });
    const { result } = start({ readable: true });
    await running(result);
    await vi.waitFor(() => {
      expect(result.current.diagnostic.decoder).toBe('zxing');
    });
  });

  it('sans BarcodeDetector (Safari, iPhone) : zxing, au moins 8 lectures par seconde', async () => {
    fakePhone({ cameras: [main] });
    const { result } = start({ readable: true });
    await running(result);
    await vi.waitFor(() => {
      expect(result.current.diagnostic.decoder).toBe('zxing');
    });
    zxing.detect.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(zxing.detect.mock.calls.length).toBeGreaterThanOrEqual(8);
    expect(SCAN_INTERVAL_MS).toBeLessThanOrEqual(125);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(result.current.diagnostic.meanDecodeMs).toBeGreaterThanOrEqual(0);
    expect(result.current.diagnostic.reads).toBeGreaterThan(0);
  });
});

describe('Toucher l’image pour la mise au point', () => {
  it('si le téléphone le permet : le point touché', async () => {
    const phone = fakePhone({ cameras: [main], pointsOfInterest: true });
    const { result } = start();
    await running(result);
    expect(result.current.diagnostic.tapToFocus).toBe(true);
    await act(() => result.current.focusAt(10, 20));
    expect(phone.last().track.applyConstraints).toHaveBeenLastCalledWith({
      advanced: [{ pointsOfInterest: [{ x: 0.5, y: 0.5 }], focusMode: 'continuous' }],
    });
  });

  it('sinon, rien', async () => {
    const phone = fakePhone({ cameras: [main] });
    const { result } = start();
    await running(result);
    const calls = phone.last().track.applyConstraints.mock.calls.length;
    await act(() => result.current.focusAt(10, 20));
    expect(phone.last().track.applyConstraints.mock.calls.length).toBe(calls);
  });
});

describe('« ×2 » et le conseil (H127)', () => {
  it('« ×2 » zoome, puis revient', async () => {
    const phone = fakePhone({ cameras: [main] });
    const { result } = start();
    await running(result);
    const t = phone.last().track;
    expect(result.current.zoomSupported).toBe(true);
    await act(() => result.current.toggleZoom());
    expect(t.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ zoom: 2 }] });
    expect(result.current.zoomOn).toBe(true);
    await act(() => result.current.toggleZoom());
    expect(t.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ zoom: 1 }] });
    expect(result.current.zoomOn).toBe(false);
  });

  it('un zoom refusé retire le bouton', async () => {
    const phone = fakePhone({ cameras: [main] });
    const { result } = start();
    await running(result);
    phone.last().track.applyConstraints.mockImplementation(() => Promise.reject(new Error('zoom')));
    await act(() => result.current.toggleZoom());
    expect(result.current.zoomSupported).toBe(false);
  });

  it('après 3 s sans lecture, le conseil', async () => {
    fakePhone({ cameras: [main] });
    const { result } = start();
    await running(result);
    expect(result.current.stale).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(STALE_AFTER_MS + 300));
    expect(result.current.stale).toBe(true);
  });
});

describe('Un téléphone qui ne permet rien de tout cela : rien ne casse', () => {
  it('sans getCapabilities ni liste des caméras : la caméra arrière, comme avant', async () => {
    const bare = { deviceId: 'cam', label: '' };
    const phone = fakePhone({ cameras: [bare], enumerate: false });
    const { result } = start();
    await running(result);
    expect(phone.getUserMedia).toHaveBeenCalledTimes(1);
    expect(result.current.zoomSupported).toBe(false);
    expect(result.current.torchSupported).toBe(false);
    expect(result.current.canSwitchCamera).toBe(false);
    expect(result.current.diagnostic.tapToFocus).toBe(false);
    expect(phone.last().track.applyConstraints).not.toHaveBeenCalled();
  });

  it('un zoom qui ne va pas jusqu’à 2 : pas de « ×2 »', async () => {
    fakePhone({ cameras: [{ ...main, capabilities: { zoom: { min: 1, max: 1.5 } } }] });
    const { result } = start();
    await running(result);
    expect(result.current.zoomSupported).toBe(false);
  });

  it('1280 × 720 impossible : la même caméra, sans bornes', async () => {
    const phone = fakePhone({ cameras: [main], refuseSharp: true });
    const { result } = start();
    await running(result);
    expect(phone.getUserMedia).toHaveBeenCalledTimes(2);
    expect(phone.getUserMedia.mock.calls[1]?.[0]).toEqual({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
  });

  it('un refus de l’utilisateur ne se redemande pas', async () => {
    const getUserMedia = vi.fn(() => Promise.reject(new DOMException('refus', 'NotAllowedError')));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const { result } = start();
    await vi.waitFor(() => {
      expect(result.current.status).toBe('denied');
    });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});
