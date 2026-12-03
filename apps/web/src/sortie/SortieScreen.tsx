import type { HandoverProgress, Outing } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { Check, ScanLine } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { outingQuery, useMe } from '../api/queries';
import { failureText } from '../anomalie/commun';
import { formatDate, formatDateTime } from '../format';
import { EnTete } from '../ui/EnTete';
import { Avancement } from './commun';
import { FILE_SORTIES_HREF, outingLine, pickupText, remiseHref, shortagesText } from './texte';

/** La réservation comme une liste à compléter (P4, étape 1) : rien n'est encore remis. */
export function toHandOver(outing: Outing): HandoverProgress[] {
  const byType = new Map<string, HandoverProgress>();
  for (const r of outing.reservations) {
    const known = byType.get(r.typeId);
    const reserved = (known?.reserved ?? 0) + r.quantity;
    byType.set(r.typeId, {
      typeId: r.typeId,
      typeName: r.typeName,
      reserved,
      handedOver: 0,
      missing: reserved,
    });
  }
  return [...byType.values()];
}

/** Une ligne de la liste d'informations (design system, ListeInfos). */
function Info({ label, children }: { label: string; children: string }) {
  return (
    <div className="ep-liste__ligne">
      <dt className="ep-liste__libelle legende">{label}</dt>
      <dd className="ep-liste__valeur etiquette">{children}</dd>
    </div>
  );
}

/**
 * OPS-05 · La sortie (maquette RemiseSortie) : sa validation, sa réservation comme une liste à
 * compléter, puis « Remettre le matériel ». Une sortie non validée ne reçoit pas de matériel
 * (RM-19) ; une sortie remise montre sa remise et ses manques (Q41).
 */
export function SortieScreen() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const outing = useQuery(outingQuery(id));
  const me = useMe().data;
  const back = () => {
    if (location.key === 'default') void navigate(FILE_SORTIES_HREF);
    else void navigate(-1);
  };
  const header = <EnTete title="Sortie" onBack={back} />;
  const o = outing.data;
  if (!o) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {outing.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">
                {failureText(
                  outing.error,
                  "La sortie n'a pas pu être chargée. Réessayez dans un instant.",
                )}
              </p>
            </div>
          ) : (
            <p className="corps texte-doux sans-marge" role="status">
              Chargement de la sortie…
            </p>
          )}
        </main>
      </div>
    );
  }

  const { handover } = o;
  const pickup = pickupText(o);
  const canHandOver =
    (me?.permissions.includes('loan.write') ?? false) && o.approval !== undefined && !handover;

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <div>
          <h2 className="titre-ecran sans-marge">{o.title}</h2>
          <p className="legende texte-doux sans-marge">{outingLine(o)}</p>
        </div>
        <div className="ep-rangee">
          {o.approval ? (
            <span className="ep-pastille ep-pastille--autorise">
              <Check className="ep-icone" aria-hidden="true" />
              Validée
            </span>
          ) : (
            <span className="ep-pastille ep-pastille--controle">À valider</span>
          )}
          {handover ? (
            <span className="ep-pastille ep-pastille--info">Matériel remis</span>
          ) : (
            o.reservations.length > 0 && (
              <span className="ep-pastille ep-pastille--info">Matériel réservé</span>
            )
          )}
        </div>
        <dl className="ep-liste">
          <Info label="Lieu">{o.place}</Info>
          <Info label="Validée par">
            {o.approval
              ? `${o.approval.approvedByName}, le ${formatDate(o.approval.approvedOn)}`
              : 'Pas encore validée'}
          </Info>
          {handover ? (
            <>
              <Info label="Remis le">
                {`${formatDateTime(handover.recordedAt)}, par ${handover.handedOverBy.displayName}`}
              </Info>
              <Info label="Retiré par">{handover.pickedUpByName}</Info>
              <Info label="Retour prévu">{formatDate(handover.dueOn)}</Info>
              <Info label="Emprunts">{`${String(handover.count)}, rattachés à la sortie`}</Info>
              {handover.shortages.length > 0 && (
                <Info label="Manquent">{shortagesText(handover.shortages)}</Info>
              )}
            </>
          ) : (
            pickup && <Info label="Retrait prévu">{pickup}</Info>
          )}
        </dl>
        {!handover && o.reservations.length > 0 && (
          <Avancement label="Matériel à remettre" progress={toHandOver(o)} />
        )}
        {!o.approval && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">
              Une sortie officielle doit être validée par le président pour recevoir du matériel.
            </p>
          </div>
        )}
      </main>
      {canHandOver && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(remiseHref(o.id))}
          >
            <ScanLine className="ep-icone" />
            Remettre le matériel
          </button>
        </footer>
      )}
    </div>
  );
}
