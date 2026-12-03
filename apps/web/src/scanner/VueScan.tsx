import { Flashlight, Keyboard, OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { EnTete } from '../ui/EnTete';
import { SaisieCode } from './SaisieCode';
import { useQrCamera, type CameraStatus } from './useQrCamera';

/** Le même QR refusé n'est pas relu en boucle tant qu'il reste devant la caméra. */
const SAME_CODE_PAUSE_MS = 3000;

/**
 * La caméra et la saisie du code (OPS-01), pour ouvrir une fiche ou ajouter un équipement à une
 * opération. `resolve` rend la raison d'un refus, ou rien si le code est accepté.
 */
export function VueScan({
  onBack,
  resolve,
  readyText,
  pendingText,
  failureTitle,
  submitLabel,
}: {
  /** Absent sur l'écran racine du scanner. */
  onBack?: () => void;
  resolve: (raw: string, typed: boolean) => Promise<string | undefined>;
  /** La consigne quand la caméra tourne. */
  readyText: string;
  pendingText: string;
  failureTitle: string;
  /** Le bouton de la saisie du code. */
  submitLabel: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const lastRefused = useRef<{ value: string; at: number } | undefined>(undefined);

  const statusText: Readonly<Record<CameraStatus, string>> = {
    starting: readyText,
    running: readyText,
    denied:
      "L'accès à la caméra est refusé. Autorisez-le dans les réglages du navigateur, ou saisissez le code.",
    unavailable: "Caméra indisponible sur cet appareil. Saisissez le code de l'équipement.",
  };

  const camera = useQrCamera(videoRef, {
    paused: manualOpen || pending,
    onCode: (value) => {
      const last = lastRefused.current;
      if (last?.value === value && Date.now() - last.at < SAME_CODE_PAUSE_MS) return;
      setPending(true);
      void resolve(value, false).then((message) => {
        setPending(false);
        setFailure(message);
        lastRefused.current = message ? { value, at: Date.now() } : undefined;
      });
    },
  });

  return (
    <>
      <EnTete
        title="Scanner"
        {...(onBack ? { onBack } : {})}
        action={
          camera.torchSupported && (
            <button
              type="button"
              className="ep-entete__bouton"
              aria-label="Lampe"
              aria-pressed={camera.torchOn}
              onClick={() => void camera.toggleTorch()}
            >
              <Flashlight className="ep-icone" />
            </button>
          )
        }
      />
      <main className="viseur">
        <video ref={videoRef} className="viseur__video" playsInline muted aria-hidden />
        <div className="viseur__cadre" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="viseur__bas">
          {failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="ep-message__titre corps-fort sans-marge">
                <OctagonX className="ep-icone" />
                {failureTitle}
              </p>
              <p className="corps sans-marge">{failure}</p>
            </div>
          )}
          <p className="corps viseur__texte sans-marge" role="status">
            {pending ? pendingText : statusText[camera.status]}
          </p>
          <button
            type="button"
            className="ep-bouton corps-fort"
            onClick={() => {
              setManualOpen(true);
            }}
          >
            <Keyboard className="ep-icone" />
            Saisir le code
          </button>
        </div>
      </main>
      {manualOpen && (
        <SaisieCode
          submitLabel={submitLabel}
          onSubmit={(code) => resolve(code, true)}
          onClose={() => {
            setManualOpen(false);
          }}
        />
      )}
    </>
  );
}
