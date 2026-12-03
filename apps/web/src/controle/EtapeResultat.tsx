import type { InspectionPreview } from '@app/contracts';
import { PHYSICAL_CONDITIONS, type AnomalySeverity, type PhysicalCondition } from '@app/domain';
import { Check, OctagonX, TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { formatDate } from '../format';
import { SAFETY_STATUS_LABELS, SEVERITY_HELP, SEVERITY_LABELS } from '../labels';
import { COLON, NBSP, PHYSICAL_CONDITION_CHOICES, countPoints } from './texte';

/** H23 : un contrôle non conforme immobilise ; la gravité est majeure ou critique (Q39). */
const SEVERITIES: readonly AnomalySeverity[] = ['major', 'critical'];

export interface ErreursResultat {
  readonly condition?: string;
  readonly severity?: string;
}

/** « le point « Sangles » est non conforme », « les points « A » et « B » sont non conformes ». */
function nonCompliantSentence(labels: readonly string[]): string {
  const quoted = labels.map((l) => `«${NBSP}${l}${NBSP}»`);
  if (quoted.length === 1) return `Le point ${quoted[0] ?? ''} est non conforme.`;
  const list = `${quoted.slice(0, -1).join(', ')} et ${quoted.at(-1) ?? ''}`;
  return `Les points ${list} sont non conformes.`;
}

/**
 * OPS-07 · Contrôle : état et résultat (P7, étapes 3 et 4), d'après les maquettes ControleResultat
 * et ControleNonConforme. L'état physique et les observations se saisissent ; le résultat, le
 * nouveau statut et la prochaine échéance sont ceux que l'API renvoie (POST /inspections/preview),
 * jamais calculés par l'écran. Non conforme : la gravité de l'anomalie se choisit (Q39, H23).
 */
export function EtapeResultat({
  code,
  modelName,
  inspectorName,
  preview,
  previewFailure,
  condition,
  onCondition,
  notes,
  onNotes,
  severity,
  onSeverity,
  errors,
  failure,
  pending,
  onSubmit,
}: {
  code: string;
  modelName: string;
  inspectorName: string | undefined;
  preview: InspectionPreview | undefined;
  previewFailure: string | undefined;
  condition: PhysicalCondition | undefined;
  onCondition: (condition: PhysicalCondition) => void;
  notes: string;
  onNotes: (notes: string) => void;
  severity: AnomalySeverity | undefined;
  onSeverity: (severity: AnomalySeverity) => void;
  errors: ErreursResultat;
  failure: string | undefined;
  pending: boolean;
  onSubmit: () => void;
}) {
  const ids = {
    condition: useId(),
    conditionHelp: useId(),
    notes: useId(),
    severity: useId(),
    severityHelp: useId(),
    stop: useId(),
  };
  const nonCompliant = preview?.result === 'non_compliant';

  return (
    <>
      <main className="ecran__contenu">
        <div>
          <p className="code texte-doux sans-marge">{code}</p>
          <h2 className="titre-ecran sans-marge">{modelName}</h2>
          {inspectorName && (
            <p className="legende texte-doux sans-marge">
              {`Contrôle par ${inspectorName} · habilitation EPI`}
            </p>
          )}
        </div>
        <p className="surtitre capitales texte-doux sans-marge">Étape 2 sur 2 · État et résultat</p>

        <div className={`ep-champ${errors.condition ? ' ep-champ--erreur' : ''}`}>
          <p id={ids.condition} className="ep-champ__libelle legende sans-marge">
            État physique
          </p>
          <div
            className="ep-puces"
            role="group"
            aria-labelledby={ids.condition}
            {...(errors.condition ? { 'aria-describedby': ids.conditionHelp } : {})}
          >
            {PHYSICAL_CONDITIONS.map((c) => (
              <button
                key={c}
                type="button"
                className="ep-puce corps-fort"
                aria-pressed={condition === c}
                onClick={() => {
                  onCondition(c);
                }}
              >
                {PHYSICAL_CONDITION_CHOICES[c]}
              </button>
            ))}
          </div>
          {errors.condition && (
            <p id={ids.conditionHelp} className="ep-champ__aide legende sans-marge">
              {errors.condition}
            </p>
          )}
        </div>

        <div className="ep-champ">
          <label className="ep-champ__libelle legende" htmlFor={ids.notes}>
            Observations (facultatif)
          </label>
          <div className="ep-champ__boite ep-champ__boite--zone">
            <textarea
              id={ids.notes}
              rows={2}
              value={notes}
              onChange={(e) => {
                onNotes(e.target.value);
              }}
            />
          </div>
        </div>

        {previewFailure ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{previewFailure}</p>
          </div>
        ) : preview === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Calcul du résultat…
          </p>
        ) : nonCompliant ? (
          <>
            <div className="ep-message ep-message--stop" role="status" aria-labelledby={ids.stop}>
              <p id={ids.stop} className="ep-message__titre corps-fort sans-marge">
                <OctagonX className="ep-icone" />
                Contrôle non conforme
              </p>
              <p className="corps sans-marge">
                {`${nonCompliantSentence(preview.nonCompliant.map((p) => p.label))} À l'enregistrement, ${code} passe ${SAFETY_STATUS_LABELS[preview.safetyStatusAfter]} et une anomalie est ouverte.`}
              </p>
            </div>
            <div className={`ep-champ${errors.severity ? ' ep-champ--erreur' : ''}`}>
              <p id={ids.severity} className="ep-champ__libelle legende sans-marge">
                Gravité de l&apos;anomalie
              </p>
              <div
                className="ep-selecteur"
                role="group"
                aria-labelledby={ids.severity}
                aria-describedby={ids.severityHelp}
              >
                {SEVERITIES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={severity === s}
                    onClick={() => {
                      onSeverity(s);
                    }}
                  >
                    {SEVERITY_LABELS[s]}
                  </button>
                ))}
              </div>
              <p id={ids.severityHelp} className="ep-champ__aide legende sans-marge">
                {errors.severity ??
                  (severity
                    ? `${SEVERITY_LABELS[severity]}${COLON} ${SEVERITY_HELP[severity]}`
                    : `Majeure ou critique${COLON} à choisir.`)}
              </p>
            </div>
          </>
        ) : (
          <>
            <dl className="ep-liste">
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Résultat</dt>
                <dd className="ep-liste__valeur etiquette controle-conforme">
                  <Check className="ep-icone" />
                  Conforme
                </dd>
              </div>
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Nouveau statut</dt>
                <dd className="ep-liste__valeur etiquette">
                  {SAFETY_STATUS_LABELS[preview.safetyStatusAfter]}
                </dd>
              </div>
              {preview.nextDueOn && (
                <div className="ep-liste__ligne">
                  <dt className="ep-liste__libelle legende">Prochain contrôle</dt>
                  <dd className="ep-liste__valeur etiquette">{formatDate(preview.nextDueOn)}</dd>
                </div>
              )}
              {preview.watch.length > 0 && (
                <div className="ep-liste__ligne">
                  <dt className="ep-liste__libelle legende">À surveiller</dt>
                  <dd className="ep-liste__valeur etiquette">
                    {`${countPoints(preview.watch.length)}, noté${preview.watch.length > 1 ? 's' : ''} dans l'historique`}
                  </dd>
                </div>
              )}
            </dl>
            {preview.restrictingComponents.length > 0 && (
              <div className="ep-message ep-message--attente" role="status">
                <p className="ep-message__titre corps-fort sans-marge">
                  <TriangleAlert className="ep-icone" />
                  Statut fixé par un composant
                </p>
                {preview.restrictingComponents.map((c) => (
                  <p key={c.code} className="corps sans-marge">
                    {`${c.code}, ${c.typeName.toLowerCase()}${COLON} ${SAFETY_STATUS_LABELS[c.safetyStatus]}. L'ensemble prend le statut le plus restrictif de ses composants.`}
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <footer className="ecran__pied">
        {failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{failure}</p>
          </div>
        )}
        <button
          type="button"
          className={`ep-bouton ep-bouton--pleine ${nonCompliant ? 'ep-bouton--danger corps-fort' : 'ep-bouton--principal bouton'}`}
          disabled={pending || preview === undefined}
          onClick={onSubmit}
        >
          {nonCompliant ? 'Enregistrer et immobiliser' : 'Enregistrer le contrôle'}
        </button>
      </footer>
    </>
  );
}
