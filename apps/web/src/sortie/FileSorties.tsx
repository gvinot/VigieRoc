import type { Outing, OutingEntry, PersonalReservation } from '@app/contracts';
import type { OutingState } from '@app/domain';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronRight, Undo2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { outingsQuery, useMe } from '../api/queries';
import { OngletsFiles, PanneauFile } from '../anomalie/OngletsFiles';
import {
  personalLinesText,
  reservationHref,
  shortageText,
  statusDetail,
} from '../reservation/texte';
import { RETOUR_HREF } from '../scanner/ModeScan';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { PastilleEtat } from './commun';
import {
  NOUVELLE_SORTIE_HREF,
  outingLine,
  periodText,
  reservationPeriodsText,
  sortieHref,
  sortiePersoHref,
  TO_APPROVE_PARAM,
} from './texte';

/**
 * OPS-05 · L'onglet Sorties ([HYPOTHÈSE H53]). Décision du 08/12 [VALIDÉ le 08/12] : les sorties
 * officielles et les sorties perso à venir, dans une seule liste, la plus proche d'abord, chacune
 * avec sa pastille de type ; l'API les donne dans cet ordre ([HYPOTHÈSE H174]). Une sortie
 * officielle s'ouvre pour sa réservation et sa remise. Une sortie perso montre son matériel et son
 * état, et s'ouvre sur sa fiche (Q78) ; pour qui a `reservation.approve`, une demande s'ouvre pour
 * être acceptée ou refusée. Audit du club du 12/12 : le filtre « À accepter » garde ce que
 * l'utilisateur peut décider, comme l'API le dit (`toApprove`), avec leur nombre : les sorties
 * officielles à valider pour le président (`outing.approve`), qui s'ouvrent sur leur fiche et son
 * bouton « Valider la sortie », et les demandes perso (`reservation.approve`). Un seul bouton,
 * « Nouvelle sortie ».
 * Demande du club du 05/12 : chaque sortie officielle montre la période de sa réservation.
 * Décision du 12/12 : chaque sortie a sa pastille d'état, calculée par l'API (« À remettre », « En
 * cours », « À récupérer »…) ; les emprunts en cours y sont tous, prêts sans réservation compris.
 * Décision du 12/12 (« Panier ») : le retour reste dans Opérations ; le scanner en rafale ne
 * l'ouvre plus. [HYPOTHÈSE H210] « Enregistrer un retour », avec `loan.write`, est ici, à côté
 * des emprunts à rendre.
 */
