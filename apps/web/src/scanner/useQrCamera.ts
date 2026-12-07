/**
 * La caméra arrière et la lecture des QR du club (OPS-01), dans le navigateur, sans application
 * native (phase D). Le décodage passe par zxing-wasm, servi par l'application elle-même plutôt
 * que par le CDN que la bibliothèque appelle par défaut : rien ne part vers un tiers.
 */
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';

/** Une lecture toutes les 150 ms suffit et ménage la batterie. */
const SCAN_INTERVAL_MS = 150;

/** [PROPOSITION du 07/12, H127] Sans lecture pendant 3 s, l'écran conseille de s'éloigner. */
export const STALE_AFTER_MS = 3000;

/**
 * [PROPOSITION du 07/12, H127] Lire de près : au moins 1280 × 720, 1920 × 1080 si possible. Un
 * téléphone qui ne le permet pas refuse ces bornes (OverconstrainedError) : on redemande alors la
 * caméra arrière sans elles, comme avant.
 */
export const SHARP_VIDEO: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { min: 1280, ideal: 1920 },
  height: { min: 720, ideal: 1080 },
};
const PLAIN_VIDEO: MediaTrackConstraints = { facingMode: { ideal: 'environment' } };

/** Le zoom demandé par « ×2 ». */
export const ZOOM_FACTOR = 2;

let detector: BarcodeDetector | undefined;
function qrDetector(): BarcodeDetector {
  if (!detector) {
    prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? wasmUrl : prefix + path,
      },
    });
    detector = new BarcodeDetector({ formats: ['qr_code'] });
  }
  return detector;
}

export type CameraStatus = 'starting' | 'running' | 'denied' | 'unavailable';

/** Ce que les navigateurs mobiles ajoutent aux capacités standard, quand ils le permettent. */
type CameraCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: readonly string[];
  zoom?: { min?: number; max?: number };
};
type CameraConstraints = MediaTrackConstraintSet & {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
};

/** Les capacités de la piste, ou rien : Firefox et d'anciens Safari n'ont pas getCapabilities. */
function capabilitiesOf(track: MediaStreamTrack | undefined): CameraCapabilities {
  try {
    return typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {};
  } catch {
    return {};
  }
}

/** La caméra arrière, nette de près si le téléphone le permet, sinon comme avant. */
async function openCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: SHARP_VIDEO, audio: false });
  } catch (error) {
    // Un refus de l'utilisateur ne se redemande pas ; des bornes impossibles, si.
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw error;
    return navigator.mediaDevices.getUserMedia({ video: PLAIN_VIDEO, audio: false });
  }
}

export function useQrCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  { paused, onCode }: { paused: boolean; onCode: (value: string) => void },
) {
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoom, setZoom] = useState<{ readonly off: number } | undefined>(undefined);
  const [zoomOn, setZoomOn] = useState(false);
  /** Pas de lecture depuis 3 s, caméra active et lecture non suspendue. */
  const [stale, setStale] = useState(false);
  const lastReadRef = useRef(0);
  const trackRef = useRef<MediaStreamTrack | undefined>(undefined);
  const pausedRef = useRef(paused);
  const handleCode = useEffectEvent(onCode);

  useEffect(() => {
    pausedRef.current = paused;
    // Une lecture qui reprend repart de zéro pour le conseil.
    lastReadRef.current = Date.now();
  }, [paused]);

  useEffect(() => {
    let stopped = false;
    // Lu après chaque attente : l'écran a pu se fermer entre-temps.
    const isStopped = () => stopped;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;

    const start = async () => {
      const video = videoRef.current;
      // Hors HTTPS, le navigateur ne donne pas accès à la caméra.
      if (!video || !('mediaDevices' in navigator)) {
        setStatus('unavailable');
        return;
      }
      try {
        stream = await openCamera();
      } catch (error) {
        setStatus(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'denied'
            : 'unavailable',
        );
        return;
      }
      if (isStopped()) {
        stream.getTracks().forEach((t) => {
          t.stop();
        });
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      const track = stream.getVideoTracks()[0];
      trackRef.current = track;
      const caps = capabilitiesOf(track);
      setTorchSupported(Boolean(caps.torch));
      // [PROPOSITION du 07/12, H127] La mise au point continue, si la piste la propose.
      if (track && caps.focusMode?.includes('continuous')) {
        const focus: CameraConstraints = { focusMode: 'continuous' };
        await track.applyConstraints({ advanced: [focus] }).catch(() => undefined);
      }
      // « ×2 », seulement si le zoom de la caméra va jusque-là.
      const { min = 1, max } = caps.zoom ?? {};
      setZoom(max !== undefined && max >= ZOOM_FACTOR ? { off: Math.max(1, min) } : undefined);
      lastReadRef.current = Date.now();
      setStatus('running');

      const reader = qrDetector();
      const tick = async () => {
        if (stopped) return;
        if (!pausedRef.current && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          try {
            const value = (await reader.detect(video))[0]?.rawValue;
            if (value && !isStopped()) {
              lastReadRef.current = Date.now();
              handleCode(value);
            }
          } catch {
            // Image illisible ou décodeur pas encore prêt : la lecture suivante réessaie.
          }
        }
        setStale(!pausedRef.current && Date.now() - lastReadRef.current >= STALE_AFTER_MS);
        timer = setTimeout(() => void tick(), SCAN_INTERVAL_MS);
      };
      void tick();
    };

    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => {
        t.stop();
      });
      trackRef.current = undefined;
    };
  }, [videoRef]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    const constraint: CameraConstraints = { torch: !torchOn };
    try {
      await track.applyConstraints({ advanced: [constraint] });
      setTorchOn(!torchOn);
    } catch {
      setTorchSupported(false);
    }
  };

  /** « ×2 » : le zoom de la caméra, et retour ; un refus retire le bouton. */
  const toggleZoom = async () => {
    const track = trackRef.current;
    if (!track || !zoom) return;
    const constraint: CameraConstraints = { zoom: zoomOn ? zoom.off : ZOOM_FACTOR };
    try {
      await track.applyConstraints({ advanced: [constraint] });
      setZoomOn(!zoomOn);
    } catch {
      setZoom(undefined);
    }
  };

  return {
    status,
    torchSupported,
    torchOn,
    toggleTorch,
    zoomSupported: zoom !== undefined,
    zoomOn,
    toggleZoom,
    stale: status === 'running' && stale,
  };
}
