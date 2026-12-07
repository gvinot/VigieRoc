import type { ReturnProblem } from '@app/contracts';
import {
  ANOMALY_SEVERITIES,
  anomalyImmobilizes,
  anomalyPhysicalConditions,
  isImmobilizationImposed,
  isPhysicalConditionRequired,
  type AnomalySeverity,
  type PhysicalCondition,
} from '@app/domain';
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';
import { PHYSICAL_CONDITION_CHOICES } from '../controle/texte';
import { SEVERITY_HELP, SEVERITY_LABELS } from '../labels';
import { Interrupteur } from './Interrupteur';
import { PrisePhotos, usePhotos, type PhotoPrise } from './Photos';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * OPS-08 · Le signalement d'un problème, au retour (P6) ou depuis la fiche : ce qui ne va pas, la
 * gravité (Q39, validée le 03/12), l'immobilisation et les photos (maquette RetourProbleme). La
 * gravité n'a pas de valeur par défaut : c'est un point de sécurité (design system, Selecteur).
 * Majeure ou critique, l'immobilisation est imposée. `children` suit le bouton d'enregistrement.
 * [PROPOSITION du 07/12] Une fois la gravité choisie, l'état physique constaté : demandé pour une
 * anomalie majeure ou critique, parmi Usé, Endommagé et Hors d'usage ; facultatif pour une mineure.
 */
export function FormulaireProbleme({
  initial,
  initialPhotos,
  className,
  pending = false,
  canRestrict = true,
  failure,
  onDirty,
  onSave,
  children,
}: {
  /** Le problème déjà signalé, à modifier. */
  initial?: ReturnProblem | undefined;
  /** Les photos déjà prises pour ce signalement, avec leur vignette. */
  initialPhotos?: readonly PhotoPrise[] | undefined;
  className: string;
  /** L'envoi est en cours : le bouton attend. */
  pending?: boolean;
  /**
   * L'action « Immobiliser » est permise (`safety.restrict`, section 7). Sans elle, le choix
   * d'immobiliser une anomalie mineure n'est pas proposé ; l'immobilisation imposée par Q39 reste
   * ([VALIDÉ H56, 04/12]).
   */
  canRestrict?: boolean;
  /** La raison d'un échec de l'envoi. */
  failure?: string | undefined;
  /** Quelque chose est saisi : quitter le perdrait. */
  onDirty?: (dirty: boolean) => void;
  onSave: (problem: ReturnProblem, photos: readonly PhotoPrise[]) => void;
  children?: ReactNode;
}) {
  const [description, setDescription] = useState(initial?.description ?? '');
  const [severity, setSeverity] = useState<AnomalySeverity | undefined>(initial?.severity);
  // Le choix de la personne pour une gravité mineure ; imposé au-delà.
  const [immobilizeMinor, setImmobilizeMinor] = useState(
    initial?.severity === 'minor' && initial.immobilize,
  );
  const [condition, setCondition] = useState<PhysicalCondition | undefined>(
    initial?.physicalCondition,
  );
  const [errors, setErrors] = useState<{
    description?: string;
    severity?: string;
    condition?: string;
  }>({});
  const photos = usePhotos(initialPhotos);
  const descriptionId = useId();
  const descriptionHelpId = useId();
  const severityLabelId = useId();
  const severityHelpId = useId();
  const conditionLabelId = useId();
  const conditionHelpId = useId();

  const imposed = severity !== undefined && isImmobilizationImposed(severity);
  const immobilize =
    severity !== undefined && anomalyImmobilizes(severity, canRestrict && immobilizeMinor);
  // Mineure, sans l'action « Immobiliser » : le choix n'est pas proposé.
  const toggle = canRestrict || severity !== 'minor';
  const conditions = severity ? anomalyPhysicalConditions(severity) : [];
  const conditionRequired = severity !== undefined && isPhysicalConditionRequired(severity);
  // Un état choisi pour une mineure (« Bon ») ne vaut plus pour une majeure : il est à rechoisir.
  const chosenCondition = condition && conditions.includes(condition) ? condition : undefined;

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = description.trim();
    const next = {
      ...(text ? {} : { description: 'Décrivez ce qui ne va pas.' }),
      ...(severity ? {} : { severity: 'Choisissez la gravité.' }),
      ...(conditionRequired && !chosenCondition
        ? { condition: "Choisissez l'état physique constaté." }
        : {}),
    };
    setErrors(next);
    if (!text || !severity || (conditionRequired && !chosenCondition)) return;
    if (photos.sending || pending) return;
    onSave(
      {
        description: text,
        severity,
        immobilize,
        ...(chosenCondition ? { physicalCondition: chosenCondition } : {}),
        ...(photos.attached.length > 0 ? { photos: photos.attached } : {}),
      },
      photos.photos.filter((p) => p.state === 'sent'),
    );
  };

  const dirty = description.trim() !== '' || severity !== undefined || photos.photos.length > 0;
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

  return (
    <form className={className} onSubmit={submit} noValidate>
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

      {severity && (
        <div className={`ep-champ${errors.condition ? ' ep-champ--erreur' : ''}`}>
          <p id={conditionLabelId} className="ep-champ__libelle legende sans-marge">
            {conditionRequired ? 'État physique constaté' : 'État physique constaté (facultatif)'}
          </p>
          <div
            className="ep-puces"
            role="group"
            aria-labelledby={conditionLabelId}
            {...(errors.condition ? { 'aria-describedby': conditionHelpId } : {})}
          >
            {conditions.map((c) => (
              <button
                key={c}
                type="button"
                className="ep-puce corps-fort"
                aria-pressed={chosenCondition === c}
                onClick={() => {
                  // Facultatif pour une mineure : un second appui retire l'état choisi.
                  setCondition(!conditionRequired && chosenCondition === c ? undefined : c);
                  setErrors({
                    ...(errors.description ? { description: errors.description } : {}),
                    ...(errors.severity ? { severity: errors.severity } : {}),
                  });
                }}
              >
                {PHYSICAL_CONDITION_CHOICES[c]}
              </button>
            ))}
          </div>
          {errors.condition && (
            <p id={conditionHelpId} className="ep-champ__aide legende sans-marge">
              {errors.condition}
            </p>
          )}
        </div>
      )}

      {toggle && (
        <Interrupteur
          title="Immobiliser maintenant"
          help={
            severity === undefined
              ? canRestrict
                ? 'Imposé pour une gravité majeure ou critique, au choix pour une mineure.'
                : 'Imposé pour une gravité majeure ou critique.'
              : imposed
                ? 'Imposé pour une gravité majeure ou critique.'
                : "L'équipement ne sera plus utilisable avant la décision d'une personne habilitée."
          }
          checked={immobilize}
          imposed={imposed || severity === undefined}
          onChange={setImmobilizeMinor}
        />
      )}

      <PrisePhotos label="Ajouter une photo" photos={photos} />

      {failure && (
        <div className="ep-message ep-message--stop" role="alert">
          <p className="corps sans-marge">{failure}</p>
        </div>
      )}
      <button
        type="submit"
        className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
        disabled={photos.sending || pending}
      >
        {photos.sending ? 'Envoi de la photo…' : 'Enregistrer le signalement'}
      </button>
      {children}
    </form>
  );
}
