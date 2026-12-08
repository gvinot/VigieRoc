import type {
  InvitationCreate,
  InvitationCreated,
  Member,
  MembershipPaymentCreate,
} from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronRight, Mail, UserPlus } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import {
  borrowerLoansQuery,
  inviteMember,
  membersQuery,
  recordMembershipPayment,
  useMe,
} from '../api/queries';
import { Arret } from '../anomalie/commun';
import { formatDate, formatFiscalYear } from '../format';
import { Champ, useEnvoi } from '../sortie/commun';
import { localToday } from '../today';
import { ApercuEmail } from '../ui/ApercuEmail';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { HistoriqueEmprunts } from './HistoriqueEmprunts';

export const ADHERENTS_HREF = '/adherents';
export const adherentHref = (borrowerId: string) => `/adherents/${borrowerId}`;

const ACCOUNT_LABELS: Readonly<Record<Member['account'], string>> = {
  none: 'Sans compte',
  invited: 'Invité',
  active: 'Compte créé',
};

/** « Licence payée · cotisation non payée » : la situation de l'exercice, en une ligne. */
export function membershipLine(m: Member['membership']): string {
  const licence = m.licencePaidOn ? 'Licence payée' : 'Licence non enregistrée';
  const contribution = m.contributionPaidOn ? 'cotisation payée' : 'cotisation non payée';
  return `${licence} · ${contribution}`;
}

/**
 * Les adhérents (phase B, section 11, validée le 07/12 ; [HYPOTHÈSE H160]) : depuis « Plus », pour
 * le trésorier et l'administrateur (`membership.write`) et qui gère les comptes (`users.manage`).
 * Chaque emprunteur et sa situation pour l'exercice en cours ; une fiche s'ouvre pour noter la
 * licence et la cotisation payées, ou inviter l'adhérent. L'administrateur invite aussi par le
 * seul email : le compte créé aura sa propre fiche d'emprunteur.
 */
export function AdherentsScreen() {
  const navigate = useNavigate();
  const back = useRetour();
  const me = useMe().data;
  const members = useQuery(membersQuery());
  const titleId = useId();
  const canInvite = me?.permissions.includes('users.manage') === true;
  const data = members.data;
  return (
    <div className="ecran">
      <EnTete title="Adhérents" onBack={back} />
      <main className="ecran__contenu">
        {members.error ? (
          <Arret title="Liste non chargée">
            {members.error instanceof ApiError && members.error.status === 403
              ? 'Votre profil ne permet pas de voir les adhérents.'
              : 'Réessayez dans un instant.'}
          </Arret>
        ) : !data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement des adhérents…
          </p>
        ) : (
          <>
            <h2 id={titleId} className="titre-section sans-marge">
              {`Exercice ${formatFiscalYear(data.fiscalYear)}`}
            </h2>
            <ul className="liste-lignes" aria-labelledby={titleId}>
              {data.items.map((m) => (
                <li key={m.borrowerId}>
                  <button
                    type="button"
                    className="ep-ligne ligne-bouton"
                    onClick={() => void navigate(adherentHref(m.borrowerId))}
                  >
                    <span className="ep-ligne__textes">
                      <span className="corps-fort">{`${m.firstName} ${m.lastName}`}</span>
                      <span className="legende texte-doux">{membershipLine(m.membership)}</span>
                      <span className="legende texte-doux">{ACCOUNT_LABELS[m.account]}</span>
                    </span>
                    <ChevronRight className="ep-icone" />
                  </button>
                </li>
              ))}
            </ul>
            {canInvite && <Invitation />}
          </>
        )}
      </main>
    </div>
  );
}

/**
 * Une fiche d'adhérent : la licence, la cotisation, et l'invitation à créer son compte. Décision du
 * 08/12 : son historique d'emprunt, pour qui a `borrower.read` (H172).
 */
