import type { InspectionRecorded } from '@app/contracts';
import {
  CircleCheck,
  CircleCheckBig,
  OctagonX,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { Verdict } from '../fiche/Verdict';
import { VERDICT_FAMILIES, type VerdictFamily } from '../fiche/verdictText';
import { SEVERITY_LABELS, VERDICT_LABELS } from '../labels';
import { COLON } from './texte';

const FAMILY_ICON: Readonly<Record<VerdictFamily, LucideIcon>> = {
  ok: CircleCheckBig,
  proche: CircleCheckBig,
  neutre: CircleCheck,
  attente: TriangleAlert,
  stop: OctagonX,
  rebute: OctagonX,
};

/**
 * Le titre, d'après le verdict renvoyé par l'API : « BAU-00118 est de nouveau prêtable » (maquette
 * ControleEnregistre). Après un contrôle de mise en service, il n'était pas prêtable avant.
 */
function savedTitle(result: InspectionRecorded): string {
  const { code, verdict } = result.equipment;
  const again = result.kind === 'commissioning' ? '' : 'de nouveau ';
  switch (verdict.title) {
    case 'loanable':
    case 'end_of_life_near':
      return `${code} est ${again}prêtable`;
    case 'usable':
      return `${code} est ${again}utilisable`;
    case 'immobilized':
      return `${code} est immobilisé`;
    default:
      return `${code}${COLON} ${VERDICT_LABELS[verdict.title]}`;
  }
}

/**
 * OPS-07 · Contrôle enregistré, verdict à jour (P7, étape 4), d'après la maquette : le verdict de
 * la fiche après le contrôle, tel que l'API le renvoie (evaluateVerdict), avec sa trace ; pour un
 * contrôle non conforme, l'anomalie ouverte. Puis le contrôle suivant de la file, ou la file.
 */
export function ControleEnregistre({
  result,
  remaining,
  onNext,
  queueLabel,
  onQueue,
}: {
  result: InspectionRecorded;
  /** Les contrôles qui restent dans la file ; inconnu tant qu'elle n'est pas relue. */
  remaining: number | undefined;
  onNext: (() => void) | undefined;
  /** « Retour à la file », ou à l'inventaire pour une série lancée depuis sa sélection. */
  queueLabel: string;
  onQueue: () => void;
}) {
  const anomalyId = useId();
  const { equipment, anomaly } = result;
  const family = VERDICT_FAMILIES[equipment.verdict.title];
  const Icon = FAMILY_ICON[family];

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <Icon className={`ep-icone pret-fait__icone pret-fait__icone--${family}`} />
          <h2 className="titre-ecran sans-marge">{savedTitle(result)}</h2>
          <p className="corps texte-doux sans-marge">{equipment.modelName}</p>
        </div>

        {anomaly && (
          <div className="ep-message ep-message--stop" role="status" aria-labelledby={anomalyId}>
            <p id={anomalyId} className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              {`Anomalie ouverte · ${SEVERITY_LABELS[anomaly.severity]}`}
            </p>
            <p className="corps sans-marge">{anomaly.description}</p>
            <p className="corps sans-marge">Une personne habilitée décidera de la suite.</p>
          </div>
        )}

        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
      </main>
      <footer className="ecran__pied">
        {onNext && remaining !== undefined && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={onNext}
          >
            {`Contrôle suivant · ${String(remaining)} restant${remaining > 1 ? 's' : ''}`}
          </button>
        )}
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onQueue}>
          {queueLabel}
        </button>
      </footer>
    </>
  );
}
