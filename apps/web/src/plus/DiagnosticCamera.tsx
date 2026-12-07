import { Copy, SwitchCamera } from 'lucide-react';
import { useRef, useState } from 'react';
import { DECODER_LABELS } from '../scanner/decoder';
import { useQrCamera, type CameraDiagnostic, type CameraStatus } from '../scanner/useQrCamera';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';

export const DIAGNOSTIC_CAMERA_HREF = '/plus/diagnostic-camera';

const STATUS_TEXT: Readonly<Record<CameraStatus, string>> = {
  starting: 'Démarrage de la caméra…',
  running: 'Caméra active',
  denied: 'Accès à la caméra refusé dans les réglages du navigateur',
  unavailable: 'Caméra indisponible sur cet appareil',
};

const FOCUS_LABELS: Readonly<Record<string, string>> = {
  continuous: 'continue',
  'single-shot': 'unique',
  manual: 'manuelle',
  none: 'aucune',
};
const focusLabel = (mode: string) => FOCUS_LABELS[mode] ?? mode;

/** Les lignes du diagnostic, dans l'ordre de l'écran et du texte copié. */
export function diagnosticLines(
  status: CameraStatus,
  d: CameraDiagnostic,
  lastCode: string | undefined,
): [string, string][] {
  const zoom = d.zoom;
  return [
    ['État', STATUS_TEXT[status]],
    ['Caméra', d.cameraLabel ?? 'Nom non donné par le navigateur'],
    ['Caméras arrière reconnues', String(d.rearCameras)],
    [
      'Résolution',
      d.resolution ? `${String(d.resolution.width)} × ${String(d.resolution.height)}` : 'Inconnue',
    ],
    [
      'Mise au point proposée',
      d.focusModes.length > 0 ? d.focusModes.map(focusLabel).join(', ') : 'Non indiquée',
    ],
    ['Mise au point appliquée', d.focusMode ? focusLabel(d.focusMode) : 'Non indiquée'],
    ['Toucher pour la mise au point', d.tapToFocus ? 'Permis' : 'Non permis'],
    [
      'Zoom',
      zoom
        ? [
            zoom.value !== undefined ? `×${String(zoom.value)}` : undefined,
            zoom.min !== undefined && zoom.max !== undefined
              ? `de ×${String(zoom.min)} à ×${String(zoom.max)}`
              : undefined,
          ]
            .filter(Boolean)
            .join(', ') || 'Proposé'
        : 'Non proposé',
    ],
    ['Décodeur', d.decoder ? DECODER_LABELS[d.decoder] : 'Pas encore choisi'],
    [
      "Temps moyen d'une lecture",
      d.meanDecodeMs !== undefined
        ? `${String(d.meanDecodeMs)} ms (${String(d.reads)} lectures)`
        : 'Pas encore mesuré',
    ],
    ['Dernier code lu', lastCode ?? 'Aucun'],
  ];
}

/** Le texte copié : une ligne par mesure, puis le navigateur, à envoyer tel quel. */
export function diagnosticText(lines: readonly [string, string][]): string {
  return [
    'PeakMat · Diagnostic de la caméra',
    ...lines.map(([label, value]) => `${label} : ${value}`),
    `Navigateur : ${navigator.userAgent}`,
  ].join('\n');
}

/**
 * Diagnostic de la caméra (décision du 07/12, [HYPOTHÈSE H142]) : la caméra s'ouvre comme pour un
 * scan, avec le même choix et le même décodeur, et l'écran dit ce qu'elle a obtenu. « Copier le
 * diagnostic » met le texte dans le presse-papiers, pour l'envoyer. Un QR présenté
 * montre le dernier code lu, sans rien ouvrir.
 */
export function DiagnosticCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const aimRef = useRef<HTMLDivElement>(null);
  const [lastCode, setLastCode] = useState<string>();
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  const camera = useQrCamera(videoRef, { aimRef, paused: false, onCode: setLastCode });
  const lines = diagnosticLines(camera.status, camera.diagnostic, lastCode);
  const retour = useRetour();

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(diagnosticText(lines));
      setCopy('done');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div className="ecran">
      <EnTete title="Diagnostic de la caméra" onBack={retour} />
      <main className="ecran__contenu">
        <div className="viseur diagnostic__viseur">
          <video
            ref={videoRef}
            className="viseur__video"
            playsInline
            muted
            aria-hidden
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              void camera.focusAt(e.clientX - box.left, e.clientY - box.top);
            }}
          />
          <div ref={aimRef} className="viseur__cadre" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <dl className="ep-liste" aria-label="Diagnostic de la caméra">
          {lines.map(([label, value]) => (
            <div key={label} className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">{label}</dt>
              <dd className="ep-liste__valeur etiquette">{value}</dd>
            </div>
          ))}
        </dl>
        {camera.canSwitchCamera && (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={camera.switchCamera}
          >
            <SwitchCamera className="ep-icone" />
            Changer de caméra
          </button>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() => void copyText()}
        >
          <Copy className="ep-icone" />
          Copier le diagnostic
        </button>
        {copy === 'done' && (
          <p className="corps sans-marge" role="status">
            Diagnostic copié : collez-le dans un message.
          </p>
        )}
        {copy === 'failed' && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              Le diagnostic n&apos;a pas pu être copié. Faites une capture de l&apos;écran.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
