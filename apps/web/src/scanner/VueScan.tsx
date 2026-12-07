import { Flashlight, Keyboard, OctagonX, SwitchCamera } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { confirmLabelScan } from '../api/queries';
import { EnTete } from '../ui/EnTete';
import { SaisieCode } from './SaisieCode';
import { useQrCamera, type CameraStatus } from './useQrCamera';

/** Le même QR n'est pas relu en boucle tant qu'il reste devant la caméra. */
const SAME_CODE_PAUSE_MS = 3000;

/**
 * La caméra et la saisie du code (OPS-01), pour ouvrir une fiche ou ajouter un équipement à une
 * opération. `resolve` rend la raison d'un refus, ou rien si le code est accepté. Chaque code lu
 * par la caméra confirme aussi son étiquette (demande du 06/12, H103).
 *
 * En rafale, l'écran fournit lui-même la réponse à chaque scan (design system, RetourScan) et ce
 * qui suit : `burst` remplace alors le message de refus.
 *
 * [PROPOSITION du 07/12, H127] Lire de près : « ×2 » si la caméra zoome jusque-là, et un conseil
 * après 3 s sans lecture. Sur un téléphone qui ne permet ni l'un ni l'autre, rien ne change.
 * Décision du 07/12 ([HYPOTHÈSE H139 à H142]) : l'image est lue autour du cadre de visée ; la
 * toucher fait la mise au point si le téléphone le permet ; « Changer de caméra » s'il en a
 * plusieurs à l'arrière.
 */
export function VueScan({
  title = 'Scanner',
  onBack,
  resolve,
  readyText,
  pendingText,
  failureTitle,
  submitLabel,
  mode,
  burst,
}: {
  /** Le titre de l'en-tête, par exemple « Remise · Sortie falaise ». */
  title?: string;
  /** Retour (EnTete, 06/12) : le scanner lui-même n'est pas une racine de la barre du bas. */
  onBack: () => void;
  resolve: (raw: string, typed: boolean) => Promise<string | undefined>;
  /** La consigne quand la caméra tourne. */
  readyText: string;
  pendingText: string;
  failureTitle: string;
  /** Le bouton de la saisie du code. */
  submitLabel: string;
  /** Le choix du mode de scan, sous l'en-tête. */
  mode?: ReactNode;
  burst?: {
    /** « 13 scannés », en haut du viseur. */
    readonly counter?: string | undefined;
    /** La réponse au dernier scan, au-dessus de la consigne. */
    readonly feedback?: ReactNode;
    /** L'action qui suit, sous la saisie du code. */
    readonly action?: ReactNode;
  };
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const aimRef = useRef<HTMLDivElement>(null);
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

  const queryClient = useQueryClient();
  const camera = useQrCamera(videoRef, {
    aimRef,
    paused: manualOpen || pending,
    onCode: (value) => {
      const last = lastRefused.current;
      if (last?.value === value && Date.now() - last.at < SAME_CODE_PAUSE_MS) return;
      // Demande du 06/12 (H103) : un code lu par la caméra confirme son étiquette, sur tout écran
      // de scan, que l'écran l'accepte ou non. « Saisir le code » ne passe pas par ici. Un QR qui
      // n'est pas du club est refusé par l'API, sans suite.
      void confirmLabelScan(value)
        .then((r) => {
          if (!r.confirmed) return;
          for (const queryKey of [['equipment'], ['neighbors'], ['scan', r.code]]) {
            void queryClient.invalidateQueries({ queryKey });
          }
        })
        .catch(() => undefined);
      setPending(true);
      void resolve(value, false).then((message) => {
        setPending(false);
        setFailure(message);
        // En rafale, un QR accepté reste aussi devant la caméra : il n'est pas relu aussitôt.
        lastRefused.current = message || burst ? { value, at: Date.now() } : undefined;
      });
    },
  });

  return (
    <>
      <EnTete
        title={title}
        onBack={onBack}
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
      {mode}
      <main className="viseur">
        {burst?.counter && (
          <p className="viseur__compteur ep-pastille etiquette sans-marge" aria-live="polite">
            {burst.counter}
          </p>
        )}
        {/* Toucher l'image fait la mise au point à cet endroit, si le téléphone le permet. */}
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
        <div className="viseur__bas">
          {burst?.feedback}
          {!burst && failure && (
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
            {!pending && camera.stale && (
              <>
                <br />
                Éloignez un peu le téléphone si l&apos;image est floue.
              </>
            )}
          </p>
          {(camera.zoomSupported || camera.canSwitchCamera) && (
            <div className="viseur__reglages">
              {camera.zoomSupported && (
                <button
                  type="button"
                  className="ep-puce viseur__zoom"
                  aria-label="Zoom ×2"
                  aria-pressed={camera.zoomOn}
                  onClick={() => void camera.toggleZoom()}
                >
                  ×2
                </button>
              )}
              {camera.canSwitchCamera && (
                <button type="button" className="ep-puce" onClick={camera.switchCamera}>
                  <SwitchCamera className="ep-icone" aria-hidden="true" />
                  Changer de caméra
                </button>
              )}
            </div>
          )}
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
          {burst?.action}
        </div>
      </main>
      {manualOpen && (
        <SaisieCode
          submitLabel={submitLabel}
          onSubmit={async (code) => {
            const message = await resolve(code, true);
            // En rafale, l'écran reste : la saisie se ferme pour montrer la réponse au scan.
            if (message === undefined && burst) setManualOpen(false);
            return message;
          }}
          onClose={() => {
            setManualOpen(false);
          }}
        />
      )}
    </>
  );
}
