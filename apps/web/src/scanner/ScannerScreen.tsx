import { useQueryClient } from '@tanstack/react-query';
import { Flashlight, Keyboard, OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { scanQuery } from '../api/queries';
import { ficheHref, type FicheState } from '../fiche/FicheRapideScreen';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { SaisieCode } from './SaisieCode';
import { useQrCamera, type CameraStatus } from './useQrCamera';

/** Le même QR refusé n'est pas relu en boucle tant qu'il reste devant la caméra. */
const SAME_CODE_PAUSE_MS = 3000;

const STATUS_TEXT: Readonly<Record<CameraStatus, string>> = {
  starting: "Visez l'étiquette QR de l'équipement. La fiche s'ouvre dès la lecture.",
  running: "Visez l'étiquette QR de l'équipement. La fiche s'ouvre dès la lecture.",
  denied:
    "L'accès à la caméra est refusé. Autorisez-le dans les réglages du navigateur, ou saisissez le code.",
  unavailable: "Caméra indisponible sur cet appareil. Saisissez le code de l'équipement.",
};

function failureText(error: unknown, typed: boolean): string {
  if (error instanceof ApiError && error.code === 'scan.unknown_code') {
    return `${error.message}. Vérifiez le code sur l'étiquette.`;
  }
  if (error instanceof ApiError && error.code === 'scan.invalid_code') {
    return typed
      ? `${error.message}. Saisissez le code de l'étiquette, par exemple BAU-00142.`
      : "Ce QR n'est pas une étiquette du club.";
  }
  if (error instanceof ApiError && error.code === 'auth.forbidden') {
    return "Votre profil ne permet pas d'ouvrir les fiches.";
  }
  return "La fiche n'a pas pu être chargée. Réessayez dans un instant.";
}

/** OPS-01 : scanner un QR du club, ou saisir le code, pour ouvrir la fiche rapide. */
export function ScannerScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const lastRefused = useRef<{ value: string; at: number } | undefined>(undefined);

  /** Ouvre la fiche, ou rend la raison du refus. */
  const resolve = async (raw: string, typed: boolean): Promise<string | undefined> => {
    try {
      // Un scan veut l'état de maintenant : pas de réponse en cache.
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      const code = data.equipment.code;
      queryClient.setQueryData(scanQuery(code).queryKey, data);
      const state: FicheState = { access: 'scan' };
      void navigate(ficheHref(code), { state });
      return undefined;
    } catch (error) {
      return failureText(error, typed);
    }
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
    <div className="ecran">
      <EnTete
        title="Scanner"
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
                Fiche non ouverte
              </p>
              <p className="corps sans-marge">{failure}</p>
            </div>
          )}
          <p className="corps viseur__texte sans-marge" role="status">
            {pending ? 'Ouverture de la fiche…' : STATUS_TEXT[camera.status]}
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
      <BarreNavigation />
      {manualOpen && (
        <SaisieCode
          onSubmit={(code) => resolve(code, true)}
          onClose={() => {
            setManualOpen(false);
          }}
        />
      )}
    </div>
  );
}
