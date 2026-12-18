/**
 * Ce que partagent les écrans de P8 : l'en-tête de l'équipement, la carte de l'anomalie, le motif
 * obligatoire, l'envoi d'une décision avec sa clé d'idempotence et la confirmation.
 */
import type { AnomalyDecided, AnomalyDecisionRequest, AnomalyDetail } from '@app/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { PHYSICAL_CONDITIONS, type PhysicalCondition } from '@app/domain';
import { CircleCheckBig, OctagonX } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { decideAnomaly } from '../api/queries';
import { PHYSICAL_CONDITION_CHOICES } from '../controle/texte';
import { Verdict } from '../fiche/Verdict';
import { SEVERITY_LABELS } from '../labels';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { VignettesPhotos } from '../ui/Photos';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie } from '../ui/useGardeSaisie';
import {
  FILE_ANOMALIES_HREF,
  SEVERITY_CLASSES,
  decidedTitle,
  decisionConditionHelp,
  natureLine,
  reportedLine,
} from './texte';
import { NomInterne } from '../ui/NomInterne';

/** La raison d'un échec de l'API, terminée par un point. */
export const failureText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? `${error.message}.` : fallback;

/** Le code en style code, puis le nom du modèle (maquettes de P8). */
export function TitreEquipement({
  code,
  modelName,
  internalName,
}: {
  code: string;
  modelName: string;
  /** Réponse du club du 18/12 (suite de Q104) : le nom interne sous le modèle, quand il existe. */
  internalName?: string | undefined;
}) {
  return (
    <div>
      <p className="code texte-doux sans-marge">{code}</p>
      <h2 className="titre-ecran sans-marge">{modelName}</h2>
      <NomInterne name={internalName} bloc />
    </div>
  );
}

/**
 * Ce qui a été vu, sa gravité en toutes lettres (design system, Gravite), sa nature et l'état
 * déclaré (proposition du 07/12), par qui, quand, et les photos prises au signalement.
 */
export function CarteAnomalie({ detail }: { detail: AnomalyDetail }) {
  const nature = natureLine(detail);
  return (
    <div className="ep-ligne">
      <span className="ep-ligne__textes">
        <span className="ep-ligne__tete">
          <span className="corps-fort">{detail.description}</span>
          {detail.severity && (
            <span className={`ep-gravite ${SEVERITY_CLASSES[detail.severity]}`}>
              {SEVERITY_LABELS[detail.severity]}
            </span>
          )}
        </span>
        {nature && <span className="legende">{nature}</span>}
        <span className="legende texte-doux">{reportedLine(detail)}</span>
        <VignettesPhotos photos={detail.photos} label="Photos du signalement" />
      </span>
    </div>
  );
}

/** Chargement, ou la raison d'un échec, à la place du contenu. */
export function Attente({ error, children }: { error: unknown; children: string }) {
  return error ? (
    <div className="ep-message ep-message--stop" role="alert">
      <p className="corps sans-marge">
        {failureText(error, "L'anomalie n'a pas pu être chargée. Réessayez dans un instant.")}
      </p>
    </div>
  ) : (
    <p className="corps texte-doux sans-marge" role="status">
      {children}
    </p>
  );
}

/** Un message d'arrêt, par exemple une permission qui manque, et ce qu'on peut faire. */
export function Arret({
  title,
  children,
  action,
}: {
  title: string;
  children: string;
  action?: ReactNode;
}) {
  return (
    <div className="ep-message ep-message--stop" role="alert">
      <p className="ep-message__titre corps-fort sans-marge">
        <OctagonX className="ep-icone" />
        {title}
      </p>
      <p className="corps sans-marge">{children}</p>
      {action}
    </div>
  );
}

/**
 * P8 ([VALIDÉ le 07/12]) : l'état physique, champ obligatoire de la
 * décision, prérempli avec l'état que l'API propose (l'état déclaré au signalement, sinon l'état
 * actuel) ; la personne habilitée le confirme ou le corrige. Les cinq états sont proposés
 * ([HYPOTHÈSE H148]).
 */
export function useEtatDecision(detail: AnomalyDetail | undefined) {
  const [chosen, setChosen] = useState<PhysicalCondition>();
  const condition = chosen ?? detail?.decisionCondition;
  return { condition, changed: chosen !== undefined, setCondition: setChosen };
}

