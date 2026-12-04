import type { ReturnItem, ReturnProblem } from '@app/contracts';
import {
  ANOMALY_SEVERITIES,
  anomalyImmobilizes,
  isImmobilizationImposed,
  type AnomalySeverity,
} from '@app/domain';
import { useId, useState, type SubmitEvent } from 'react';
import { SEVERITY_HELP, SEVERITY_LABELS } from '../labels';
import { Feuille } from '../ui/Feuille';
import { Interrupteur } from '../ui/Interrupteur';
import { PrisePhotos, usePhotos, type PhotoPrise } from '../ui/Photos';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * OPS-08 · Signaler un problème pendant le retour (P6, étape 2) : ce qui ne va pas, la gravité
 * (Q39, validée le 03/12) et l'immobilisation. La gravité n'a pas de valeur par défaut : c'est un
 * point de sécurité (design system, Selecteur). Majeure ou critique, l'immobilisation est imposée.
 * Le signalement part avec le retour, à la validation (H14), avec ses photos (maquette
 * RetourProbleme, section 9), jointes à l'anomalie.
 */
export function SignalerProbleme({
  item,
  initial,
  initialPhotos,
  onSave,
  onRemove,
  onClose,
}: {
  item: ReturnItem;
  /** Le problème déjà signalé sur cette ligne, à modifier. */
  initial?: ReturnProblem | undefined;
  /** Les photos déjà prises pour ce signalement, avec leur vignette. */
  initialPhotos?: readonly PhotoPrise[] | undefined;
  onSave: (problem: ReturnProblem, photos: readonly PhotoPrise[]) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [description, setDescription] = useState(initial?.description ?? '');
  const [severity, setSeverity] = useState<AnomalySeverity | undefined>(initial?.severity);
  // Le choix de la personne pour une gravité mineure ; imposé au-delà.
  const [immobilizeMinor, setImmobilizeMinor] = useState(
    initial?.severity === 'minor' && initial.immobilize,
  );
  const [errors, setErrors] = useState<{ description?: string; severity?: string }>({});
  const photos = usePhotos(initialPhotos);
  const descriptionId = useId();
  const descriptionHelpId = useId();
  const severityLabelId = useId();
  const severityHelpId = useId();

  const imposed = severity !== undefined && isImmobilizationImposed(severity);
  const immobilize = severity !== undefined && anomalyImmobilizes(severity, immobilizeMinor);

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = description.trim();
    const next = {
      ...(text ? {} : { description: 'Décrivez ce qui ne va pas.' }),
      ...(severity ? {} : { severity: 'Choisissez la gravité.' }),
    };
    setErrors(next);
    if (!text || !severity || photos.sending) return;
    onSave(
      {
        description: text,
        severity,
        immobilize,
        ...(photos.attached.length > 0 ? { photos: photos.attached } : {}),
      },
      photos.photos.filter((p) => p.state === 'sent'),
    );
  };

  return (
    <Feuille label={`Problème sur ${item.code}`} onClose={onClose}>
      <div>
        <h2 className="titre-section sans-marge">Problème sur {item.code}</h2>
        <p className="legende texte-doux sans-marge">{item.modelName}</p>
      </div>
      <form className="feuille__section" onSubmit={submit} noValidate>
        <div className={`ep-champ${errors.description ? ' ep-champ--erreur' : ''}`}>
          <label className="ep-champ__libelle legende" htmlFor={descriptionId}>
            Ce qui ne va pas
          </label>
          <div className="ep-champ__boite ep-champ__boite--zone">
            <textarea
              id={descriptionId}
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              aria-invalid={errors.description !== undefined}
              {...(errors.description ? { 'aria-describedby': descriptionHelpId } : {})}
            />
          </div>
          {errors.description && (
            <p id={descriptionHelpId} className="ep-champ__aide legende sans-marge">
              {errors.description}
            </p>
          )}
        </div>

        <div className={`ep-champ${errors.severity ? ' ep-champ--erreur' : ''}`}>
          <p id={severityLabelId} className="ep-champ__libelle legende sans-marge">
            Gravité
          </p>
          <div
            className="ep-selecteur"
            role="group"
            aria-labelledby={severityLabelId}
            aria-describedby={severityHelpId}
          >
            {ANOMALY_SEVERITIES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={severity === s}
                onClick={() => {
                  setSeverity(s);
                  setErrors(errors.description ? { description: errors.description } : {});
                }}
              >
                {SEVERITY_LABELS[s]}
              </button>
            ))}
          </div>
          <p id={severityHelpId} className="ep-champ__aide legende sans-marge">
            {errors.severity ??
              (severity
                ? `${SEVERITY_LABELS[severity]}${COLON} ${SEVERITY_HELP[severity]}`
                : `Mineure, majeure ou critique${COLON} à choisir.`)}
          </p>
        </div>

        <Interrupteur
          title="Immobiliser maintenant"
          help={
            severity === undefined
              ? 'Imposé pour une gravité majeure ou critique, au choix pour une mineure.'
              : imposed
                ? 'Imposé pour une gravité majeure ou critique.'
                : "L'équipement ne sera plus utilisable avant la décision d'une personne habilitée."
          }
          checked={immobilize}
          imposed={imposed || severity === undefined}
          onChange={setImmobilizeMinor}
        />

        <PrisePhotos label="Ajouter une photo" photos={photos} />

        <button
          type="submit"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={photos.sending}
        >
          {photos.sending ? 'Envoi de la photo…' : 'Enregistrer le signalement'}
        </button>
        {initial ? (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={onRemove}
          >
            Retirer le signalement
          </button>
        ) : (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={onClose}
          >
            Annuler
          </button>
        )}
      </form>
    </Feuille>
  );
}
