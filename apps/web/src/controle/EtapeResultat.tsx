import type { InspectionPoint, InspectionPreview } from '@app/contracts';
import {
  ANOMALY_NATURES,
  type AnomalyNature,
  type AnomalySeverity,
  type PhysicalCondition,
} from '@app/domain';
import { Check, OctagonX, TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { formatDate } from '../format';
import { PrisePhotos, type Photos } from '../ui/Photos';
import {
  ANOMALY_NATURE_HELP,
  ANOMALY_NATURE_LABELS,
  SAFETY_STATUS_LABELS,
  SEVERITY_HELP,
  SEVERITY_LABELS,
} from '../labels';
import { COLON, NBSP, PHYSICAL_CONDITION_CHOICES, countPoints } from './texte';
import { NomInterne } from '../ui/NomInterne';

/** H23 : un contrôle non conforme immobilise ; la gravité est majeure ou critique (Q39). */
const SEVERITIES: readonly AnomalySeverity[] = ['major', 'critical'];

export interface ErreursResultat {
  readonly condition?: string;
  readonly nature?: string;
  readonly severity?: string;
}

/** « A », « B » et « C ». */
const joinFr = (items: readonly string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} et ${items.at(-1) ?? ''}` : (items[0] ?? '');

/**
 * « Le point « A » est non conforme », « Les points « A » et « B » sont non conformes ». Pour une
 * dégaine, chaque point dit son composant : « « A » de MOU-00069 » (P7, étape 5).
 */
function nonCompliantSentence(points: readonly InspectionPoint[]): string {
  const quoted = points.map(
    (p) => `«${NBSP}${p.label}${NBSP}»${p.component ? ` de ${p.component.code}` : ''}`,
  );
  if (quoted.length === 1) return `Le point ${quoted[0] ?? ''} est non conforme.`;
  return `Les points ${joinFr(quoted)} sont non conformes.`;
}

/** Ce qui passe immobilisé : l'équipement, et pour une dégaine les composants en cause. */
function immobilizedSentence(code: string, status: string, points: readonly InspectionPoint[]) {
  const components = [...new Set(points.flatMap((p) => (p.component ? [p.component.code] : [])))];
  return components.length === 0
    ? `À l'enregistrement, ${code} passe ${status} et une anomalie est ouverte.`
    : `À l'enregistrement, ${joinFr([code, ...components])} passent ${status} et une anomalie est ouverte.`;
}

/**
 * OPS-07 · Contrôle : état et résultat (P7, étapes 3 et 4), d'après les maquettes ControleResultat
 * et ControleNonConforme. L'état physique et les observations se saisissent ; le résultat, le
 * nouveau statut et la prochaine échéance sont ceux que l'API renvoie (POST /inspections/preview),
 * jamais calculés par l'écran. Non conforme : la gravité de l'anomalie se choisit (Q39, H23).
 */
/** « Ajouter une photo · 2 photos » (maquettes ControleResultat et ControleNonConforme). */
const photosLabel = (count: number) =>
  count === 0
    ? 'Ajouter une photo'
    : `Ajouter une photo · ${String(count)} photo${count > 1 ? 's' : ''}`;

