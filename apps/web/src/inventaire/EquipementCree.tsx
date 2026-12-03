import type { EquipmentCreated } from '@app/contracts';
import { CircleCheckBig, ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router';
import { SAFETY_PASTILLE } from '../fiche/FicheContenu';
import { SAFETY_STATUS_LABELS } from '../labels';

/**
 * INV-03 · Équipement créé, d'après EquipementCreeMobile : l'identifiant attribué par l'API
 * (D-24), son statut (RM-26) et ce qui a été enregistré. L'étiquette QR s'imprime depuis un
 * ordinateur (INV-07, demande du club du 03/12).
 */
export function EquipementCree({
  result,
  canInspect,
  onInspect,
  onAnother,
}: {
  result: EquipmentCreated;
  /** inspection.record, avec une habilitation EPI valide (D-11). */
  canInspect: boolean;
  onInspect: () => void;
  onAnother: () => void;
}) {
  const { equipment } = result;
  const safety = SAFETY_PASTILLE[equipment.safetyStatus];
  const toInspect = equipment.safetyStatus === 'to_inspect';
  const place = [equipment.siteName, equipment.locationName].filter(Boolean).join(' · ');

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">Équipement créé</h2>
          <p className="code titre-section sans-marge">{equipment.code}</p>
          <span className={`ep-pastille ${safety.className} etiquette`}>
            <safety.Icon className="ep-icone" />
            {SAFETY_STATUS_LABELS[equipment.safetyStatus]}
          </span>
          {toInspect && (
            <p className="corps texte-doux sans-marge">
              Contrôle de mise en service à faire avant toute utilisation.
            </p>
          )}
        </div>
        <dl className="ep-liste" aria-label="Équipement créé">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Modèle</dt>
            <dd className="ep-liste__valeur etiquette">{equipment.modelName}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">N° de série</dt>
            <dd className="ep-liste__valeur etiquette">{equipment.serialNumber ?? 'Non fourni'}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Lieu</dt>
            <dd className="ep-liste__valeur etiquette">{place}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Étiquette QR</dt>
            <dd className="ep-liste__valeur etiquette">à imprimer sur ordinateur</dd>
          </div>
        </dl>
      </main>
      <footer className="ecran__pied">
        {toInspect && canInspect && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={onInspect}
          >
            <ClipboardCheck className="ep-icone" />
            Contrôler maintenant
          </button>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={onAnother}
        >
          Créer un autre, identique
        </button>
        <Link className="lien-action corps-fort pied__lien" to={`/fiche/${equipment.code}`} replace>
          Voir la fiche
        </Link>
      </footer>
    </>
  );
}
