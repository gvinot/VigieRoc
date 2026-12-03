import { useId, useState, type SubmitEvent } from 'react';
import { Feuille } from '../ui/Feuille';

/**
 * Saisie manuelle du code (OPS-01), quand l'étiquette est abîmée ou la caméra indisponible.
 * La saisie est tolérante : « bau 142 » ouvre BAU-00142 (D-24, normalisé par l'API).
 */
export function SaisieCode({
  submitLabel,
  onSubmit,
  onClose,
}: {
  /** « Ouvrir la fiche », « Ajouter au prêt ». */
  submitLabel: string;
  /** Rend le message d'erreur à afficher, ou rien si le code est accepté. */
  onSubmit: (code: string) => Promise<string | undefined>;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const inputId = useId();
  const helpId = useId();

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!value.trim()) {
      setError("Saisissez le code de l'étiquette, par exemple BAU-00142.");
      return;
    }
    setPending(true);
    const message = await onSubmit(value);
    setPending(false);
    setError(message);
  };

  return (
    <Feuille label="Saisir le code" onClose={onClose}>
      <h2 className="titre-section sans-marge">Saisir le code</h2>
      <form className="feuille__section" onSubmit={(e) => void submit(e)} noValidate>
        <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
          <label className="ep-champ__libelle legende" htmlFor={inputId}>
            Code de l&apos;équipement
          </label>
          <div className="ep-champ__boite">
            <input
              id={inputId}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
              }}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="go"
              aria-describedby={helpId}
              aria-invalid={error !== undefined}
            />
          </div>
          <p id={helpId} className="ep-champ__aide legende sans-marge">
            {error ?? "Le code est écrit sur l'étiquette, par exemple BAU-00142."}
          </p>
        </div>
        <button
          type="submit"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={pending}
        >
          {submitLabel}
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onClose}>
          Annuler
        </button>
      </form>
    </Feuille>
  );
}