export function AdherentScreen() {
  const borrowerId = useParams()['id'] ?? '';
  const back = useRetour(ADHERENTS_HREF);
  const me = useMe().data;
  const members = useQuery(membersQuery());
  const member = members.data?.items.find((m) => m.borrowerId === borrowerId);
  const canPay = me?.permissions.includes('membership.write') === true;
  const canInvite = me?.permissions.includes('users.manage') === true;
  const seesLoans = me?.permissions.includes('borrower.read') === true;
  const year = members.data ? formatFiscalYear(members.data.fiscalYear) : '';
  return (
    <div className="ecran">
      <EnTete
        title={member ? `${member.firstName} ${member.lastName}` : 'Adhérent'}
        onBack={back}
      />
      <main className="ecran__contenu">
        {members.error ? (
          <Arret title="Fiche non chargée">Réessayez dans un instant.</Arret>
        ) : !members.data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement de la fiche…
          </p>
        ) : !member ? (
          <Arret title="Adhérent introuvable">Revenez à la liste des adhérents.</Arret>
        ) : (
          <>
            <dl className="ep-liste" aria-label="Situation de l'adhérent">
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Email</dt>
                <dd className="ep-liste__valeur etiquette">{member.email ?? 'Pas d’email'}</dd>
              </div>
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Compte</dt>
                <dd className="ep-liste__valeur etiquette">{ACCOUNT_LABELS[member.account]}</dd>
              </div>
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Majorité</dt>
                <dd className="ep-liste__valeur etiquette">
                  {member.membership.adultConfirmed ? 'Confirmée' : 'Non confirmée'}
                </dd>
              </div>
            </dl>
            <Paiement
              kind="licence"
              label={`Licence ${year}`}
              member={member}
              paidOn={member.membership.licencePaidOn}
              canPay={canPay}
            />
            <Paiement
              kind="contribution"
              label={`Cotisation emprunt ${year}`}
              member={member}
              paidOn={member.membership.contributionPaidOn}
              canPay={canPay}
              refusal={
                member.contributionRefusal &&
                'La majorité n’est pas confirmée : la cotisation emprunt ne peut pas être notée.'
              }
            />
            {canInvite && member.account === 'none' && <Invitation member={member} />}
            {seesLoans && <Historique borrowerId={member.borrowerId} />}
          </>
        )}
      </main>
    </div>
  );
}

/** L'historique d'emprunt de l'adhérent, en cours et passés (décision du 08/12, H172). */
function Historique({ borrowerId }: { borrowerId: string }) {
  const titleId = useId();
  const loans = useQuery(borrowerLoansQuery(borrowerId));
  return (
    <section className="plus__section" aria-labelledby={titleId}>
      <h2 id={titleId} className="titre-section sans-marge">
        Historique d&apos;emprunt
      </h2>
      {loans.error ? (
        <p className="corps sans-marge" role="alert">
          L&apos;historique n&apos;a pas pu être chargé. Réessayez dans un instant.
        </p>
      ) : !loans.data ? (
        <p className="corps texte-doux sans-marge" role="status">
          Chargement de l&apos;historique…
        </p>
      ) : (
        <HistoriqueEmprunts loans={loans.data.items} label="Historique d'emprunt" />
      )}
    </section>
  );
}

/**
 * Noter la licence ou la cotisation emprunt payée pour l'exercice en cours, avec sa date (section
 * 11, saisie à la main [VALIDÉ le 07/12]). La date proposée est celle du jour ; l'API refuse une
 * date future et un deuxième paiement du même exercice (H160). Décision du 08/12 (H171) : quand
 * l'API dit que la cotisation ne peut pas être notée (`refusal`), le bouton n'apparaît pas.
 */
