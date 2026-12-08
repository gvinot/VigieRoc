import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
import { reservationRequestsQuery, useMe } from '../api/queries';
import { OngletsFiles, PanneauFile } from '../anomalie/OngletsFiles';
import { formatDate } from '../format';
import { periodText } from '../sortie/texte';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { linesText, RESERVER_HREF, reservationHref } from './texte';

/**
 * P11, étape 5 · La file « Réservations à accepter » (phase B, section 11, validée le 07/12) :
 * les demandes des adhérents, la sortie la plus proche d'abord, pour qui a `reservation.approve`.
 * Une demande s'ouvre pour être acceptée ou refusée.
 */
export function FileReservations() {
  const navigate = useNavigate();
  const permissions = useMe().data?.permissions ?? [];
  const requests = useQuery({
    ...reservationRequestsQuery(),
    enabled: permissions.includes('reservation.approve'),
  });
  const titleId = useId();
  const items = requests.data?.items;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="reservations" />
      <main className="ecran__contenu">
        <PanneauFile file="reservations" titleId={titleId}>
          <p className="legende texte-doux sans-marge">
            Les demandes des adhérents pour une sortie perso, la plus proche d&apos;abord.
          </p>
          {requests.error ? (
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
              Aucune réservation à accepter.
            </p>
          ) : (
            <ul className="liste-lignes" aria-labelledby={titleId}>
              {items.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="ep-ligne ligne-bouton"
                    onClick={() => void navigate(reservationHref(r.id))}
                  >
                    <span className="ep-ligne__textes">
                      <span className="corps-fort">{r.borrower.displayName}</span>
                      <span className="legende texte-doux">
                        {`${periodText(r.startOn, r.endOn)} · ${r.outingPlace}`}
                      </span>
                      <span className="legende texte-doux">{linesText(r.lines)}</span>
                      {r.expiresOn && (
                        <span className="legende texte-doux">
                          {`Réponse au plus tard le ${formatDate(r.expiresOn)}`}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="ep-icone" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PanneauFile>
      </main>
      {permissions.includes('reservation.write') && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => void navigate(RESERVER_HREF)}
          >
            <CalendarPlus className="ep-icone" />
            Réserver pour une sortie perso
          </button>
        </footer>
      )}
      <BarreNavigation current="operations" />
    </div>
  );
}
