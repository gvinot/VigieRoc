import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { inspectionQuery, useMe } from '../api/queries';
import { TitreEquipement } from '../anomalie/commun';
import { anomalieHref } from '../anomalie/texte';
import { ITEM_RESULT_LABELS, countPoints } from '../controle/texte';
import { formatDate, formatDateTime } from '../format';
import { INSPECTION_KIND_LABELS, PHYSICAL_CONDITION_LABELS } from '../labels';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { VignettesPhotos } from '../ui/Photos';
import { useRetour } from '../ui/retour';

/**
 * Un contrôle enregistré, en lecture seule, ouvert depuis l'historique ([HYPOTHÈSE H107]) : qui
 * l'a fait, quand, son résultat et ses points, comme la personne habilitée les a notés (P7). Il ne
 * se modifie pas : une erreur se corrige par une annulation au journal (RM-07), et un contrôle
 * annulé le dit. Retour ramène à l'historique.
 */
export function ControleConsulte() {
  const { id = '' } = useParams();
  const back = useRetour();
  const inspection = useQuery(inspectionQuery(id));
  const permissions = useMe().data?.permissions ?? [];
  const pointsId = useId();
  const header = <EnTete title="Contrôle" onBack={back} />;
  const d = inspection.data;

  if (!d) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {inspection.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">
                {inspection.error instanceof ApiError && inspection.error.status === 404
                  ? 'Ce contrôle est introuvable.'
                  : "Le contrôle n'a pas pu être chargé. Réessayez dans un instant."}
              </p>
            </div>
          ) : (
            <p className="legende texte-doux sans-marge" role="status">
              Chargement du contrôle…
            </p>
          )}
        </main>
        <BarreNavigation current="inventaire" />
      </div>
    );
  }

  const conforme = d.result === 'compliant';
  const canOpenAnomaly =
    permissions.includes('inspection.record') || permissions.includes('disposal.propose');

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={d.equipment.code} modelName={d.equipment.modelName} />
        {d.corrected && (
          <div className="ep-message ep-message--neutre" role="status">
            <p className="ep-message__titre corps-fort sans-marge">Contrôle annulé</p>
            <p className="corps sans-marge">
              Une correction au journal l&apos;a annulé ; il reste consultable.
            </p>
          </div>
        )}
        <p className="titre-section sans-marge">
          {`${INSPECTION_KIND_LABELS[d.kind]} · ${conforme ? 'Conforme' : 'Non conforme'}`}
        </p>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Contrôlé le</dt>
            <dd className="ep-liste__valeur etiquette">
              {`${formatDate(d.inspectedOn)} · ${d.inspector.displayName}`}
            </dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Saisi le</dt>
            <dd className="ep-liste__valeur etiquette">
              {`${formatDateTime(d.recordedAt)}${d.accessMode && d.accessMode !== 'scan' ? ' · Non scannée' : ''}`}
            </dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">État physique</dt>
            <dd className="ep-liste__valeur etiquette">
              {PHYSICAL_CONDITION_LABELS[d.physicalCondition]}
            </dd>
          </div>
          {d.nextDueOn && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Prochaine échéance</dt>
              <dd className="ep-liste__valeur etiquette">{formatDate(d.nextDueOn)}</dd>
            </div>
          )}
        </dl>
        {d.notes && <p className="corps sans-marge">{d.notes}</p>}
        {d.anomalyId && canOpenAnomaly && (
          <Link className="lien-action corps-fort" to={anomalieHref(d.anomalyId)}>
            Voir l&apos;anomalie
            <ChevronRight className="ep-icone" />
          </Link>
        )}
        <h3 id={pointsId} className="surtitre capitales texte-doux sans-marge">
          {`${countPoints(d.points.length)}${d.bulkCompliant?.length ? ` · ${countPoints(d.bulkCompliant.length)} coché${d.bulkCompliant.length > 1 ? 's' : ''} d’un coup, « Tout conforme »` : ''}`}
        </h3>
        <ul className="controle-points" aria-labelledby={pointsId}>
          {d.points.map((p) => (
            <li key={p.order} className="controle-points__ligne">
              <p className="corps sans-marge">
                {p.component ? `${p.component.typeName} ${p.component.code} · ${p.label}` : p.label}
              </p>
              <p
                className={`etiquette sans-marge${p.result === 'compliant' ? ' texte-doux' : ' corps-fort'}`}
              >
                {ITEM_RESULT_LABELS[p.result]}
              </p>
              {p.comment && <p className="legende texte-doux sans-marge">{p.comment}</p>}
            </li>
          ))}
        </ul>
        {d.photos.length > 0 && <VignettesPhotos photos={d.photos} label="Photos du contrôle" />}
      </main>
      <BarreNavigation current="inventaire" />
    </div>
  );
}