export function FileSorties() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const outings = useQuery(outingsQuery());
  const permissions = useMe().data?.permissions ?? [];
  // Une sortie officielle (outing.write et reservation.write), ou une sortie perso.
  const canCreate =
    (permissions.includes('outing.write') && permissions.includes('reservation.write')) ||
    permissions.includes('reservation.request');
  const canReturn = permissions.includes('loan.write');
  const seesNames = permissions.includes('borrower.read');
  const titleId = useId();
  const toApprove = outings.data?.toApprove;
  const filtered = toApprove !== undefined && params.has(TO_APPROVE_PARAM);
  const items = outings.data?.items.filter((e) => !filtered || e.toApprove);
  const setFiltered = (on: boolean) => {
    setParams(on ? { [TO_APPROVE_PARAM]: '' } : {}, { replace: true });
  };

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="sorties" />
      <main className="ecran__contenu">
        <PanneauFile file="sorties" titleId={titleId}>
          <p className="legende texte-doux sans-marge">
            Les sorties officielles et perso à venir ou pas encore rendues, la plus proche
            d&apos;abord.
          </p>
          {toApprove !== undefined && (
            <div className="ep-puces" role="group" aria-label="Filtre des sorties">
              <button
                type="button"
                className="ep-puce"
                aria-pressed={!filtered}
                onClick={() => {
                  setFiltered(false);
                }}
              >
                Toutes
              </button>
              <button
                type="button"
                className="ep-puce"
                aria-pressed={filtered}
                onClick={() => {
                  setFiltered(true);
                }}
              >
                À accepter
                <span className="ep-puce__nombre">{toApprove}</span>
              </button>
            </div>
          )}
          {outings.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">
                La file n&apos;a pas pu être chargée. Réessayez dans un instant.
              </p>
            </div>
          ) : items === undefined ? (
            <p className="corps texte-doux sans-marge" role="status">
              Chargement de la file…
            </p>
          ) : items.length === 0 ? (
            <p className="corps sans-marge" role="status">
              {filtered ? 'Rien à accepter.' : 'Aucune sortie à venir.'}
            </p>
          ) : (
            <ul className="liste-lignes" aria-labelledby={titleId}>
              {items.map((entry) => (
                <li key={entryKey(entry)}>
                  {entry.kind === 'official' ? (
                    <Ligne onOpen={() => void navigate(sortieHref(entry.outing.id))}>
                      <Officielle outing={entry.outing} />
                    </Ligne>
                  ) : (
                    <Ligne
                      onOpen={() =>
                        void navigate(
                          entry.toApprove
                            ? reservationHref(entry.reservation.id)
                            : sortiePersoHref(entry.reservation.id),
                        )
                      }
                    >
                      <Perso reservation={entry.reservation} seesName={seesNames} />
                    </Ligne>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PanneauFile>
      </main>
      {(canCreate || canReturn) && (
        <footer className="ecran__pied">
          {canReturn && (
            <button
              type="button"
              className={`ep-bouton ep-bouton--pleine ${canCreate ? 'corps-fort' : 'ep-bouton--principal bouton'}`}
              onClick={() => void navigate(RETOUR_HREF)}
            >
              <Undo2 className="ep-icone" />
              Enregistrer un retour
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              onClick={() => void navigate(NOUVELLE_SORTIE_HREF)}
            >
              <CalendarPlus className="ep-icone" />
              Nouvelle sortie
            </button>
          )}
        </footer>
      )}
      <BarreNavigation current="operations" />
    </div>
  );
}

const entryKey = (e: OutingEntry) =>
  e.kind === 'official' ? `o-${e.outing.id}` : `p-${e.reservation.id}`;

/** Une ligne qui s'ouvre : la fiche de la sortie, ou la demande à accepter. */
function Ligne({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ep-ligne ligne-bouton" onClick={onOpen}>
      {children}
      <ChevronRight className="ep-icone" />
    </button>
  );
}

/** La pastille du type de sortie, neutre (design system, Pastille), puis celle de son état. */
function Type({ label, state }: { label: string; state: OutingState }) {
  return (
    <span className="ep-ligne__tete">
      <span className="ep-pastille etiquette">{label}</span>
      <PastilleEtat state={state} />
    </span>
  );
}

function Officielle({ outing: o }: { outing: Outing }) {
  const reserved = reservationPeriodsText(o.reservations);
  return (
    <span className="ep-ligne__textes">
      <Type label="Officielle" state={o.state} />
      <span className="corps-fort">{o.title}</span>
      <span className="legende texte-doux">{outingLine(o)}</span>
      {reserved && <span className="legende texte-doux">{reserved}</span>}
      {(o.shortages.length > 0 || o.reservations.length === 0) && (
        <span className="legende texte-doux">
          {o.shortages.length > 0 ? 'Remise incomplète' : 'Rien de réservé'}
        </span>
      )}
    </span>
  );
}

/**
 * Une sortie perso : son lieu, ses dates, son matériel et son état, tels que l'API les donne. Le
 * nom de l'adhérent ne s'affiche qu'avec `borrower.read` (décision du 08/12).
 */
function Perso({
  reservation: r,
  seesName,
}: {
  reservation: PersonalReservation;
  seesName: boolean;
}) {
  const detail = statusDetail(r);
  const shortage = shortageText(r.stockShortage);
  const period = periodText(r.startOn, r.endOn);
  return (
    <span className="ep-ligne__textes">
      <Type label="Perso" state={r.state} />
      <span className="corps-fort">{r.title}</span>
      <span className="legende texte-doux">
        {seesName ? `${period} · ${r.borrower.displayName}` : period}
      </span>
      <span className="legende texte-doux">{personalLinesText(r)}</span>
      {detail && <span className="legende texte-doux">{detail}</span>}
      {/* Q71, Q72 : l'API ne le donne qu'au responsable du matériel. */}
      {shortage && <span className="legende sortie-manque__texte">{shortage}</span>}
    </span>
  );
}