export function ChampEtatPhysique({
  detail,
  condition,
  onChange,
}: {
  detail: AnomalyDetail;
  condition: PhysicalCondition | undefined;
  onChange: (condition: PhysicalCondition) => void;
}) {
  const labelId = useId();
  const helpId = useId();
  return (
    <div className="ep-champ">
      <p id={labelId} className="ep-champ__libelle legende sans-marge">
        État physique (obligatoire)
      </p>
      <div className="ep-puces" role="group" aria-labelledby={labelId} aria-describedby={helpId}>
        {PHYSICAL_CONDITIONS.map((c) => (
          <button
            key={c}
            type="button"
            className="ep-puce corps-fort"
            aria-pressed={condition === c}
            onClick={() => {
              onChange(c);
            }}
          >
            {PHYSICAL_CONDITION_CHOICES[c]}
          </button>
        ))}
      </div>
      <p id={helpId} className="ep-champ__aide legende sans-marge">
        {decisionConditionHelp(detail)}
      </p>
    </div>
  );
}

/** Le motif obligatoire (RM-04, RM-06), en zone de texte. */
export function ChampMotif({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
}) {
  const id = useId();
  const helpId = useId();
  return (
    <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
      <label className="ep-champ__libelle legende" htmlFor={id}>
        {label}
      </label>
      <div className="ep-champ__boite ep-champ__boite--zone">
        <textarea
          id={id}
          rows={3}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? helpId : undefined}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        />
      </div>
      {error && (
        <p id={helpId} className="ep-champ__aide legende sans-marge">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Envoie une opération avec sa clé d'idempotence : la même opération renvoyée après un échec garde
 * sa clé, et l'API ne l'enregistre qu'une fois ; une autre en tire une nouvelle (phase D). Puis
 * relit ce que l'opération a changé : files, fiches, tableau de bord.
 */
export function useEnvoi<B, R>(send: (body: B, key: string) => Promise<R>, fallback: string) {
  const queryClient = useQueryClient();
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<R>();

  const submit = async (body: B) => {
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      setResult(await send(body, attempt.current.key));
      for (const key of [
        'anomalies',
        'disposals',
        'inspections',
        'scan',
        'equipment',
        'dashboard',
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    } catch (error) {
      setFailure(failureText(error, fallback));
    } finally {
      setPending(false);
    }
  };
  return { submit, pending, failure, result };
}

/** Une décision sur l'anomalie (POST /anomalies/{id}/decision). */
export const useDecision = (anomalyId: string) =>
  useEnvoi(
    (body: AnomalyDecisionRequest, key: string) => decideAnomaly(anomalyId, body, key),
    "La décision n'a pas pu être envoyée. Vérifiez la connexion, puis enregistrez de nouveau.",
  );

/**
 * Quitter une saisie (validé le 02/12) : un motif ou un choix serait perdu. La barre du bas est
 * masquée pendant la saisie ; Retour, le geste retour du téléphone ou un lien demandent
 * confirmation.
 */
export function useSortieSaisie(dirty: boolean, fallbackHref: string) {
  const [quitOpen, setQuitOpen] = useState(false);
  const leave = useRetour(fallbackHref);
  const garde = useGardeSaisie(dirty, () => {
    setQuitOpen(true);
  });
  const back = () => {
    if (dirty) setQuitOpen(true);
    else garde.leave(leave);
  };
  const dialog = quitOpen && (
    <QuitterSaisie
      title="Quitter la saisie ?"
      stayLabel="Continuer la saisie"
      leaveLabel="Quitter sans enregistrer"
      onStay={() => {
        setQuitOpen(false);
        garde.stay();
      }}
      onLeave={() => {
        setQuitOpen(false);
        garde.leave(leave);
      }}
    >
      Ce que vous avez saisi sera perdu.
    </QuitterSaisie>
  );
  return { back, dialog };
}

/**
 * La décision enregistrée : le titre, puis le verdict de la fiche tel que l'API le renvoie
 * (evaluateVerdict), avec sa trace. Puis la file des anomalies, ou la fiche.
 */
export function DecisionEnregistree({ result }: { result: AnomalyDecided }) {
  const navigate = useNavigate();
  const back = useRetour();
  const { equipment } = result;
  return (
    <div className="ecran">
      <EnTete title="Décision enregistrée" onBack={back} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{decidedTitle(result)}</h2>
          <p className="corps texte-doux sans-marge">{equipment.modelName}</p>
        </div>
        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() => void navigate(FILE_ANOMALIES_HREF, { replace: true })}
        >
          Retour à la file
        </button>
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={() => void navigate(`/fiche/${equipment.code}`, { replace: true })}
        >
          Voir la fiche
        </button>
      </footer>
    </div>
  );
}
