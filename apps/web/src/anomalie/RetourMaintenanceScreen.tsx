import type { MaintenanceReturned } from '@app/contracts';
import { CircleCheckBig, Info } from 'lucide-react';
import { useId } from 'react';
import { useNavigate, useParams } from 'react-router';
import { returnFromMaintenance, useScan } from '../api/queries';
import { COLON } from '../controle/texte';
import { Verdict } from '../fiche/Verdict';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { Arret, Attente, TitreEquipement, useEnvoi } from './commun';
import { anomalieHref } from './texte';

/**
 * Retour de maintenance (phase B, section 4 : « En maintenance → Disponible ; contrôle requis si
 * EPI », Éditeur). L'écran montre le verdict de l'API et envoie le retour ; c'est l'API qui
 * décide du statut qui suit ([HYPOTHÈSE H46]) : un équipement immobilisé le reste, et son
 * anomalie rouverte passe par P8 (RM-05).
 */
export function RetourMaintenanceScreen() {
  const { code = '' } = useParams();
  const scan = useScan(code);
  const infoId = useId();
  const envoi = useEnvoi(
    (id: string, key: string) => returnFromMaintenance(id, key),
    "Le retour n'a pas pu être envoyé. Vérifiez la connexion, puis enregistrez de nouveau.",
  );

  const back = useRetour();
  if (envoi.result) return <RetourEnregistre result={envoi.result} />;

  const header = <EnTete title="Retour de maintenance" onBack={back} />;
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
  const allowed = data.actions.includes('return_from_maintenance');
  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        {!allowed ? (
          <Arret title="Retour impossible">
            {equipment.availability === 'in_maintenance'
              ? 'Votre profil ne permet pas de noter un retour de maintenance.'
              : `${equipment.code} n'est pas en maintenance.`}
          </Arret>
        ) : (
          <>
            <Verdict
              equipment={equipment}
              afterScan={false}
              historyHref={`/equipement/${equipment.code}/historique`}
            />
            <div className="ep-message ep-message--neutre" aria-labelledby={infoId}>
              <p id={infoId} className="ep-message__titre corps-fort sans-marge">
                <Info className="ep-icone" />
                Ce qui se passe ensuite
              </p>
              <p className="corps sans-marge">
                {equipment.code} redevient disponible. Un équipement immobilisé le reste{COLON} sa
                remise en service passe par le traitement de l&apos;anomalie. Un EPI autorisé passe
                à contrôler.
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
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={envoi.pending}
            onClick={() => void envoi.submit(equipment.id)}
          >
            Enregistrer le retour de {equipment.code}
          </button>
        </footer>
      )}
    </div>
  );
}

/** La confirmation : le verdict que l'API renvoie, et l'anomalie rouverte s'il y en a une. */
function RetourEnregistre({ result }: { result: MaintenanceReturned }) {
  const navigate = useNavigate();
  const back = useRetour();
  const { equipment, reopenedAnomalyId } = result;
  const fiche = () => void navigate(`/fiche/${equipment.code}`, { replace: true });
  return (
    <div className="ecran">
      <EnTete title="Retour enregistré" onBack={back} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{equipment.code} est de retour de maintenance</h2>
          <p className="corps texte-doux sans-marge">{equipment.modelName}</p>
        </div>
        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
        {reopenedAnomalyId && (
          <div className="ep-message ep-message--neutre" role="status">
            <p className="corps sans-marge">
              L&apos;anomalie est rouverte{COLON} la remise en service passe par son traitement.
            </p>
          </div>
        )}
      </main>
      <footer className="ecran__pied">
        {reopenedAnomalyId ? (
          <>
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              onClick={() => void navigate(anomalieHref(reopenedAnomalyId), { replace: true })}
            >
              Traiter l&apos;anomalie
            </button>
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={fiche}
            >
              Voir la fiche
            </button>
          </>
        ) : (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={fiche}
          >
            Voir la fiche
          </button>
        )}
      </footer>
    </div>
  );
}
