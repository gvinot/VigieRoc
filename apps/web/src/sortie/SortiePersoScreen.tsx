import type { PersonalReservation } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { HandHelping } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { personalReservationQuery, useMe } from '../api/queries';
import { failureText } from '../anomalie/commun';
import type { PretState } from '../pret/PretScreen';
import { STATUS_LABELS, statusDetail } from '../reservation/texte';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { inSentence, periodText } from './texte';

/** Une ligne de la liste d'informations (design system, ListeInfos). */
function Info({ label, children }: { label: string; children: string }) {
  return (
    <div className="ep-liste__ligne">
      <dt className="ep-liste__libelle legende">{label}</dt>
      <dd className="ep-liste__valeur etiquette">{children}</dd>
    </div>
  );
}

/** L'état, en pastille, avec les teintes de la fiche d'une sortie officielle. */
const STATUS_TONES: Readonly<Record<PersonalReservation['status'], string>> = {
  requested: ' ep-pastille--controle',
  approved: ' ep-pastille--info',
  fulfilled: ' ep-pastille--info',
  refused: '',
  expired: '',
};

/**
 * Q78 ([PROPOSITION de Guillaume, 08/12]) · La fiche d'une sortie perso, ouverte depuis l'onglet
 * Sorties : celle d'une sortie officielle, simplifiée. Le type, l'adhérent (son nom seulement avec
 * `borrower.read`, décision du 08/12), les dates, le lieu de la sortie, le lieu d'emprunt, le
 * matériel réservé par type, et l'état tel que l'API le donne : demandée, acceptée, refusée avec
 * son motif, expirée, retirée ([HYPOTHÈSE H176]). Avec `loan.write`, une réservation acceptée se
 * prête : « Prêter » ouvre le prêt perso (P5), l'adhérent et la réservation déjà choisis.
 */
export function SortiePersoScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const reservation = useQuery(personalReservationQuery(id));
  const permissions = useMe().data?.permissions ?? [];
  const back = useRetour();
  const header = <EnTete title="Sortie" onBack={back} />;
  const r = reservation.data;
  if (!r) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {reservation.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">
                {failureText(
                  reservation.error,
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

  const reserved = r.status === 'approved' || r.status === 'fulfilled';
  const detail = statusDetail(r);
  const canLend = permissions.includes('loan.write') && r.status === 'approved';
  const lend = () => {
    const state: PretState = { scan: true, reservation: { id: r.id, borrowerId: r.borrower.id } };
    void navigate('/pret', { state });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <div>
          <h2 className="titre-ecran sans-marge">{r.outingPlace}</h2>
          <p className="legende texte-doux sans-marge">{periodText(r.startOn, r.endOn)}</p>
        </div>
        <div className="ep-rangee">
          <span className="ep-pastille etiquette">Perso</span>
          <span className={`ep-pastille${STATUS_TONES[r.status]}`}>{STATUS_LABELS[r.status]}</span>
        </div>
        <dl className="ep-liste">
          {permissions.includes('borrower.read') && (
            <Info label="Adhérent">{r.borrower.displayName}</Info>
          )}
          <Info label="Lieu de la sortie">{r.outingPlace}</Info>
          {r.pickupSite ? (
            <Info label="Lieu d'emprunt">{r.pickupSite.name}</Info>
          ) : (
            <Info label="Site de retrait demandé">{r.requestedSite.name}</Info>
          )}
        </dl>
        {detail && (
          <p className="corps sans-marge" role="status">
            {detail}
          </p>
        )}
        <ul
          className="liste-lignes"
          aria-label={reserved ? 'Matériel réservé' : 'Matériel demandé'}
        >
          {r.lines.map((l) => (
            <li key={l.typeId} className="ep-ligne">
              <span className="ep-ligne__textes">
                <span className="corps-fort">{inSentence(l.typeName, l.quantity)}</span>
              </span>
            </li>
          ))}
        </ul>
      </main>
      {canLend && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={lend}
          >
            <HandHelping className="ep-icone" />
            Prêter
          </button>
        </footer>
      )}
    </div>
  );
}
