/**
 * La caméra arrière et la lecture des QR du club (OPS-01), dans le navigateur, sans application
 * native (phase D). Décision du 07/12 : l'appareil photo du téléphone lisait les QR, l'application
 * non, faute de mise au point. Désormais ([HYPOTHÈSE H139 à H142]) :
 * - la caméra principale, celle qui fait la mise au point, plutôt que le grand-angle ou le macro
 *   (`cameras.ts`), avec la mise au point continue si elle est proposée ;
 * - « Changer de caméra » quand il y en a plusieurs à l'arrière, et le choix gardé sur l'appareil ;
 * - le BarcodeDetector du navigateur s'il lit les QR, zxing-wasm sinon (`decoder.ts`) ;
 * - l'image en pleine résolution, recadrée sur la zone de visée (`aim.ts`), lue 10 fois par
 *   seconde au plus, et au moins 8 fois tant qu'une lecture prend moins de 125 ms ;
 * - toucher l'image fait la mise au point à cet endroit, si le téléphone le permet ;
 * - un diagnostic, pour l'écran « Diagnostic de la caméra » de Plus.
 * Sur un téléphone qui ne permet rien de tout cela, la caméra arrière s'ouvre comme avant.
 */
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import { aimRegion, focusPoint, type Rect } from './aim';
import {
  findStoredCamera,
  nextCamera,
  orderRearCameras,
  readStoredCamera,
  storeCamera,
  type CameraDevice,
} from './cameras';
import { qrDecoder, type DecoderKind } from './decoder';

/** Une lecture toutes les 100 ms au plus : 10 par seconde, au moins 8 avec le décodage. */
export const SCAN_INTERVAL_MS = 100;

/** [PROPOSITION du 07/12, H127] Sans lecture pendant 3 s, l'écran conseille de s'éloigner. */
export const STALE_AFTER_MS = 3000;

/**
 * [PROPOSITION du 07/12, H127] Lire de près : au moins 1280 × 720, 1920 × 1080 si possible. Un
 * téléphone qui ne le permet pas refuse ces bornes (OverconstrainedError) : on redemande alors la
 * même caméra sans elles.
 */
export const SHARP_BOUNDS: MediaTrackConstraints = {
  width: { min: 1280, ideal: 1920 },
  height: { min: 720, ideal: 1080 },
};
const REAR_FACING: MediaTrackConstraints = { facingMode: { ideal: 'environment' } };

/** Le zoom demandé par « ×2 ». */
export const ZOOM_FACTOR = 2;

/** Au plus trois caméras essayées pour trouver celle qui fait la mise au point. */
export const MAX_CAMERA_PROBES = 3;

/** Les dernières lectures comptées dans le temps moyen. */
const DECODE_SAMPLES = 30;

export type CameraStatus = 'starting' | 'running' | 'denied' | 'unavailable';

/** Ce que l'écran « Diagnostic de la caméra » montre (décision du 07/12). */
export interface CameraDiagnostic {
  /** Le nom de la caméra, tel que le téléphone le donne. */
  readonly cameraLabel?: string;
  /** Les caméras arrière reconnues. */
  readonly rearCameras: number;
  readonly resolution?: { readonly width: number; readonly height: number };
  /** Les modes de mise au point proposés par la caméra. */
  readonly focusModes: readonly string[];
  /** Le mode appliqué, lu sur la caméra, ou celui demandé si elle ne le dit pas. */
  readonly focusMode?: string;
  readonly zoom?: { readonly value?: number; readonly min?: number; readonly max?: number };
  /** Toucher l'image fait la mise au point (`pointsOfInterest`). */
  readonly tapToFocus: boolean;
  readonly decoder?: DecoderKind;
  /** Le temps moyen d'une lecture, en millisecondes, sur les dernières. */
  readonly meanDecodeMs?: number;
  /** Le nombre de lectures faites. */
  readonly reads: number;
}

const EMPTY_DIAGNOSTIC: CameraDiagnostic = {
  rearCameras: 0,
  focusModes: [],
  tapToFocus: false,
  reads: 0,
};

/** Ce que les navigateurs mobiles ajoutent aux capacités standard, quand ils le permettent. */
type CameraCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: readonly string[];
  zoom?: { min?: number; max?: number };
  pointsOfInterest?: unknown;
};
type CameraSettings = MediaTrackSettings & { focusMode?: string; zoom?: number };
type CameraConstraints = MediaTrackConstraintSet & {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
  pointsOfInterest?: { x: number; y: number }[];
};

