import { useQuery } from '@tanstack/react-query';
import { ScanLine, Stamp, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { outingQuery, useMe } from '../api/queries';
import { failureText } from '../anomalie/commun';
import { countEquipment, formatDate, formatDateTime } from '../format';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { RETOUR_HREF } from '../scanner/ModeScan';
import type { RetourSortie } from '../retour/texte';
import { Avancement, PastilleEtat } from './commun';
import { NoterValidation, ValiderSortie } from './NoterValidation';
import {
  approvalTexts,
  FILE_SORTIES_HREF,
  isFromCreation,
  outingLine,
  pickupText,
  remiseHref,
  shortagesText,
} from './texte';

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
 * (RM-19) ; une sortie remise montre ses remises et ses manques (Q41). Tant que du matériel
 * manque, « Compléter la remise » en ajoute ([PROPOSITION] H52). L'avancement vient de l'API.
 * Une sortie créée sans validation est « En attente de validation » ; elle la reçoit ici, par
 * « Noter la validation » (demande du 06/12).
 */
export function SortieScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const outing = useQuery(outingQuery(id));
  const me = useMe().data;
  const [approving, setApproving] = useState<'note' | 'validate'>();
  const retour = useRetour();
  // Ouverte par « Voir la sortie » : Retour remplace l'écran par la file, où elle se retrouve.
  const fromCreation = isFromCreation(useLocation().state);
  const back = fromCreation ? () => void navigate(FILE_SORTIES_HREF, { replace: true }) : retour;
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

  const [first, ...complements] = o.handovers;
  const incomplete = first !== undefined && o.shortages.length > 0;
  const pickup = pickupText(o);
  const canHandOver =
    (me?.permissions.includes('loan.write') ?? false) &&
    o.approval !== undefined &&
    (!first || incomplete);
  // Validé le 07/12 (H145) : le président valide lui-même (`outing.approve`) ; les autres notent
  // sa validation après coup, avec le droit d'écrire les sorties ([HYPOTHÈSE H53]).
  const canValidate = (me?.permissions.includes('outing.approve') ?? false) && !o.approval;
  const canNote =
    !canValidate && (me?.permissions.includes('outing.write') ?? false) && !o.approval;
  const approval = o.approval && approvalTexts(o.approval);
  const distinct = (values: readonly string[]) => [...new Set(values)].join(', ');

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <div>
          <h2 className="titre-ecran sans-marge">{o.title}</h2>
          <p className="legende texte-doux sans-marge">{outingLine(o)}</p>
        </div>
        {/* Décision du 12/12 : l'état que l'API a calculé, validation et emprunts compris. */}
        <div className="ep-rangee">
          <PastilleEtat state={o.state} />
          {incomplete && <span className="ep-pastille ep-pastille--info">Remise incomplète</span>}
        </div>
        <dl className="ep-liste">
          <Info label="Lieu">{o.place}</Info>
          <Info label="Validée par">{approval ? approval.approved : 'Pas encore validée'}</Info>
          {approval?.noted && <Info label="Validation notée par">{approval.noted}</Info>}
          {first ? (
            <>
              <Info label="Remis le">
                {`${formatDateTime(first.recordedAt)}, par ${first.handedOverBy.displayName}`}
              </Info>
              {complements.map((h) => (
                <Info key={h.loanId} label="Complétée le">
                  {`${formatDateTime(h.recordedAt)}, par ${h.handedOverBy.displayName}, ${countEquipment(h.count)}`}
                </Info>
              ))}
              <Info label="Retiré par">{distinct(o.handovers.map((h) => h.pickedUpByName))}</Info>
              <Info label="Retour prévu">
                {distinct(o.handovers.map((h) => formatDate(h.dueOn)))}
              </Info>
              <Info label="Emprunts">
                {`${String(o.handovers.reduce((n, h) => n + h.count, 0))}, rattachés à la sortie`}
              </Info>
              {incomplete && <Info label="Manquent">{shortagesText(o.shortages)}</Info>}
            </>
          ) : (
            pickup && <Info label="Retrait prévu">{pickup}</Info>
          )}
        </dl>
        {(!first || incomplete) && o.reservations.length > 0 && (
          <Avancement
            label={first ? 'Matériel remis' : 'Matériel à remettre'}
            progress={o.progress}
          />
        )}
        {!o.approval && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">
              Une sortie officielle doit être validée par le président pour recevoir du matériel.
            </p>
          </div>
        )}
      </main>
      {(canValidate || canNote) && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => {
              setApproving(canValidate ? 'validate' : 'note');
            }}
          >
            <Stamp className="ep-icone" />
            {canValidate ? 'Valider la sortie' : 'Noter la validation'}
          </button>
        </footer>
      )}
      {o.toReturn && !canHandOver && (
        <footer className="ecran__pied">
          <BoutonRetour title={o.title} codes={o.toReturn} />
        </footer>
      )}
      {canHandOver && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(remiseHref(o.id))}
          >
            <ScanLine className="ep-icone" />
            {first ? 'Compléter la remise' : 'Remettre le matériel'}
          </button>
          {o.toReturn && <BoutonRetour title={o.title} codes={o.toReturn} secondary />}
        </footer>
      )}
      {approving === 'validate' && (
        <ValiderSortie
          outingId={o.id}
          title={o.title}
          onClose={() => {
            setApproving(undefined);
          }}
        />
      )}
      {approving === 'note' && (
        <NoterValidation
          outingId={o.id}
          title={o.title}
          onClose={() => {
            setApproving(undefined);
          }}
        />
      )}
    </div>
  );
}

/**
 * Q94 ([PROPOSITION de Guillaume, 15/12]) : « Enregistrer le retour » sur la fiche d'une sortie
 * « En cours » ou « À récupérer », avec `loan.write` ; l'API le dit en donnant `toReturn`. Le
 * retour s'ouvre sur le scan de ses équipements ([HYPOTHÈSE H219]).
 */
export function BoutonRetour({
  title,
  codes,
  secondary = false,
}: {
  title: string;
  codes: readonly string[];
  secondary?: boolean;
}) {
  const navigate = useNavigate();
  const state: RetourSortie = { sortie: { title, codes } };
  return (
    <button
      type="button"
      className={`ep-bouton ep-bouton--pleine ${secondary ? 'corps-fort' : 'ep-bouton--principal bouton'}`}
      onClick={() => void navigate(RETOUR_HREF, { state })}
    >
      <Undo2 className="ep-icone" />
      Enregistrer le retour
    </button>
  );
}
