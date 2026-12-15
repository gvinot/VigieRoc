import type { AnomalyDetail } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { anomalyQuery, useMe } from '../api/queries';
import { Verdict } from '../fiche/Verdict';
import { EFFECTIVE_SAFETY_STATUS_LABELS } from '../labels';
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

/** Ce qui change d'un écran à motif à l'autre : maintenance (section 4) ou rebut (RM-06). */
interface MotifSpec {
  readonly decision: 'send_to_maintenance' | 'propose_disposal' | 'close_in_service';
  readonly title: string;
  readonly permission: 'inspection.record' | 'disposal.propose';
  readonly refusal: string;
  readonly label: string;
  readonly missing: string;
  readonly submitLabel: (detail: AnomalyDetail) => string;
  readonly danger: boolean;
  /** Au-dessus du motif : l'anomalie, ou le verdict de l'API. */
  readonly before: (detail: AnomalyDetail) => ReactNode;
  /** Sous le motif : ce qui se passe ensuite. */
  readonly next: (detail: AnomalyDetail) => string;
  /** Une suite sans objet selon l'état (`possibleDecisions` de l'API), ouverte par son adresse. */
  readonly withoutObject?: (detail: AnomalyDetail) => string;
}

function MotifScreen({ spec }: { spec: MotifSpec }) {
  const { id = '' } = useParams();
  const anomaly = useQuery(anomalyQuery(id));
  const me = useMe().data;
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const decision = useDecision(id);
  const etat = useEtatDecision(anomaly.data);
  const infoId = useId();
  const { back, dialog } = useSortieSaisie(
    (reason.trim() !== '' || etat.changed) && !decision.result,
    anomalieHref(id),
  );

  if (decision.result) return <DecisionEnregistree result={decision.result} />;

  const header = <EnTete title={spec.title} onBack={back} />;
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

  // L'API donne les suites possibles selon l'état ; l'écran ne fait que les lire.
  const possible = detail.possibleDecisions.includes(spec.decision);
  const allowed = me.permissions.includes(spec.permission) && detail.status === 'open' && possible;
  const submit = () => {
    const text = reason.trim();
    if (!text) {
      setError(spec.missing);
      return;
    }
    if (!etat.condition) return;
    void decision.submit({
      decision: spec.decision,
      reason: text,
      physicalCondition: etat.condition,
    });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={detail.equipment.code} modelName={detail.equipment.modelName} />
        {!allowed ? (
          <Arret title="Décision impossible">
            {detail.status !== 'open'
              ? 'Cette anomalie est déjà décidée.'
              : !possible
                ? (spec.withoutObject?.(detail) ?? spec.refusal)
                : spec.refusal}
          </Arret>
        ) : (
          <>
            {spec.before(detail)}
            <ChampEtatPhysique
              detail={detail}
              condition={etat.condition}
              onChange={etat.setCondition}
            />
            <ChampMotif
              label={spec.label}
              value={reason}
              onChange={(v) => {
                setReason(v);
                setError(undefined);
              }}
              error={error}
            />
            <div className="ep-message ep-message--neutre" aria-labelledby={infoId}>
              <p id={infoId} className="ep-message__titre corps-fort sans-marge">
                <Info className="ep-icone" />
                Ce qui se passe ensuite
              </p>
              <p className="corps sans-marge">{spec.next(detail)}</p>
            </div>
          </>
        )}
      </main>
      {allowed && (
        <footer className="ecran__pied">
          {decision.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{decision.failure}</p>
            </div>
          )}
          <button
            type="button"
            className={`ep-bouton ep-bouton--pleine ${spec.danger ? 'ep-bouton--danger corps-fort' : 'ep-bouton--principal bouton'}`}
            disabled={decision.pending}
            onClick={submit}
          >
            {spec.submitLabel(detail)}
          </button>
        </footer>
      )}
      {dialog}
    </div>
  );
}

/**
 * OPS-09 · Envoyer en maintenance (P8, section 4 : « Disponible → En maintenance »). Le statut de
 * sécurité ne change pas ; un composant part avec son ensemble (RM-29, [HYPOTHÈSE H46]).
 */
