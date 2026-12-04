import type { DisposalApproval, DisposalDecided } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { ArchiveX, CircleCheckBig } from 'lucide-react';
import { useId, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { approveDisposal, cancelDisposal, disposalQuery, useMe } from '../api/queries';
import { Verdict } from '../fiche/Verdict';
import { formatDate } from '../format';
import { EnTete } from '../ui/EnTete';
import { Feuille } from '../ui/Feuille';
import { Arret, Attente, ChampMotif, TitreEquipement, useEnvoi } from './commun';
import { FILE_REBUTS_HREF, disposalAnomalyLine } from './texte';

type Motif = 'refuse' | 'cancel';

const DONE_TITLES: Readonly<Record<DisposalDecided['disposal']['status'], string>> = {
  proposed: 'Rebut proposé',
  approved: 'Rebut validé',
  refused: "Rebut refusé, l'anomalie est rouverte",
  cancelled: 'Rebut annulé',
};

/**
 * OPS-11 · Valider un rebut (administrateur, RM-06), d'après la maquette RebutValidation : la
 * proposition, son motif et son anomalie, puis « Valider » ou « Refuser et rouvrir l'anomalie »,
 * avec un motif ([HYPOTHÈSE H47]). Un rebut validé est définitif ; seul un administrateur l'annule,
 * avec un motif. Le verdict affiché est celui que renvoie l'API.
 */
export function RebutValidation() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const disposal = useQuery(disposalQuery(id));
  const me = useMe().data;
  const [motif, setMotif] = useState<Motif>();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const finalId = useId();
  const fallback = "L'opération n'a pas pu être envoyée. Vérifiez la connexion, puis recommencez.";
  const approval = useEnvoi(
    (body: DisposalApproval, key: string) => approveDisposal(id, body, key),
    fallback,
  );
  const cancellation = useEnvoi(
    (body: { reason: string }, key: string) => cancelDisposal(id, body, key),
    fallback,
  );
  const result = approval.result ?? cancellation.result;
  const pending = approval.pending || cancellation.pending;
  const failure = approval.failure ?? cancellation.failure;

  const toQueue = () => void navigate(FILE_REBUTS_HREF, { replace: true });
  const back = () => {
    if (location.key === 'default') toQueue();
    else void navigate(-1);
  };

  if (result) {
    return (
      <div className="ecran">
        <EnTete title="Rebut" />
        <main className="ecran__contenu">
          <div className="pret-fait">
            <CircleCheckBig className="ep-icone pret-fait__icone" />
            <h2 className="titre-ecran sans-marge">{DONE_TITLES[result.disposal.status]}</h2>
            <p className="corps texte-doux sans-marge">{result.equipment.code}</p>
          </div>
          <Verdict
            equipment={result.equipment}
            afterScan={false}
            historyHref={`/equipement/${result.equipment.code}/historique`}
          />
        </main>
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={toQueue}
          >
            Retour à la file
          </button>
        </footer>
      </div>
    );
  }

  const header = (
    <EnTete
      title={disposal.data?.status === 'approved' ? 'Rebut validé' : 'Rebut à valider'}
      onBack={back}
    />
  );
  const d = disposal.data;
  if (!d || !me) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <Attente error={disposal.error}>Chargement du rebut…</Attente>
        </main>
      </div>
    );
  }

  const canApprove = me.permissions.includes('disposal.approve');
  const anomaly = disposalAnomalyLine(d);
  const send = () => {
    const text = reason.trim();
    if (!text) {
      setError('Saisissez le motif.');
      return;
    }
    if (motif === 'refuse') void approval.submit({ decision: 'refuse', reason: text });
    else void cancellation.submit({ reason: text });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={d.code} modelName={d.modelName} />
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Proposé par</dt>
            <dd className="ep-liste__valeur etiquette">
              {`${d.proposedBy.displayName}, le ${formatDate(d.proposedOn)}`}
            </dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Motif</dt>
            <dd className="ep-liste__valeur etiquette">{d.reason}</dd>
          </div>
          {anomaly && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Anomalie</dt>
              <dd className="ep-liste__valeur etiquette">{anomaly}</dd>
            </div>
          )}
          {d.approvedBy && d.approvedOn ? (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Validé par</dt>
              <dd className="ep-liste__valeur etiquette">
                {`${d.approvedBy.displayName}, le ${formatDate(d.approvedOn)}`}
              </dd>
            </div>
          ) : (
            canApprove && (
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Administrateur</dt>
                <dd className="ep-liste__valeur etiquette">{`${me.displayName}, vous`}</dd>
              </div>
            )
          )}
        </dl>
        {!canApprove ? (
          <Arret title="Validation impossible">Seul un administrateur valide un rebut.</Arret>
        ) : d.status === 'proposed' ? (
          <div className="ep-message ep-message--stop" aria-labelledby={finalId}>
            <p id={finalId} className="ep-message__titre corps-fort sans-marge">
              <ArchiveX className="ep-icone" />
              Le rebut est définitif
            </p>
            <p className="corps sans-marge">
              {`${d.code} sera retiré du service. Seul un administrateur pourra annuler ce rebut, avec un motif.`}
            </p>
          </div>
        ) : d.status === 'approved' ? (
          <Verdict
            equipment={d.equipment}
            afterScan={false}
            historyHref={`/equipement/${d.code}/historique`}
          />
        ) : (
          <p className="corps sans-marge" role="status">
            {d.status === 'refused' ? 'Ce rebut a été refusé.' : 'Ce rebut a été annulé.'}
          </p>
        )}
      </main>
      {canApprove && (d.status === 'proposed' || d.status === 'approved') && (
        <footer className="ecran__pied">
          {failure && !motif && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{failure}</p>
            </div>
          )}
          {d.status === 'proposed' ? (
            <>
              <button
                type="button"
                className="ep-bouton ep-bouton--danger ep-bouton--pleine corps-fort"
                disabled={pending}
                onClick={() => void approval.submit({ decision: 'approve' })}
              >
                {`Valider le rebut de ${d.code}`}
              </button>
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                disabled={pending}
                onClick={() => {
                  setMotif('refuse');
                }}
              >
                Refuser et rouvrir l&apos;anomalie
              </button>
            </>
          ) : (
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              disabled={pending}
              onClick={() => {
                setMotif('cancel');
              }}
            >
              Annuler le rebut
            </button>
          )}
        </footer>
      )}
      {motif && (
        <Feuille
          label={motif === 'refuse' ? 'Refuser le rebut' : 'Annuler le rebut'}
          onClose={() => {
            setMotif(undefined);
          }}
        >
          <h2 className="titre-section sans-marge">
            {motif === 'refuse' ? 'Refuser le rebut' : 'Annuler le rebut'}
          </h2>
          <div className="feuille__section">
            <p className="corps sans-marge">
              {motif === 'refuse'
                ? `L'anomalie de ${d.code} sera rouverte : une personne habilitée décidera de nouveau.`
                : `${d.code} reprend son statut d'avant le rebut.`}
            </p>
            <ChampMotif
              label={
                motif === 'refuse'
                  ? 'Motif du refus (obligatoire)'
                  : "Motif de l'annulation (obligatoire)"
              }
              value={reason}
              onChange={(v) => {
                setReason(v);
                setError(undefined);
              }}
              error={error}
            />
            {failure && (
              <div className="ep-message ep-message--stop" role="alert">
                <p className="corps sans-marge">{failure}</p>
              </div>
            )}
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              disabled={pending}
              onClick={send}
            >
              {motif === 'refuse' ? 'Refuser le rebut' : 'Annuler le rebut'}
            </button>
          </div>
        </Feuille>
      )}
    </div>
  );
}
