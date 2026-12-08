import type { MyAccount, PersonalReservation } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { myAccountQuery } from '../api/queries';
import { formatDate, formatFiscalYear } from '../format';
import { periodText } from '../sortie/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { linesText, STATUS_LABELS, statusDetail } from './texte';

/**
 * Mon compte (phase B, section 11, validée le 07/12 ; [HYPOTHÈSE H167]) : sa situation pour
 * l'exercice, ses réservations et leur état (demandée, acceptée avec le lieu d'emprunt, refusée
 * avec le motif, expirée), ses emprunts en cours. Rien d'un autre adhérent : l'API ne rend que
 * les siens. « Plus » (le profil de démonstration, le thème, l'aide) s'ouvre d'ici.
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
            <Reservations items={data.reservations} />
            <Emprunts loans={data.loans} />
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
      {!b && (
        <p className="corps sans-marge">
          Votre compte n&apos;est relié à aucune fiche d&apos;emprunteur : demandez au club de la
          relier pour réserver.
        </p>
      )}
    </Section>
  );
}

/** Ses réservations, la plus récente d'abord, avec leur état et le dernier email reçu. */
function Reservations({ items }: { items: readonly PersonalReservation[] }) {
  return (
    <Section title="Mes réservations">
      {items.length === 0 ? (
        <p className="corps texte-doux sans-marge">Aucune réservation.</p>
      ) : (
        <ul className="liste-lignes" aria-label="Mes réservations">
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
        <span className="corps-fort">{`${periodText(r.startOn, r.endOn)} · ${r.outingPlace}`}</span>
        <span className="legende">{STATUS_LABELS[r.status]}</span>
        {detail && <span className="legende texte-doux">{detail}</span>}
        <span className="legende texte-doux">
          {`${linesText(r.lines)} · retrait demandé à ${r.requestedSite.name}`}
        </span>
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

/** Ses emprunts en cours : le matériel et la date de retour, sans prix. */
function Emprunts({ loans }: { loans: MyAccount['loans'] }) {
  return (
    <Section title="Mes emprunts en cours">
      {loans.length === 0 ? (
        <p className="corps texte-doux sans-marge">Aucun emprunt en cours.</p>
      ) : (
        <ul className="liste-lignes" aria-label="Mes emprunts en cours">
          {loans.map((l) => (
            <li key={l.loanId} className="ep-ligne">
              <span className="ep-ligne__textes">
                <span className="corps-fort">
                  {l.items.map((i) => `${i.typeName} ${i.code}`).join(', ')}
                </span>
                <span className="legende texte-doux">
                  {`Emprunté le ${formatDate(l.loanedOn)}${l.dueOn ? ` · retour le ${formatDate(l.dueOn)}` : ''}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
