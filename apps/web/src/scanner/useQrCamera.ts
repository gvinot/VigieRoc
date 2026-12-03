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

type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraints = MediaTrackConstraintSet & { torch?: boolean };

export function useQrCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  { paused, onCode }: { paused: boolean; onCode: (value: string) => void },
) {
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const trackRef = useRef<MediaStreamTrack | undefined>(undefined);
  const pausedRef = useRef(paused);
  const handleCode = useEffectEvent(onCode);

  useEffect(() => {
    pausedRef.current = paused;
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
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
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
      try {
        setTorchSupported(
          Boolean((track?.getCapabilities() as TorchCapabilities | undefined)?.torch),
        );
      } catch {
        setTorchSupported(false);
      }
      setStatus('running');

      const reader = qrDetector();
      const tick = async () => {
        if (stopped) return;
        if (!pausedRef.current && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          try {
            const value = (await reader.detect(video))[0]?.rawValue;
            if (value && !isStopped()) handleCode(value);
          } catch {
            // Image illisible ou décodeur pas encore prêt : la lecture suivante réessaie.
          }
        }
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
    const constraint: TorchConstraints = { torch: !torchOn };
    try {
      await track.applyConstraints({ advanced: [constraint] });
      setTorchOn(!torchOn);
    } catch {
      setTorchSupported(false);
    }
  };

  return { status, torchSupported, torchOn, toggleTorch };
}
