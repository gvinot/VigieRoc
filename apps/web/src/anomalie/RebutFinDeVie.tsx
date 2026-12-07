import type { DisposalDecided, DisposalProposal } from '@app/contracts';
import { CircleCheckBig, Info } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { proposeDisposal, useScan } from '../api/queries';
import { Verdict } from '../fiche/Verdict';
import { EnTete } from '../ui/EnTete';
import { Arret, Attente, ChampMotif, TitreEquipement, useEnvoi, useSortieSaisie } from './commun';

/**
 * Proposer le rebut d'un équipement en Fin de vie ([PROPOSITION du 07/12], [HYPOTHÈSE H126]),
 * depuis sa fiche, avec `disposal.propose` (P8) : sans anomalie, la date limite suffit. Comme
 * depuis une anomalie (maquette AnomalieRebut) : le verdict de l'API, le motif obligatoire, ce qui
 * se passe ensuite ; le rebut attend un administrateur (RM-06). C'est l'API qui propose l'action.
 */
export function RebutFinDeVie() {
  const { code = '' } = useParams();
  const scan = useScan(code);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const infoId = useId();
  const envoi = useEnvoi(
    proposeDisposal,
    "Le rebut n'a pas pu être proposé. Vérifiez la connexion, puis enregistrez de nouveau.",
  );
  const { back, dialog } = useSortieSaisie(reason.trim() !== '' && !envoi.result, `/fiche/${code}`);

  if (envoi.result) return <RebutPropose result={envoi.result} />;

  const header = <EnTete title="Proposer le rebut" onBack={back} />;
  const data = scan.data;
  if (!data) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <Attente error={scan.error}>Chargement de l&apos;équipement…</Attente>
        </main>
      </div>
    );
  }
  const { equipment } = data;
  const allowed = data.actions.includes('propose_disposal');
  const submit = () => {
    const text = reason.trim();
    if (!text) {
      setError('Saisissez le motif du rebut.');
      return;
    }
    const body: DisposalProposal = { equipmentId: equipment.id, reason: text };
    void envoi.submit(body);
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        {!allowed ? (
          <Arret title="Rebut impossible">
            {`${equipment.code} n'est pas en fin de vie, a déjà un rebut en attente, ou votre profil ne permet pas de proposer un rebut.`}
          </Arret>
        ) : (
          <>
            <Verdict
              equipment={equipment}
              afterScan={false}
              historyHref={`/equipement/${equipment.code}/historique`}
            />
            <ChampMotif
              label="Motif du rebut (obligatoire)"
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
              <p className="corps sans-marge">
                {`Le rebut devient effectif quand un administrateur le valide. Sa fiche reste consultable au moins 3 ans après le rebut.`}
              </p>
            </div>
          </>
        )}
      </main>
      {allowed && (
        <footer className="ecran__pied">
          {envoi.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{envoi.failure}</p>
            </div>
          )}
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine ep-bouton--danger corps-fort"
            disabled={envoi.pending}
            onClick={submit}
          >
            {`Proposer le rebut de ${equipment.code}`}
          </button>
        </footer>
      )}
      {dialog}
    </div>
  );
}

/** La proposition enregistrée : le verdict que l'API renvoie, puis la fiche. */
function RebutPropose({ result }: { result: DisposalDecided }) {
  const navigate = useNavigate();
  const { equipment } = result;
  const fiche = () => void navigate(`/fiche/${equipment.code}`, { replace: true });
  return (
    <div className="ecran">
      <EnTete title="Rebut proposé" onBack={fiche} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`Rebut de ${equipment.code} proposé`}</h2>
          <p className="corps texte-doux sans-marge">Un administrateur devra valider le rebut.</p>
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
          onClick={fiche}
        >
          Voir la fiche
        </button>
      </footer>
    </div>
  );
}
