import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
import { outingsQuery, useMe } from '../api/queries';
import { OngletsFiles, PanneauFile } from '../anomalie/OngletsFiles';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { RESERVER_HREF } from '../reservation/texte';
import {
  APPROVAL_PENDING,
  NOUVELLE_SORTIE_HREF,
  outingLine,
  reservationPeriodsText,
  sortieHref,
} from './texte';

/**
 * OPS-05 · Les sorties officielles à venir, la plus proche d'abord ([HYPOTHÈSE H53] : une file de
 * travail de plus, « Sorties »). Une sortie s'ouvre pour sa réservation et sa remise ; « Nouvelle
 * sortie » n'apparaît qu'avec `outing.write` et `reservation.write`. Demande du club du 05/12 :
 * chaque sortie montre la période de sa réservation, qui peut déborder celle de la sortie.
 */
export function FileSorties() {
  const navigate = useNavigate();
  const outings = useQuery(outingsQuery());
  const permissions = useMe().data?.permissions ?? [];
  const canCreate =
    permissions.includes('outing.write') && permissions.includes('reservation.write');
  const titleId = useId();
  const items = outings.data?.items;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="sorties" />
      <main className="ecran__contenu">
        <PanneauFile file="sorties" titleId={titleId}>
          <p className="legende texte-doux sans-marge">
            Les sorties officielles à venir, la plus proche d&apos;abord.
          </p>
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
              Aucune sortie à venir.
            </p>
          ) : (
            <ul className="liste-lignes" aria-labelledby={titleId}>
              {items.map((o) => {
                const reserved = reservationPeriodsText(o.reservations);
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      className="ep-ligne ligne-bouton"
                      onClick={() => void navigate(sortieHref(o.id))}
                    >
                      <span className="ep-ligne__textes">
                        <span className="corps-fort">{o.title}</span>
                        <span className="legende texte-doux">{outingLine(o)}</span>
                        {reserved && <span className="legende texte-doux">{reserved}</span>}
                        <span className="legende texte-doux">
                          {[
                            o.approval ? 'Validée' : APPROVAL_PENDING,
                            o.handovers.length > 0
                              ? o.shortages.length > 0
                                ? 'Remise incomplète'
                                : 'Matériel remis'
                              : o.reservations.length > 0
                                ? 'Matériel réservé'
                                : 'Rien de réservé',
                          ].join(' · ')}
                        </span>
                      </span>
                      <ChevronRight className="ep-icone" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </PanneauFile>
      </main>
      {canCreate && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(NOUVELLE_SORTIE_HREF)}
          >
            <CalendarPlus className="ep-icone" />
            Nouvelle sortie
          </button>
          {/* Section 11 [VALIDÉ le 07/12] : qui peut réserver réserve aussi pour une sortie perso. */}
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => void navigate(RESERVER_HREF)}
          >
            Réserver pour une sortie perso
          </button>
        </footer>
      )}
      <BarreNavigation current="operations" />
    </div>
  );
}