function Paiement({
  kind,
  label,
  member,
  paidOn,
  canPay,
  refusal,
}: {
  kind: MembershipPaymentCreate['kind'];
  label: string;
  member: Member;
  paidOn: string | undefined;
  canPay: boolean;
  refusal?: string | undefined;
}) {
  const dateId = useId();
  const titleId = useId();
  const [date, setDate] = useState<string>(localToday());
  const send = useEnvoi(
    (body: MembershipPaymentCreate, key: string) =>
      recordMembershipPayment(member.borrowerId, body, key),
    "Le paiement n'a pas pu être noté. Vérifiez la connexion, puis recommencez.",
  );
  const what = kind === 'licence' ? 'la licence' : 'la cotisation';
  return (
    <section className="plus__section" aria-labelledby={titleId}>
      <h2 id={titleId} className="titre-section sans-marge">
        {label}
      </h2>
      {paidOn ? (
        <p className="corps sans-marge">{`Payée le ${formatDate(paidOn)}.`}</p>
      ) : refusal ? (
        <p className="corps sans-marge">{`Non enregistrée. ${refusal}`}</p>
      ) : !canPay ? (
        <p className="corps texte-doux sans-marge">Non enregistrée.</p>
      ) : (
        <>
          <Champ id={dateId} label="Payée le">
            <div className="ep-champ__boite">
              <CalendarDays className="ep-icone" aria-hidden="true" />
              <input
                id={dateId}
                type="date"
                value={date}
                max={localToday()}
                onChange={(e) => {
                  setDate(e.target.value);
                }}
              />
            </div>
          </Champ>
          {send.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{send.failure}</p>
            </div>
          )}
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={send.pending || date === ''}
            onClick={() =>
              void send.submit({ kind, paidOn: date as MembershipPaymentCreate['paidOn'] })
            }
          >
            {`Noter ${what} payée`}
          </button>
        </>
      )}
    </section>
  );
}

/**
 * Inviter un adhérent par son email (section 11, phase de test [VALIDÉ le 07/12]) : depuis sa
 * fiche, le compte y sera relié ; depuis la liste, une fiche est créée à l'inscription. Rien
 * n'est envoyé : l'email s'affiche en aperçu, avec le lien d'inscription à ouvrir.
 */
function Invitation({ member }: { member?: Member }) {
  const emailId = useId();
  const titleId = useId();
  const [email, setEmail] = useState(member?.email ?? '');
  const [result, setResult] = useState<InvitationCreated>();
  const send = useEnvoi(
    inviteMember,
    "L'invitation n'a pas pu être envoyée. Vérifiez la connexion, puis recommencez.",
  );
  const submit = async () => {
    const body: InvitationCreate = {
      email: email.trim(),
      ...(member ? { borrowerId: member.borrowerId } : {}),
    };
    const created = await send.submit(body);
    if (created) setResult(created);
  };
  return (
    <section className="plus__section" aria-labelledby={titleId}>
      <h2 id={titleId} className="titre-section sans-marge">
        Inviter un adhérent
      </h2>
      {result ? (
        <>
          <p className="corps sans-marge" role="status">
            {`Invitation envoyée à ${result.invitation.email}.`}
          </p>
          <ApercuEmail title="Email d'invitation" email={result.email} />
          <Link className="lien-action corps-fort" to={result.link}>
            Ouvrir le lien d&apos;inscription
            <ChevronRight className="ep-icone" aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          <p className="corps texte-doux sans-marge">
            {member
              ? 'Son compte sera relié à cette fiche : ses emprunts restent les siens.'
              : 'Une fiche d’emprunteur sera créée à son inscription.'}
          </p>
          <Champ id={emailId} label="Email">
            <div className="ep-champ__boite">
              <Mail className="ep-icone" aria-hidden="true" />
              <input
                id={emailId}
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
              />
            </div>
          </Champ>
          {send.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{send.failure}</p>
            </div>
          )}
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            disabled={send.pending || email.trim() === ''}
            onClick={() => void submit()}
          >
            <UserPlus className="ep-icone" />
            Envoyer l&apos;invitation
          </button>
        </>
      )}
    </section>
  );
}