export function EtapeResultat({
  code,
  modelName,
  internalName,
  inspectorName,
  inspectedOn,
  maxInspectedOn,
  onInspectedOn,
  preview,
  previewFailure,
  condition,
  onCondition,
  notes,
  onNotes,
  nature,
  onNature,
  severity,
  onSeverity,
  errors,
  failure,
  pending,
  onSubmit,
  photos,
  forAnomaly = false,
}: {
  code: string;
  modelName: string;
  /** Réponse du club du 18/12 (suite de Q104) : le nom interne sous le modèle, quand il existe. */
  internalName?: string | undefined;
  inspectorName: string | undefined;
  /**
   * Décision du 05/12 : la date du contrôle, aujourd'hui par défaut, modifiable vers le passé.
   * L'API la vérifie et en calcule la prochaine échéance.
   */
  inspectedOn: string;
  /** Aujourd'hui : le champ ne propose pas de date future ; l'API la refuserait. */
  maxInspectedOn: string;
  onInspectedOn: (value: string) => void;
  preview: InspectionPreview | undefined;
  previewFailure: string | undefined;
  condition: PhysicalCondition | undefined;
  onCondition: (condition: PhysicalCondition) => void;
  notes: string;
  onNotes: (notes: string) => void;
  /**
   * [VALIDÉ le 07/12, H147] La nature de l'anomalie que le contrôle non conforme ouvre ; l'état
   * physique noté par le contrôle en est l'état déclaré.
   */
  nature: AnomalyNature | undefined;
  onNature: (nature: AnomalyNature) => void;
  severity: AnomalySeverity | undefined;
  onSeverity: (severity: AnomalySeverity) => void;
  errors: ErreursResultat;
  failure: string | undefined;
  pending: boolean;
  onSubmit: () => void;
  /** P7, étape 3 : les photos, jointes au contrôle (D-23). */
  photos: Photos;
  /**
   * Le contrôle d'une remise en service, lié à l'anomalie (P8, [HYPOTHÈSE H43]) : il n'ouvre pas
   * d'autre anomalie, donc pas de gravité à choisir.
   */
  forAnomaly?: boolean;
}) {
  const ids = {
    date: useId(),
    condition: useId(),
    conditionHelp: useId(),
    notes: useId(),
    nature: useId(),
    natureHelp: useId(),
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
          <NomInterne name={internalName} bloc />
          {inspectorName && (
            <p className="legende texte-doux sans-marge">
              {`Contrôle par ${inspectorName} · habilitation EPI`}
            </p>
          )}
        </div>
        <p className="surtitre capitales texte-doux sans-marge">Étape 2 sur 2 · État et résultat</p>

        <div className="ep-champ">
          <label className="ep-champ__libelle legende" htmlFor={ids.date}>
            Date du contrôle
          </label>
          <div className="ep-champ__boite">
            <input
              id={ids.date}
              type="date"
              required
              value={inspectedOn}
              max={maxInspectedOn}
              onChange={(e) => {
                onInspectedOn(e.target.value);
              }}
            />
          </div>
        </div>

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
            {/* Réponse du club du 05/12 : seuls les états que l'API permet pour ce contrôle. */}
            {(preview?.physicalConditions ?? []).map((c) => (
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

        <PrisePhotos label={photosLabel(photos.photos.length)} photos={photos} />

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
                {`${nonCompliantSentence(preview.nonCompliant)} ${immobilizedSentence(code, SAFETY_STATUS_LABELS[preview.safetyStatusAfter], preview.nonCompliant)}`}
              </p>
            </div>
            {forAnomaly ? (
              <p className="corps sans-marge">
                L&apos;anomalie reste ouverte : la remise en service sera refusée.
              </p>
            ) : (
              <>
                <div className={`ep-champ${errors.nature ? ' ep-champ--erreur' : ''}`}>
                  <p id={ids.nature} className="ep-champ__libelle legende sans-marge">
                    Nature de l&apos;anomalie
                  </p>
                  <div
                    className="ep-puces"
                    role="group"
                    aria-labelledby={ids.nature}
                    aria-describedby={ids.natureHelp}
                  >
                    {ANOMALY_NATURES.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="ep-puce corps-fort"
                        aria-pressed={nature === n}
                        onClick={() => {
                          onNature(n);
                        }}
                      >
                        {ANOMALY_NATURE_LABELS[n]}
                      </button>
                    ))}
                  </div>
                  <p id={ids.natureHelp} className="ep-champ__aide legende sans-marge">
                    {errors.nature ??
                      (nature
                        ? `${ANOMALY_NATURE_LABELS[nature]}${COLON} ${ANOMALY_NATURE_HELP[nature]}`
                        : `Dégât constaté, événement subi ou autre${COLON} à choisir.`)}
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
            )}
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
          disabled={pending || preview === undefined || photos.sending}
          onClick={onSubmit}
        >
          {photos.sending
            ? 'Envoi de la photo…'
            : nonCompliant && !forAnomaly
              ? 'Enregistrer et immobiliser'
              : 'Enregistrer le contrôle'}
        </button>
      </footer>
    </>
  );
}