/** Les capacités de la piste, ou rien : Firefox et d'anciens Safari n'ont pas getCapabilities. */
function capabilitiesOf(track: MediaStreamTrack | undefined): CameraCapabilities {
  try {
    return typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {};
  } catch {
    return {};
  }
}

function settingsOf(track: MediaStreamTrack | undefined): CameraSettings {
  try {
    return typeof track?.getSettings === 'function' ? track.getSettings() : {};
  } catch {
    return {};
  }
}

const isRefusal = (error: unknown) =>
  error instanceof DOMException && error.name === 'NotAllowedError';

function stopStream(stream: MediaStream): void {
  stream.getTracks().forEach((t) => {
    t.stop();
  });
}

/** Une caméra, nette de près si elle le permet, sinon sans bornes. Un refus ne se redemande pas. */
async function openCamera(
  devices: MediaDevices,
  base: MediaTrackConstraints,
): Promise<MediaStream> {
  try {
    return await devices.getUserMedia({ video: { ...base, ...SHARP_BOUNDS }, audio: false });
  } catch (error) {
    if (isRefusal(error)) throw error;
    return devices.getUserMedia({ video: base, audio: false });
  }
}

const exactly = (deviceId: string): MediaTrackConstraints => ({ deviceId: { exact: deviceId } });

/** Les caméras arrière, la principale probable d'abord ; rien si le navigateur ne les liste pas. */
async function rearCameras(devices: MediaDevices): Promise<CameraDevice[]> {
  if (typeof devices.enumerateDevices !== 'function') return [];
  try {
    const all = await devices.enumerateDevices();
    return orderRearCameras(
      all
        .filter((d) => d.kind === 'videoinput')
        .map((d) => ({ deviceId: d.deviceId, label: d.label })),
    );
  } catch {
    return [];
  }
}

/** L'identifiant de la caméra d'une piste : ses réglages, sinon son nom parmi les caméras. */
function cameraIdOf(
  track: MediaStreamTrack | undefined,
  cameras: readonly CameraDevice[],
): string | undefined {
  return settingsOf(track).deviceId ?? cameras.find((c) => c.label === track?.label)?.deviceId;
}

/** Le choix automatique de la session : les écrans de scan suivants l'ouvrent directement. */
let sessionCameraId: string | undefined;

/** Pour les tests : le prochain démarrage choisit de nouveau. */
export function forgetSessionCamera(): void {
  sessionCameraId = undefined;
}

/**
 * Ouvre la caméra : celle gardée sur l'appareil ou choisie plus tôt dans la session ; sinon la
 * caméra arrière du navigateur, puis, s'il y en a plusieurs, la principale qui propose la mise
 * au point continue (trois essais au plus). Une caméra qui ne s'ouvre pas laisse la précédente.
 */
async function openBestCamera(
  devices: MediaDevices,
  isStopped: () => boolean,
): Promise<{ stream: MediaStream; cameras: CameraDevice[] }> {
  const preferred = readStoredCamera()?.deviceId ?? sessionCameraId;
  if (preferred) {
    try {
      const stream = await openCamera(devices, exactly(preferred));
      return { stream, cameras: await rearCameras(devices) };
    } catch (error) {
      if (isRefusal(error)) throw error;
      // La caméra gardée n'existe plus : le choix automatique reprend.
    }
  }
  let stream = await openCamera(devices, REAR_FACING);
  const cameras = await rearCameras(devices);
  if (cameras.length < 2) return { stream, cameras };

  // Les identifiants peuvent changer : la caméra gardée se retrouve aussi par son nom.
  const stored = findStoredCamera(cameras, readStoredCamera());
  const candidates = stored ? [stored] : cameras.slice(0, MAX_CAMERA_PROBES);
  for (const candidate of candidates) {
    if (isStopped()) break;
    if (cameraIdOf(stream.getVideoTracks()[0], cameras) !== candidate.deviceId) {
      stopStream(stream);
      try {
        stream = await openCamera(devices, exactly(candidate.deviceId));
      } catch (error) {
        if (isRefusal(error)) throw error;
        stream = await openCamera(devices, REAR_FACING);
        return { stream, cameras };
      }
    }
    const focusModes = capabilitiesOf(stream.getVideoTracks()[0]).focusMode;
    // Sans liste des modes (Safari), rien ne départage : la principale probable reste.
    if (stored || focusModes === undefined || focusModes.includes('continuous')) {
      sessionCameraId = candidate.deviceId;
      return { stream, cameras };
    }
  }
  // Aucune ne propose la mise au point continue : la principale probable.
  const first = cameras[0];
  if (first && cameraIdOf(stream.getVideoTracks()[0], cameras) !== first.deviceId) {
    stopStream(stream);
    stream = await openCamera(devices, exactly(first.deviceId)).catch(() =>
      openCamera(devices, REAR_FACING),
    );
  }
  sessionCameraId = first?.deviceId;
  return { stream, cameras };
}