const MAINTENANCE: MotifSpec = {
  decision: 'send_to_maintenance',
  title: 'Envoyer en maintenance',
  permission: 'inspection.record',
  refusal: 'Envoyer en maintenance demande une habilitation EPI valide.',
  label: "Motif de l'envoi (obligatoire)",
  missing: "Saisissez le motif de l'envoi en maintenance.",
  submitLabel: (d) => `Envoyer ${d.target.code} en maintenance`,
  danger: false,
  before: (d) => <CarteAnomalie detail={d} />,
  next: (d) =>
    d.target.code === d.equipment.code
      ? `${d.target.code} n'est plus prêtable jusqu'à son retour de maintenance. Son statut ne change pas : ${EFFECTIVE_SAFETY_STATUS_LABELS[d.equipment.safetyStatus.status].toLowerCase()}.`
      : `${d.equipment.code} est un composant de ${d.target.code} : l'ensemble part avec ses composants et n'est plus prêtable jusqu'à son retour.`,
};

/**
 * OPS-09 · Proposer le rebut (P8, RM-06), d'après la maquette AnomalieRebut : le verdict de l'API,
 * le motif obligatoire, puis ce qui se passe ensuite. Le rebut attend un administrateur.
 */
const REBUT: MotifSpec = {
  decision: 'propose_disposal',
  title: 'Proposer le rebut',
  permission: 'disposal.propose',
  refusal: 'Votre profil ne permet pas de proposer un rebut.',
  label: 'Motif du rebut (obligatoire)',
  missing: 'Saisissez le motif du rebut.',
  submitLabel: (d) => `Proposer le rebut de ${d.equipment.code}`,
  danger: true,
  before: (d) => (
    <Verdict
      equipment={d.equipment}
      afterScan={false}
      historyHref={`/equipement/${d.equipment.code}/historique`}
    />
  ),
  // [HYPOTHÈSE H47] Un composant rattaché se rebute en le remplaçant.
  withoutObject: (d) =>
    `${d.equipment.code} est un composant de ${d.equipment.parent?.code ?? d.target.code} : remplacez-le, en le rebutant.`,
  // RM-14 : la fiche reste consultable au moins 3 ans après le rebut.
  next: (d) =>
    `Le rebut devient effectif quand un administrateur le valide. Jusque-là, ${d.equipment.code} reste ${EFFECTIVE_SAFETY_STATUS_LABELS[d.equipment.safetyStatus.status].toLowerCase()}. Sa fiche reste consultable au moins 3 ans après le rebut.`,
};

/**
 * [PROPOSITION du 15/12] Q80 · Clore, reste en service : pour une anomalie qui n'immobilise pas
 * (une anomalie mineure, Q39). La personne habilitée EPI confirme l'état physique et donne le
 * motif ; rien n'est levé (RM-04), le statut ne change pas. L'API refuse pour un équipement
 * immobilisé, qui revient en service par RM-05.
 */
const CLOTURE: MotifSpec = {
  decision: 'close_in_service',
  title: 'Clore, reste en service',
  permission: 'inspection.record',
  refusal: 'Clore une anomalie demande une habilitation EPI valide.',
  label: 'Motif de la clôture (obligatoire)',
  missing: 'Saisissez le motif de la clôture.',
  submitLabel: () => 'Clore l’anomalie',
  danger: false,
  before: (d) => <CarteAnomalie detail={d} />,
  next: (d) =>
    `L'anomalie est close, et le journal de ${d.equipment.code} note qui l'a close et pourquoi. Son statut ne change pas : ${EFFECTIVE_SAFETY_STATUS_LABELS[d.equipment.safetyStatus.status].toLowerCase()}.`,
  withoutObject: (d) =>
    `${d.equipment.code} est immobilisé : il ne revient en service qu'après un contrôle conforme, par « Remettre en service ».`,
};

export const MaintenanceScreen = () => <MotifScreen spec={MAINTENANCE} />;
export const ClotureScreen = () => <MotifScreen spec={CLOTURE} />;
export const RebutScreen = () => <MotifScreen spec={REBUT} />;
