// @vitest-environment jsdom
/**
 * [PROPOSITION du 07/12, H127] Lire de près : la caméra demandée en 1280 × 720 au moins, la mise
 * au point continue et « ×2 » quand la piste les propose, le conseil après 3 s sans lecture. Sur un
 * téléphone qui ne permet ni l'un ni l'autre, rien ne casse. La caméra est simulée : jsdom n'en a
 * pas ; le vrai comportement se vérifie sur téléphone (voir la PR).
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHARP_VIDEO, STALE_AFTER_MS, useQrCamera } from './useQrCamera';

// Le décodeur ne sert pas : la vidéo simulée n'a jamais d'image.
vi.mock('barcode-detector/ponyfill', () => ({
  BarcodeDetector: class {
    detect() {
      return Promise.resolve([]);
    }
  },
  prepareZXingModule: () => undefined,
}));

interface FakeTrack {
  stop: () => void;
  applyConstraints: ReturnType<typeof vi.fn>;
  getCapabilities?: () => Record<string, unknown>;
}

function fakeCamera(track: FakeTrack, refuseSharp = false) {
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  };
  const getUserMedia = vi.fn((constraints: MediaStreamConstraints) => {
    if (refuseSharp && constraints.video === SHARP_VIDEO) {
      return Promise.reject(new DOMException('1280 × 720 impossible', 'OverconstrainedError'));
    }
    return Promise.resolve(stream);
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  return getUserMedia;
}

function start() {
  // La même référence d'un rendu à l'autre, comme useRef.
  const ref = { current: document.createElement('video') };
  return renderHook(() => useQrCamera(ref, { paused: false, onCode: () => {} }));
}

const running = async (result: { current: { status: string } }) => {
  await vi.waitFor(() => {
    expect(result.current.status).toBe('running');
  });
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  HTMLMediaElement.prototype.play = () => Promise.resolve();
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('Un téléphone qui permet tout', () => {
  const track = () => ({
    stop: () => undefined,
    applyConstraints: vi.fn(() => Promise.resolve()),
    getCapabilities: () => ({ focusMode: ['manual', 'continuous'], zoom: { min: 1, max: 8 } }),
  });

  it('1280 × 720 au moins, 1920 × 1080 si possible ; la mise au point continue', async () => {
    const t = track();
    const getUserMedia = fakeCamera(t);
    const { result } = start();
    await running(result);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia.mock.calls[0]?.[0]).toEqual({
      video: {
        facingMode: { ideal: 'environment' },
        width: { min: 1280, ideal: 1920 },
        height: { min: 720, ideal: 1080 },
      },
      audio: false,
    });
    expect(t.applyConstraints).toHaveBeenCalledWith({ advanced: [{ focusMode: 'continuous' }] });
  });

  it('« ×2 » zoome, puis revient', async () => {
    const t = track();
    fakeCamera(t);
    const { result } = start();
    await running(result);
    expect(result.current.zoomSupported).toBe(true);
    await act(() => result.current.toggleZoom());
    expect(t.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ zoom: 2 }] });
    expect(result.current.zoomOn).toBe(true);
    await act(() => result.current.toggleZoom());
    expect(t.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ zoom: 1 }] });
    expect(result.current.zoomOn).toBe(false);
  });

  it('un zoom refusé retire le bouton', async () => {
    const t = track();
    fakeCamera(t);
    const { result } = start();
    await running(result);
    t.applyConstraints.mockImplementation(() => Promise.reject(new Error('zoom')));
    await act(() => result.current.toggleZoom());
    expect(result.current.zoomSupported).toBe(false);
  });

  it('après 3 s sans lecture, le conseil', async () => {
    fakeCamera(track());
    const { result } = start();
    await running(result);
    expect(result.current.stale).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(STALE_AFTER_MS + 300));
    expect(result.current.stale).toBe(true);
  });
});

describe('Un téléphone qui ne permet ni l’un ni l’autre : rien ne casse', () => {
  it('sans getCapabilities (Firefox, anciens Safari) : ni mise au point, ni « ×2 »', async () => {
    const t = { stop: () => undefined, applyConstraints: vi.fn(() => Promise.resolve()) };
    fakeCamera(t);
    const { result } = start();
    await running(result);
    expect(result.current.zoomSupported).toBe(false);
    expect(result.current.torchSupported).toBe(false);
    expect(t.applyConstraints).not.toHaveBeenCalled();
  });

  it('un zoom qui ne va pas jusqu’à 2 : pas de « ×2 »', async () => {
    const t = {
      stop: () => undefined,
      applyConstraints: vi.fn(() => Promise.resolve()),
      getCapabilities: () => ({ zoom: { min: 1, max: 1.5 }, focusMode: ['fixed'] }),
    };
    fakeCamera(t);
    const { result } = start();
    await running(result);
    expect(result.current.zoomSupported).toBe(false);
    expect(t.applyConstraints).not.toHaveBeenCalled();
  });

  it('1280 × 720 impossible : la caméra arrière, comme avant', async () => {
    const t = { stop: () => undefined, applyConstraints: vi.fn(() => Promise.resolve()) };
    const getUserMedia = fakeCamera(t, true);
    const { result } = start();
    await running(result);
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(getUserMedia.mock.calls[1]?.[0]).toEqual({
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