/** La position d'un élément dans la vidéo, en pixels de l'écran. */
function rectWithin(element: Element, video: HTMLVideoElement): Rect {
  const a = element.getBoundingClientRect();
  const v = video.getBoundingClientRect();
  return { x: a.left - v.left, y: a.top - v.top, width: a.width, height: a.height };
}

function viewOf(video: HTMLVideoElement) {
  return { width: video.clientWidth, height: video.clientHeight };
}

function videoSizeOf(video: HTMLVideoElement) {
  return { width: video.videoWidth, height: video.videoHeight };
}

export function useQrCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  {
    paused,
    onCode,
    aimRef,
  }: {
    paused: boolean;
    onCode: (value: string) => void;
    /** Le cadre de visée : l'image est recadrée autour de lui. */
    aimRef?: RefObject<Element | null>;
  },
) {
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoom, setZoom] = useState<{ readonly off: number } | undefined>(undefined);
  const [zoomOn, setZoomOn] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [cameraId, setCameraId] = useState<string>();
  /** Change à chaque « Changer de caméra » : la caméra se rouvre. */
  const [generation, setGeneration] = useState(0);
  const [diagnostic, setDiagnostic] = useState<CameraDiagnostic>(EMPTY_DIAGNOSTIC);
  /** Pas de lecture depuis 3 s, caméra active et lecture non suspendue. */
  const [stale, setStale] = useState(false);
  const lastReadRef = useRef(0);
  const trackRef = useRef<MediaStreamTrack | undefined>(undefined);
  const pausedRef = useRef(paused);
  const handleCode = useEffectEvent(onCode);
  const aimElement = useEffectEvent(() => aimRef?.current ?? undefined);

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
      const devices = navigator.mediaDevices;
      let found: CameraDevice[];
      try {
        ({ stream, cameras: found } = await openBestCamera(devices, isStopped));
      } catch (error) {
        setStatus(isRefusal(error) ? 'denied' : 'unavailable');
        return;
      }
      if (isStopped()) {
        stopStream(stream);
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      const track = stream.getVideoTracks()[0];
      trackRef.current = track;
      const caps = capabilitiesOf(track);
      setTorchSupported(Boolean(caps.torch));
      setTorchOn(false);
      // [PROPOSITION du 07/12, H127] La mise au point continue, si la piste la propose.
      let requestedFocus: string | undefined;
      if (track && caps.focusMode?.includes('continuous')) {
        const focus: CameraConstraints = { focusMode: 'continuous' };
        await track
          .applyConstraints({ advanced: [focus] })
          .then(() => {
            requestedFocus = 'continuous';
          })
          .catch(() => undefined);
      }
      // « ×2 », seulement si le zoom de la caméra va jusque-là.
      const { min = 1, max } = caps.zoom ?? {};
      setZoom(max !== undefined && max >= ZOOM_FACTOR ? { off: Math.max(1, min) } : undefined);
      setZoomOn(false);
      setCameras(found);
      setCameraId(cameraIdOf(track, found));
      const supported =
        typeof devices.getSupportedConstraints === 'function'
          ? (devices.getSupportedConstraints() as { pointsOfInterest?: boolean })
          : {};
      const tapToFocus = Boolean(supported.pointsOfInterest) || 'pointsOfInterest' in caps;

      const settings = settingsOf(track);
      const width = settings.width ?? video.videoWidth;
      const height = settings.height ?? video.videoHeight;
      const focusMode = settings.focusMode ?? requestedFocus;
      const zoomValue = settings.zoom;
      const baseDiagnostic: CameraDiagnostic = {
        ...(track?.label ? { cameraLabel: track.label } : {}),
        rearCameras: found.length,
        ...(width && height ? { resolution: { width, height } } : {}),
        focusModes: [...(caps.focusMode ?? [])],
        ...(focusMode ? { focusMode } : {}),
        ...(caps.zoom || zoomValue !== undefined
          ? {
              zoom: {
                ...(zoomValue !== undefined ? { value: zoomValue } : {}),
                ...(caps.zoom?.min !== undefined ? { min: caps.zoom.min } : {}),
                ...(caps.zoom?.max !== undefined ? { max: caps.zoom.max } : {}),
              },
            }
          : {}),
        tapToFocus,
        reads: 0,
      };
      setDiagnostic(baseDiagnostic);
      lastReadRef.current = Date.now();
      setStatus('running');

      const decoder = await qrDecoder().catch(() => undefined);
      if (isStopped() || !decoder) return;
      // Le décodage recadré : un canevas réutilisé, si le navigateur en dessine un.
      const canvas = document.createElement('canvas');
      let context: CanvasRenderingContext2D | null = null;
      try {
        context = canvas.getContext('2d', { willReadFrequently: true });
      } catch {
        context = null;
      }
      const durations: number[] = [];
      let reads = 0;
      let lastReport = 0;

      const report = (now: number) => {
        lastReport = now;
        const mean =
          durations.length > 0
            ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
            : undefined;
        setDiagnostic({
          ...baseDiagnostic,
          ...(video.videoWidth && !baseDiagnostic.resolution
            ? { resolution: { width: video.videoWidth, height: video.videoHeight } }
            : {}),
          decoder: decoder.kind,
          ...(mean !== undefined ? { meanDecodeMs: mean } : {}),
          reads,
        });
      };
      report(performance.now());

      const source = (): ImageBitmapSource => {
        const size = videoSizeOf(video);
        if (!context || !size.width || !size.height) return video;
        const aim = aimElement();
        const region = aimRegion(size, viewOf(video), aim ? rectWithin(aim, video) : undefined);
        if (canvas.width !== region.width) canvas.width = region.width;
        if (canvas.height !== region.height) canvas.height = region.height;
        context.drawImage(
          video,
          region.x,
          region.y,
          region.width,
          region.height,
          0,
          0,
          region.width,
          region.height,
        );
        return canvas;
      };

      const tick = async () => {
        if (stopped) return;
        const startedAt = performance.now();
        if (!pausedRef.current && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          try {
            const value = await decoder.detect(source());
            const took = performance.now() - startedAt;
            durations.push(took);
            if (durations.length > DECODE_SAMPLES) durations.shift();
            reads += 1;
            if (value && !isStopped()) {
              lastReadRef.current = Date.now();
              handleCode(value);
            }
          } catch {
            // Image illisible ou décodeur pas encore prêt : la lecture suivante réessaie.
          }
        }
        if (isStopped()) return;
        const now = performance.now();
        // Le diagnostic se met à jour une fois par seconde, pas à chaque lecture.
        if (now - lastReport >= 1000) report(now);
        setStale(!pausedRef.current && Date.now() - lastReadRef.current >= STALE_AFTER_MS);
        timer = setTimeout(() => void tick(), Math.max(0, SCAN_INTERVAL_MS - (now - startedAt)));
      };
      void tick();
    };

    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (stream) stopStream(stream);
      trackRef.current = undefined;
    };
  }, [videoRef, generation]);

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

  /**
   * Toucher l'image : la mise au point à cet endroit (`pointsOfInterest`), si le téléphone le
   * permet ; sinon rien. `x` et `y` sont dans la vidéo, en pixels de l'écran.
   */
  const focusAt = async (x: number, y: number) => {
    const track = trackRef.current;
    const video = videoRef.current;
    if (!track || !video || !diagnostic.tapToFocus) return;
    const point = focusPoint(videoSizeOf(video), viewOf(video), { x, y });
    const modes = diagnostic.focusModes;
    // La mise au point continue suit ensuite ce point ; sinon, une mise au point unique.
    const focusMode = modes.includes('continuous')
      ? 'continuous'
      : modes.includes('single-shot')
        ? 'single-shot'
        : undefined;
    const constraint: CameraConstraints = {
      pointsOfInterest: [point],
      ...(focusMode ? { focusMode } : {}),
    };
    await track.applyConstraints({ advanced: [constraint] }).catch(() => undefined);
  };

  /** La caméra arrière suivante, gardée sur l'appareil. */
  const switchCamera = () => {
    const next = nextCamera(cameras, cameraId);
    if (!next) return;
    storeCamera(next);
    setStatus('starting');
    setGeneration((g) => g + 1);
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
    /** « Changer de caméra » : plusieurs caméras arrière. */
    canSwitchCamera: status === 'running' && cameras.length > 1,
    switchCamera,
    focusAt,
    diagnostic,
  };
}
