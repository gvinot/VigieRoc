import { useQuery } from '@tanstack/react-query';
import { Check, ClipboardCheck, OctagonX } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { anomalyQuery, useMe } from '../api/queries';
import type { ControleAnomalie } from '../controle/ControleScreen';
import { controleHref } from '../controle/FileControles';
import { formatDate, formatTime } from '../format';
import { EnTete } from '../ui/EnTete';
import {
  Arret,
  Attente,
  CarteAnomalie,
  ChampEtatPhysique,
  ChampMotif,
  DecisionEnregistree,
  TitreEquipement,
  useDecision,
  useEtatDecision,
  useSortieSaisie,
} from './commun';
import { anomalieHref } from './texte';

/**
 * OPS-09 · Remettre en service (P8, RM-05), d'après la maquette AnomalieRemise. La remise exige un
 * contrôle conforme enregistré par une personne habilitée : l'écran ouvre la grille de P7, liée à
 * l'anomalie ([HYPOTHÈSE H43]), puis montre le dernier contrôle que l'API a enregistré. Le motif
 * est obligatoire (RM-04). Rien d'automatique ne remet l'équipement « Autorisé ».
 */
export function RemiseScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const anomaly = useQuery(anomalyQuery(id));
  const me = useMe().data;
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const decision = useDecision(id);
  const etat = useEtatDecision(anomaly.data);
  const requiredId = useId();
  const { back, dialog } = useSortieSaisie(
    (reason.trim() !== '' || etat.changed) && !decision.result,
    anomalieHref(id),
  );

  if (decision.result) return <DecisionEnregistree result={decision.result} />;

  const header = <EnTete title="Remettre en service" onBack={back} />;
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

  const { equipment, target } = detail;
  // Audit du club du 12/12 : l'API dit si la remise en service est possible (RM-05).
  const possible = detail.possibleDecisions.includes('return_to_service');
  const allowed =
    me.permissions.includes('inspection.record') && detail.status === 'open' && possible;
  const latest = detail.inspections[0];
  const compliant = latest?.result === 'compliant';
  const inspect = () => {
    const state: { access: 'search'; anomaly: ControleAnomalie } = {
      access: 'search',
      anomaly: { id: detail.id, returnTo: `${anomalieHref(detail.id)}/remise` },
    };
    void navigate(controleHref(target.code), { state });
  };
  const submit = () => {
    const text = reason.trim();
    if (!latest || !text) {
      setError('Saisissez le motif de la remise en service.');
      return;
    }
    if (!etat.condition) return;
    void decision.submit({
      decision: 'return_to_service',
      inspectionId: latest.id,
      reason: text,
      physicalCondition: etat.condition,
    });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        <CarteAnomalie detail={detail} />
        {!allowed ? (
          <Arret title="Remise en service impossible">
            {detail.status !== 'open'
              ? 'Cette anomalie est déjà décidée.'
              : !possible
                ? `${equipment.code} n'est pas immobilisé : il n'y a rien à remettre en service.`
                : 'La remise en service demande une habilitation EPI valide.'}
          </Arret>
        ) : (
          <>
            <div className="ep-message ep-message--neutre" aria-labelledby={requiredId}>
              <p id={requiredId} className="ep-message__titre corps-fort sans-marge">
                <ClipboardCheck className="ep-icone" />
                Contrôle conforme requis
              </p>
              <p className="corps sans-marge">
                La remise en service exige un contrôle conforme enregistré par une personne
                habilitée.
              </p>
            </div>
            {latest && (
              <div className="ep-ligne" role="status">
                {compliant ? (
                  <Check className="ep-icone controle-conforme" />
                ) : (
                  <OctagonX className="ep-icone" />
                )}
                <span className="ep-ligne__textes">
                  <span className="corps-fort">
                    {compliant ? 'Contrôle conforme' : 'Contrôle non conforme'}
                  </span>
                  <span className="legende texte-doux">
                    {`${latest.inspector.displayName} · ${formatDate(latest.inspectedOn)} à ${formatTime(latest.recordedAt)}`}
                  </span>
                </span>
              </div>
            )}
            {latest && !compliant && (
              <p className="corps sans-marge">
                L&apos;anomalie reste ouverte. Un nouveau contrôle conforme est nécessaire.
              </p>
            )}
            {!compliant && (
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                onClick={inspect}
              >
                {`${latest ? 'Refaire' : 'Faire'} le contrôle de ${target.code}`}
              </button>
            )}
            {compliant && (
              <ChampEtatPhysique
                detail={detail}
                condition={etat.condition}
                onChange={etat.setCondition}
              />
            )}
            {compliant && (
              <ChampMotif
                label="Motif de la remise en service (obligatoire)"
                value={reason}
                onChange={(v) => {
                  setReason(v);
                  setError(undefined);
                }}
                error={error}
              />
            )}
          </>
        )}
      </main>
      {allowed && compliant && (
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
            Remettre en service
          </button>
        </footer>
      )}
      {dialog}
    </div>
  );
}
