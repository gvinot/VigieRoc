import type { AnomalyReport, AnomalyReported } from '@app/contracts';
import { reportPermissions } from '@app/domain';
import { CircleCheckBig } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { reportAnomaly, useMe, useScan } from '../api/queries';
import { readAccess } from '../controle/ControleScreen';
import { Verdict } from '../fiche/Verdict';
import { SEVERITY_LABELS } from '../labels';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { FormulaireProbleme } from '../ui/FormulaireProbleme';
import { VignettesPhotos } from '../ui/Photos';
import { Arret, Attente, TitreEquipement, useEnvoi, useSortieSaisie } from './commun';

/**
 * OPS-08 · Signaler une anomalie depuis la fiche, sur téléphone : le formulaire du problème signalé
 * au retour (maquette RetourProbleme), avec `anomaly.report`, lecteur compris (section 7) ; sans
 * `safety.restrict`, immobiliser une anomalie mineure n'est pas proposé (H56). L'API
 * applique Q39 et la section 4, refuse selon [HYPOTHÈSE H55] et renvoie le nouveau verdict, que
 * l'écran affiche sans le calculer.
 */
export function SignalementScreen() {
  const { code = '' } = useParams();
  const location = useLocation();
  const access = readAccess(location.state);
  const scan = useScan(code);
  const permissions = useMe().data?.permissions ?? [];
  // [VALIDÉ H56, 04/12] Immobiliser une anomalie mineure est l'action « Immobiliser ».
  const canRestrict = reportPermissions('minor', true).every((p) => permissions.includes(p));
  const [dirty, setDirty] = useState(false);
  const envoi = useEnvoi(
    (body: AnomalyReport, key: string) => reportAnomaly(body, key),
    "Le signalement n'a pas pu être envoyé. Vérifiez la connexion, puis enregistrez de nouveau.",
  );
  const { back, dialog } = useSortieSaisie(dirty && !envoi.result, `/fiche/${code}`);

  if (envoi.result) return <SignalementEnregistre result={envoi.result} />;

  const header = <EnTete title="Signaler une anomalie" onBack={back} />;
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
  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        {data.actions.includes('report_anomaly') ? (
          <>
            <Verdict
              equipment={equipment}
              afterScan={false}
              historyHref={`/equipement/${equipment.code}/historique`}
            />
            <FormulaireProbleme
              className="signalement"
              pending={envoi.pending}
              canRestrict={canRestrict}
              failure={envoi.failure}
              onDirty={setDirty}
              onSave={(problem) => {
                void envoi.submit({ equipmentId: equipment.id, accessMode: access, problem });
              }}
            />
          </>
        ) : (
          <Arret title="Signalement impossible">
            {`Votre profil ou l'état de ${equipment.code} ne permet pas de signaler une anomalie.`}
          </Arret>
        )}
      </main>
      {dialog}
    </div>
  );
}

/** La confirmation : l'anomalie ouverte et le verdict que l'API renvoie. */
function SignalementEnregistre({ result }: { result: AnomalyReported }) {
  const navigate = useNavigate();
  const back = useRetour();
  const { anomaly, equipment } = result;
  return (
    <div className="ecran">
      <EnTete title="Anomalie signalée" onBack={back} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">Anomalie signalée sur {anomaly.code}</h2>
          <p className="corps texte-doux sans-marge">
            {`${anomaly.description} · ${SEVERITY_LABELS[anomaly.severity]}`}
          </p>
        </div>
        <VignettesPhotos photos={anomaly.photos} label="Photos du signalement" />
        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
        <p className="corps sans-marge">
          Une personne habilitée décidera de la suite, depuis la file des anomalies.
        </p>
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() => void navigate(`/fiche/${equipment.code}`, { replace: true })}
        >
          Voir la fiche
        </button>
      </footer>
    </div>
  );
}
