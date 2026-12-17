import type { MyAccount, PersonalReservation } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { HistoriqueEmprunts } from '../adherents/HistoriqueEmprunts';
import { COLON } from '../controle/texte';
import { myAccountQuery } from '../api/queries';
import { formatDate, formatFiscalYear } from '../format';
import { PastilleEtat } from '../sortie/commun';
import { periodText, sortiePersoHref } from '../sortie/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { declinedText, linesText, sitesText, STATUS_LABELS, statusDetail } from './texte';

/**
 * Mon compte (phase B, section 11, validée le 07/12 ; [HYPOTHÈSE H167]) : sa situation pour
 * l'exercice, ses sorties perso et leur état (demandée, acceptée avec le lieu d'emprunt, refusée
 * avec le motif, expirée), ses emprunts en cours et passés (décision du 08/12). Décision de
 * Guillaume du 15/12 (Q89, remplace H193) : « Mes réservations » devient « Mes sorties », et
 * montre aussi les sorties perso créées par un prêt, avec leur état. Rien d'un autre
 * adhérent : l'API ne rend que les siens. « Plus » (le profil de démonstration, le thème, l'aide) s'ouvre d'ici.
 */
export function MonCompteScreen() {
  const account = useQuery(myAccountQuery());
  const data = account.data;
  return (
    <div className="ecran">
      <EnTete title="Mon compte" racine />
      <main className="ecran__contenu">
        {account.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              Le compte n&apos;a pas pu être chargé. Réessayez dans un instant.
            </p>
          </div>
        ) : !data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement du compte…
          </p>
        ) : (
          <>
            <Situation account={data} />
            <Sorties items={data.reservations} />
            <Section title="Mes emprunts">
              <HistoriqueEmprunts loans={data.loans} label="Mes emprunts" />
            </Section>
          </>
        )}
        <Section title="Plus">
          <Link className="lien-action corps-fort" to="/plus">
            Profil de démonstration, thème et aide
            <ChevronRight className="ep-icone" aria-hidden="true" />
          </Link>
        </Section>
      </main>
      <BarreNavigation current="compte" />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="plus__section" aria-labelledby={id}>
      <h2 id={id} className="titre-section sans-marge">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Son nom, et pour l'exercice : licence, cotisation, majorité (H160, Q65). */
function Situation({ account }: { account: MyAccount }) {
  const b = account.borrower;
  const ligne = (label: string, value: string) => (
    <div className="ep-liste__ligne">
      <dt className="ep-liste__libelle legende">{label}</dt>
      <dd className="ep-liste__valeur etiquette">{value}</dd>
    </div>
  );
  const paid = (on: string | undefined) => (on ? `Payée le ${formatDate(on)}` : 'Non enregistrée');
  return (
    <Section title="Ma situation">
      <dl className="ep-liste" aria-label="Ma situation">
        {ligne('Nom', b ? `${b.firstName} ${b.lastName}` : account.displayName)}
        {ligne('Email', account.email)}
        {b && (
          <>
            {ligne(
              `Licence ${formatFiscalYear(b.membership.fiscalYear)}`,
              paid(b.membership.licencePaidOn),
            )}
            {ligne(
              `Cotisation ${formatFiscalYear(b.membership.fiscalYear)}`,
              paid(b.membership.contributionPaidOn),
            )}
            {ligne('Majorité', b.membership.adultConfirmed ? 'Confirmée' : 'Non confirmée')}
            {b.qualifications.length > 0 && ligne('Diplômes', b.qualifications.join(', '))}
          </>
        )}
      </dl>
    </Section>
  );
}

/**
 * Ses sorties perso, la plus récente d'abord : chacune avec la pastille de son état, calculé par
 * l'API (« En cours », « À récupérer »…), puis, pour une réservation, son statut et le dernier
 * email reçu ; pour une sortie créée par un prêt (Q89), le matériel prêté.
 */
function Sorties({ items }: { items: readonly PersonalReservation[] }) {
  return (
    <Section title="Mes sorties">
      {items.length === 0 ? (
        <p className="corps texte-doux sans-marge">Aucune sortie.</p>
      ) : (
        <ul className="liste-lignes" aria-label="Mes sorties">
          {items.map((r) => (
            <Reservation key={r.id} reservation={r} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function Reservation({ reservation: r }: { reservation: PersonalReservation }) {
  const [emailOpen, setEmailOpen] = useState(false);
  const detail = statusDetail(r);
  return (
    <li className="ep-ligne">
      <span className="ep-ligne__textes">
        <span className="ep-ligne__tete">
          <PastilleEtat state={r.state} />
        </span>
        <span className="corps-fort">{`${periodText(r.startOn, r.endOn)} · ${r.title}`}</span>
        {r.createdByLoan ? (
          <span className="legende texte-doux">{`Matériel prêté${COLON} ${linesText(r.lines)}`}</span>
        ) : (
          <>
            <span className="legende">{STATUS_LABELS[r.status]}</span>
            {detail && <span className="legende texte-doux">{detail}</span>}
            <span className="legende texte-doux">
              {`${linesText(r.lines)} · retrait demandé à ${sitesText(r.requestedSites)}`}
            </span>
            {/* Q81 : les quantités acceptées ci-dessus ; ce qui ne l'est pas, ici. */}
            {r.declinedLines && (
              <span className="legende texte-doux">{declinedText(r.declinedLines)}</span>
            )}
          </>
        )}
        {/* Q73 : l'annulation se fait depuis la fiche de la sortie perso, que l'API permet. */}
        {r.cancellation && (
          <Link className="ep-bouton ep-bouton--pleine corps-fort" to={sortiePersoHref(r.id)}>
            Voir ou annuler la réservation
          </Link>
        )}
        {r.email &&
          (emailOpen ? (
            <ApercuEmail title="Email reçu" email={r.email} />
          ) : (
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={() => {
                setEmailOpen(true);
              }}
            >
              Voir l&apos;email reçu
            </button>
          ))}
      </span>
    </li>
  );
}
