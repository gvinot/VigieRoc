import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useParams } from 'react-router';
import { anomalyQuery, useMe } from '../api/queries';
import { SAFETY_STATUS_LABELS } from '../labels';
import { EnTete } from '../ui/EnTete';
import {
  Arret,
  Attente,
  DecisionEnregistree,
  TitreEquipement,
  useDecision,
  ChampEtatPhysique,
  useEtatDecision,
  useSortieSaisie,
} from './commun';
import { anomalieHref } from './texte';

type Outcome = 'disposal' | 'reassigned';

/**
 * OPS-09 · Remplacer un composant d'un ensemble (P8, RM-15), d'après la maquette
 * AnomalieComposant. L'ensemble garde son identité ; le composant retiré est rebuté (rebut
 * proposé, RM-06) ou réaffecté ; le nouveau vient des composants libres du même type que l'API
 * propose ([HYPOTHÈSE H44]). L'API recalcule la date limite de l'ensemble.
 * [HYPOTHÈSE H48] Le nouveau composant se choisit dans la liste : le scan viendra avec la caméra.
 */
export function ComposantScreen() {
  const { id = '' } = useParams();
  const anomaly = useQuery(anomalyQuery(id));
  const me = useMe().data;
  const [removedCode, setRemovedCode] = useState<string>();
  const [addedCode, setAddedCode] = useState<string>();
  const [outcome, setOutcome] = useState<Outcome>();
  const [errors, setErrors] = useState<{ added?: string; outcome?: string }>({});
  const decision = useDecision(id);
  const etat = useEtatDecision(anomaly.data);
  const ids = { removed: useId(), added: useId(), outcome: useId(), outcomeHelp: useId() };
  const { back, dialog } = useSortieSaisie(
    (addedCode !== undefined || outcome !== undefined || etat.changed) && !decision.result,
    anomalieHref(id),
  );

  if (decision.result) return <DecisionEnregistree result={decision.result} />;

  const header = <EnTete title="Remplacer un composant" onBack={back} />;
  const detail = anomaly.data;
  if (!detail || !me) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <Attente error={anomaly.error}>Chargement de l&apos;anomalie…</Attente>
        </main>
      </div>
    );
  }

  const { set } = detail;
  const allowed =
    set !== undefined && me.permissions.includes('inspection.record') && detail.status === 'open';
  if (!set || !allowed) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <TitreEquipement code={detail.equipment.code} modelName={detail.equipment.modelName} />
          <Arret title="Remplacement impossible">
            {!set
              ? `${detail.equipment.code} n'est pas un ensemble : il n'y a rien à remplacer.`
              : detail.status === 'open'
                ? 'Remplacer un composant demande une habilitation EPI valide.'
                : 'Cette anomalie est déjà décidée.'}
          </Arret>
        </main>
      </div>
    );
  }

  const removed =
    set.components.find((c) => c.code === removedCode) ??
    set.components.find((c) => c.inCause) ??
    set.components[0];
  const submit = () => {
    const next = {
      ...(addedCode ? {} : { added: 'Choisissez le nouveau composant.' }),
      ...(outcome ? {} : { outcome: `Choisissez ce que devient ${removed?.code ?? ''}.` }),
    };
    setErrors(next);
    if (!removed || !addedCode || !outcome || !etat.condition) return;
    void decision.submit({
      decision: 'replace_component',
      removedCode: removed.code,
      addedCode,
      removedOutcome: outcome,
      physicalCondition: etat.condition,
    });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={set.code} modelName={set.modelName} />
        <h3 id={ids.removed} className="surtitre capitales texte-doux sans-marge">
          Composant à remplacer
        </h3>
        <div className="liste-choix" role="radiogroup" aria-labelledby={ids.removed}>
          {set.components.map((c) => (
            <label key={c.code} className="ep-choix">
              <input
                type="radio"
                name="retire"
                checked={removed?.code === c.code}
                onChange={() => {
                  setRemovedCode(c.code);
                  setAddedCode(undefined);
                }}
              />
              <span className="ep-choix__textes">
                <span className="ep-ligne__code">{c.code}</span>
                <span className="corps-fort">{c.modelName}</span>
                {c.inCause && (
                  <span className="ep-choix__aide legende">En cause dans l&apos;anomalie</span>
                )}
              </span>
            </label>
          ))}
        </div>

        {removed && (
          <>
            <div className={`ep-champ${errors.added ? ' ep-champ--erreur' : ''}`}>
              <h3 id={ids.added} className="surtitre capitales texte-doux sans-marge">
                {`Nouveau composant · ${removed.typeName}`}
              </h3>
              {removed.candidates.length === 0 ? (
                <p className="corps sans-marge">
                  {`Aucun ${removed.typeName.toLowerCase()} libre et autorisé : créez-le d'abord dans l'inventaire.`}
                </p>
              ) : (
                <div className="liste-choix" role="radiogroup" aria-labelledby={ids.added}>
                  {removed.candidates.map((c) => (
                    <label key={c.code} className="ep-choix">
                      <input
                        type="radio"
                        name="nouveau"
                        checked={addedCode === c.code}
                        onChange={() => {
                          setAddedCode(c.code);
                          setErrors({ ...(errors.outcome ? { outcome: errors.outcome } : {}) });
                        }}
                      />
                      <span className="ep-choix__textes">
                        <span className="ep-ligne__code">{c.code}</span>
                        <span className="corps-fort">{c.modelName}</span>
                        <span className="ep-choix__aide legende">{c.siteName}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {errors.added && (
                <p className="ep-champ__aide legende sans-marge" role="alert">
                  {errors.added}
                </p>
              )}
            </div>

            <div className={`ep-champ${errors.outcome ? ' ep-champ--erreur' : ''}`}>
              <p id={ids.outcome} className="ep-champ__libelle legende sans-marge">
                {`Que devient ${removed.code} ?`}
              </p>
              <div
                className="ep-selecteur"
                role="group"
                aria-labelledby={ids.outcome}
                aria-describedby={ids.outcomeHelp}
              >
                {(
                  [
                    ['disposal', 'Rebuté'],
                    ['reassigned', 'Réaffecté'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={outcome === value}
                    onClick={() => {
                      setOutcome(value);
                      setErrors({ ...(errors.added ? { added: errors.added } : {}) });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p id={ids.outcomeHelp} className="ep-champ__aide legende sans-marge">
                {errors.outcome ??
                  (outcome === 'disposal'
                    ? 'Un administrateur devra valider le rebut.'
                    : outcome === 'reassigned'
                      ? `${removed.code} devient libre et reste ${SAFETY_STATUS_LABELS[removed.safetyStatus].toLowerCase()}.`
                      : 'Rebuté ou réaffecté, à choisir.')}
              </p>
            </div>
          </>
        )}
        <ChampEtatPhysique
          detail={detail}
          condition={etat.condition}
          onChange={etat.setCondition}
        />
        <p className="legende texte-doux sans-marge">
          {`Date limite de ${set.code} recalculée. ${set.code} attend ensuite un contrôle conforme.`}
        </p>
      </main>
      <footer className="ecran__pied">
        {decision.failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{decision.failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={decision.pending}
          onClick={submit}
        >
          Enregistrer le remplacement
        </button>
      </footer>
      {dialog}
    </div>
  );
}
