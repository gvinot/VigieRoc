import type { EquipmentBatchCreated, EquipmentCreated, EquipmentDetail } from '@app/contracts';
import { CircleCheckBig, ClipboardCheck, Pencil } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { useScan } from '../api/queries';
import { PastilleSecurite } from '../fiche/FicheContenu';
import { DEPUIS_LOT, modifierHref } from '../fiche/ModifierScreen';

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
  // Le statut effectif (validé le 07/12) : « Non autorisé » si la date limite est inconnue.
  const toInspect = equipment.safetyStatus.status === 'to_inspect';
  const place = [equipment.siteName, equipment.locationName].filter(Boolean).join(' · ');

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">Équipement créé</h2>
          <p className="code titre-section sans-marge">{equipment.code}</p>
          <div className="fiche__dimension">
            <PastilleSecurite
              safety={equipment.safetyStatus}
              verdictTitle={equipment.verdict.title}
            />
          </div>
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

/**
 * Création en quantité (décision du 12/12, « Quantité à la création ») : chaque unité a reçu son
 * code et aura son étiquette ; son n° de série se saisit ensuite, unité par unité, dans « Modifier
 * l'équipement ». Sans maquette : le récapitulatif reprend EquipementCreeMobile, une ligne par
 * unité ([HYPOTHÈSE H218]). [VALIDÉ le 16/12, Q101] « Contrôler les N » ouvre la file de contrôle
 * des unités, une fiche après l'autre, comme depuis le sac, seulement avec une habilitation EPI
 * valide et quand le statut que l'API donne est « à contrôler ».
 */
export function UnitesCreees({
  result,
  canInspect,
  onInspect,
  onAnother,
}: {
  result: EquipmentBatchCreated;
  /** inspection.record, qui demande une habilitation EPI valide (D-11). */
  canInspect: boolean;
  onInspect: (codes: readonly string[]) => void;
  onAnother: () => void;
}) {
  const titleId = useId();
  const units = result.equipment;
  const first = units[0];
  if (!first) return null;
  const toInspect = first.safetyStatus.status === 'to_inspect';
  const place = [first.siteName, first.locationName].filter(Boolean).join(' · ');

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`${String(units.length)} équipements créés`}</h2>
          <p className="corps sans-marge">{first.modelName}</p>
          <div className="fiche__dimension">
            <PastilleSecurite safety={first.safetyStatus} verdictTitle={first.verdict.title} />
          </div>
          {toInspect && (
            <p className="corps texte-doux sans-marge">
              Contrôle de mise en service à faire avant toute utilisation.
            </p>
          )}
        </div>
        <dl className="ep-liste" aria-label="Équipements créés">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Lieu</dt>
            <dd className="ep-liste__valeur etiquette">{place}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Étiquettes QR</dt>
            <dd className="ep-liste__valeur etiquette">
              {`${String(units.length)}, à imprimer sur ordinateur`}
            </dd>
          </div>
        </dl>
        <h3 id={titleId} className="titre-section sans-marge">
          N° de série à saisir
        </h3>
        <ul className="liste-lignes" aria-labelledby={titleId}>
          {units.map((unit) => (
            <UniteCreee key={unit.id} created={unit} />
          ))}
        </ul>
      </main>
      <footer className="ecran__pied">
        {toInspect && canInspect && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => {
              onInspect(units.map((u) => u.code));
            }}
          >
            <ClipboardCheck className="ep-icone" />
            {`Contrôler les ${String(units.length)}`}
          </button>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={onAnother}
        >
          Créer un autre, identique
        </button>
      </footer>
    </>
  );
}

/** Une unité : son code, son n° de série tel qu'il est maintenant, le lien pour le saisir. */
function UniteCreee({ created }: { created: EquipmentDetail }) {
  // Relu après « Modifier » : le n° saisi s'affiche en revenant au récapitulatif.
  const equipment = useScan(created.code).data?.equipment ?? created;
  const serial = equipment.serialNumber;
  const toEnter = !serial && equipment.serialMissingReason !== 'not_provided';
  return (
    <li className="ep-ligne">
      <Link className="ep-ligne__textes" to={`/fiche/${equipment.code}`}>
        <span className="ep-ligne__code">{equipment.code}</span>
        <span className={`corps${toEnter ? ' texte-doux' : ''}`}>
          {serial ? `N° ${serial}` : toEnter ? 'N° de série à saisir' : 'N° non fourni'}
        </span>
      </Link>
      <Link
        className="ep-ligne__action"
        to={modifierHref(equipment.code)}
        state={DEPUIS_LOT}
        aria-label={`${toEnter ? 'Saisir' : 'Modifier'} le n° de série de ${equipment.code}`}
      >
        <Pencil className="ep-icone" />
      </Link>
    </li>
  );
}
