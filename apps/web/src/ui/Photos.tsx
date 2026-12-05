import type { Photo } from '@app/contracts';
import { Camera, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { sendPhoto } from '../api/queries';
import { COLON } from '../controle/texte';
import { UnreadablePhotoError, reducePhoto } from './reduirePhoto';

/** Une photo prise sur le téléphone : sa vignette, et sa clé une fois envoyée au stockage. */
export interface PhotoPrise {
  readonly id: string;
  readonly name: string;
  /** Adresse locale de la vignette ; vide où le navigateur n'en donne pas. */
  readonly preview: string;
  readonly storageKey?: string;
  readonly state: 'sending' | 'sent' | 'failed';
  /** Pourquoi la photo n'est pas partie : image illisible, refus de l'API ou connexion. */
  readonly reason?: string;
  /** Le point du contrôle dont elle montre le défaut (décision du 05/12) ; absent sinon. */
  readonly point?: number;
}

/** La raison d'un échec, terminée par un point. */
function failureReason(error: unknown): string {
  if (error instanceof UnreadablePhotoError) return error.message;
  if (error instanceof ApiError) return `${error.message}.`;
  return "Elle n'a pas pu partir : vérifiez la connexion.";
}

const localPreview = (file: File) =>
  typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
const releasePreview = (preview: string) => {
  if (preview && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(preview);
};

/**
 * Les photos d'une opération (phase B, section 9 : prises et affichées, perdues à la
 * réinitialisation). Chaque photo est réduite sur le téléphone ([PROPOSITION H58]), puis part au
 * stockage dès qu'elle est prise ([HYPOTHÈSE H54]) ;
 * l'opération joint ensuite celles qui sont envoyées. `initial` reprend les photos d'un
 * signalement qu'on rouvre ; une vignette retirée libère sa copie locale.
 */
export function usePhotos(initial: readonly PhotoPrise[] = []) {
  const [photos, setPhotos] = useState<readonly PhotoPrise[]>(initial);
  const counter = useRef(initial.length);

  const update = (id: string, change: Partial<PhotoPrise>) => {
    setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));
  };
  const add = async (file: File, point?: number) => {
    counter.current += 1;
    const id = `${String(counter.current)}-${file.name}`;
    setPhotos((all) => [
      ...all,
      {
        id,
        name: file.name,
        preview: localPreview(file),
        state: 'sending',
        ...(point !== undefined ? { point } : {}),
      },
    ]);
    try {
      update(id, { storageKey: await sendPhoto(await reducePhoto(file)), state: 'sent' });
    } catch (error) {
      update(id, { state: 'failed', reason: failureReason(error) });
    }
  };
  const remove = (id: string) => {
    setPhotos((all) => {
      const gone = all.find((p) => p.id === id);
      if (gone) releasePreview(gone.preview);
      return all.filter((p) => p.id !== id);
    });
  };
  const attached = photos.flatMap((p) => (p.storageKey ? [{ storageKey: p.storageKey }] : []));
  return {
    photos,
    add,
    remove,
    /** Les photos à joindre à l'opération : celles qui sont envoyées. */
    attached,
    /** Celles d'un point du contrôle, envoyées (décision du 05/12). */
    attachedTo: (point: number) =>
      photos.flatMap((p) =>
        p.point === point && p.storageKey ? [{ storageKey: p.storageKey }] : [],
      ),
    /** Une photo part encore : l'opération attend. */
    sending: photos.some((p) => p.state === 'sending'),
  };
}

export type Photos = ReturnType<typeof usePhotos>;

/**
 * Le bouton qui ouvre l'appareil photo (maquettes PretValider, RemiseValider, RetourProbleme),
 * puis les vignettes des photos prises, chacune retirable. Avec `point`, seulement les photos de ce
 * point du contrôle, et celles qu'on prend y sont rattachées (décision du 05/12).
 */
export function PrisePhotos({
  label,
  photos,
  point,
  listLabel = 'Photos prises',
}: {
  label: string;
  photos: Photos;
  point?: number;
  listLabel?: string;
}) {
  const inputId = useId();
  const shown = photos.photos.filter((p) => p.point === point);
  const failed = shown.flatMap((p, i) =>
    p.state === 'failed' ? [{ id: p.id, n: i + 1, reason: p.reason }] : [],
  );
  return (
    <div className="photos">
      {shown.length > 0 && (
        <ul className="photos__liste" aria-label={listLabel}>
          {shown.map((p, i) => (
            <li key={p.id} className="photos__vignette">
              {p.preview ? (
                <img src={p.preview} alt={`Photo ${String(i + 1)}`} />
              ) : (
                <span className="legende">{`Photo ${String(i + 1)}`}</span>
              )}
              {p.state === 'sending' && (
                <span className="photos__etat legende" role="status">
                  Envoi…
                </span>
              )}
              <button
                type="button"
                className="photos__retirer"
                aria-label={`Retirer la photo ${String(i + 1)}`}
                onClick={() => {
                  photos.remove(p.id);
                }}
              >
                <X className="ep-icone" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed.length > 0 && (
        <div className="ep-message ep-message--stop" role="alert">
          {failed.map((f) => (
            <p key={f.id} className="corps sans-marge">
              {`Photo ${String(f.n)} refusée${COLON} ${f.reason ?? ''}`}
            </p>
          ))}
          <p className="corps sans-marge">Retirez-la, puis reprenez la photo.</p>
        </div>
      )}
      {/* Le champ reste atteignable au clavier ; le bouton visible est son libellé. */}
      <input
        id={inputId}
        className="photos__fichier"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void photos.add(file, point);
        }}
      />
      <label htmlFor={inputId} className="ep-bouton ep-bouton--pleine corps-fort photos__bouton">
        <Camera className="ep-icone" aria-hidden="true" />
        {label}
      </label>
    </div>
  );
}

/** « 2, jointes à l'emprunt » : la ligne « Photos » d'une opération enregistrée. */
export function photosText(count: number, to: string): string {
  return `${String(count)}, jointe${count > 1 ? 's' : ''} ${to}`;
}

/** Les photos enregistrées avec une opération, affichées depuis le stockage. */
export function VignettesPhotos({ photos, label }: { photos: readonly Photo[]; label: string }) {
  if (photos.length === 0) return null;
  return (
    <ul className="photos__liste" aria-label={label}>
      {photos.map((p, i) => (
        <li key={p.id} className="photos__vignette">
          <img src={p.url} alt={`Photo ${String(i + 1)}, ${p.name}`} />
        </li>
      ))}
    </ul>
  );
}
