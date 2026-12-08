import type { ReservationDecided, ReservationDecision, ReservationRequest } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { CircleCheckBig, OctagonX } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { decidePersonalReservation, reservationRequestsQuery } from '../api/queries';
import { formatDate } from '../format';
import { Champ, useEnvoi } from '../sortie/commun';
import { FILE_A_ACCEPTER_HREF, inSentence, periodText } from '../sortie/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { linesText, statusDetail } from './texte';

/**
 * P11, étape 5 · Accepter ou refuser une demande [VALIDÉ le 07/12], au vu du stock, des dates et
 * de la personne. Accepter : choisir le lieu d'emprunt parmi les sites qui prêtent ; refuser :
 * donner un motif. L'adhérent reçoit un email dans les deux cas (Q68), montré en aperçu.
 * [HYPOTHÈSE H163] L'API n'empêche pas d'accepter une demande que le stock ne couvre plus : la
 * disponibilité par site est là pour en juger. Depuis le 08/12, elle s'ouvre depuis le filtre « À
 * accepter » de l'onglet Sorties, et y revient.
 */
export function DecisionReservation() {
  const id = useParams()['id'] ?? '';
  const back = useRetour(FILE_A_ACCEPTER_HREF);
  const requests = useQuery(reservationRequestsQuery());
  const [result, setResult] = useState<ReservationDecided>();
  const request = requests.data?.items.find((r) => r.id === id);

  if (result) return <DecisionEnregistree result={result} />;
  return (
    <div className="ecran">
      <EnTete title="Réservation à accepter" onBack={back} />
      {requests.error ? (
        <main className="ecran__contenu">
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              La demande n&apos;a pas pu être chargée. Réessayez dans un instant.
            </p>
          </div>
        </main>
      ) : !requests.data ? (
        <main className="ecran__contenu">
          <p className="corps texte-doux sans-marge" role="status">
            Chargement de la demande…
          </p>
        </main>
      ) : !request ? (
        <main className="ecran__contenu">
          <p className="corps sans-marge" role="status">
            Cette demande n&apos;attend plus de réponse : elle a été acceptée, refusée ou elle a
            expiré.
          </p>
        </main>
      ) : (
        <Decision request={request} onDecided={setResult} />
      )}
    </div>
  );
}

function Decision({
  request: r,
  onDecided,
}: {
  request: ReservationRequest;
  onDecided: (result: ReservationDecided) => void;
}) {
  const reasonId = useId();
  const [pickupSiteId, setPickupSiteId] = useState(r.requestedSite.id);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const send = useEnvoi(
    (body: ReservationDecision, key: string) => decidePersonalReservation(r.id, body, key),
    "La décision n'a pas pu être enregistrée. Vérifiez la connexion, puis recommencez.",
  );
  const decide = async (body: ReservationDecision) => {
    const decided = await send.submit(body);
    if (decided) onDecided(decided);
  };
  const pickup = r.availability.find((a) => a.siteId === pickupSiteId);

  return (
    <>
      <main className="ecran__contenu">
        <div>
          <h2 className="titre-ecran sans-marge">{r.borrower.displayName}</h2>
          <p className="corps texte-doux sans-marge">
            {`${periodText(r.startOn, r.endOn)} · ${r.outingPlace}`}
          </p>
        </div>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Matériel</dt>
            <dd className="ep-liste__valeur etiquette">{linesText(r.lines)}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Site de retrait demandé</dt>
            <dd className="ep-liste__valeur etiquette">{r.requestedSite.name}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Cotisation</dt>
            <dd className="ep-liste__valeur etiquette">
              {r.contributionPaid ? 'Payée' : 'Non payée'}
            </dd>
          </div>
          {r.expiresOn && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Réponse au plus tard</dt>
              <dd className="ep-liste__valeur etiquette">{formatDate(r.expiresOn)}</dd>
            </div>
          )}
        </dl>
        <div className="ep-champ">
          <p className="ep-champ__libelle legende sans-marge">Lieu d&apos;emprunt</p>
          <div
            className="ep-puces ep-puces--defilement sortie-sites"
            role="group"
            aria-label="Lieu d'emprunt"
          >
            {r.availability.map((a) => (
              <button
                key={a.siteId}
                type="button"
                className="ep-puce"
                aria-pressed={a.siteId === pickupSiteId}
                onClick={() => {
                  setPickupSiteId(a.siteId);
                }}
              >
                {a.siteName}
              </button>
            ))}
          </div>
        </div>
        {pickup && (
          <ul className="liste-lignes" aria-label={`Disponible à ${pickup.siteName}`}>
            {r.lines.map((line) => {
              const available = pickup.lines.find((l) => l.typeId === line.typeId)?.available ?? 0;
              const short = available < line.quantity;
              return (
                <li key={line.typeId} className={`ep-ligne${short ? ' sortie-manque' : ''}`}>
                  <span className="ep-ligne__textes">
                    <span className="corps-fort">{inSentence(line.typeName, line.quantity)}</span>
                    <span className={`legende${short ? ' sortie-manque__texte' : ' texte-doux'}`}>
                      {`${String(available)} disponible${available > 1 ? 's' : ''} à ${pickup.siteName} sur la période`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {refusing && (
          <Champ id={reasonId} label="Motif du refus" error={reasonError}>
            <div className="ep-champ__boite ep-champ__boite--zone">
              <textarea
                id={reasonId}
                rows={3}
                value={reason}
                {...(reasonError
                  ? { 'aria-invalid': true, 'aria-describedby': `${reasonId}-aide` }
                  : {})}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError(undefined);
                }}
              />
            </div>
          </Champ>
        )}
      </main>
      <footer className="ecran__pied">
        {send.failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{send.failure}</p>
          </div>
        )}
        {refusing ? (
          <>
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              disabled={send.pending}
              onClick={() => {
                if (!reason.trim()) {
                  setReasonError('Donnez le motif : il part à l’adhérent.');
                  return;
                }
                void decide({ decision: 'refuse', reason: reason.trim() });
              }}
            >
              Refuser la demande
            </button>
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={() => {
                setRefusing(false);
              }}
            >
              Annuler le refus
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              disabled={send.pending}
              onClick={() => void decide({ decision: 'approve', pickupSiteId })}
            >
              {`Accepter, lieu d'emprunt ${pickup?.siteName ?? ''}`}
            </button>
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={() => {
                setRefusing(true);
              }}
            >
              Refuser
            </button>
          </>
        )}
      </footer>
    </>
  );
}

/** La décision enregistrée, et l'email à l'adhérent, en aperçu (Q68). */
function DecisionEnregistree({ result }: { result: ReservationDecided }) {
  const navigate = useNavigate();
  const finish = () => void navigate(FILE_A_ACCEPTER_HREF, { replace: true });
  const { reservation, email } = result;
  const approved = reservation.status === 'approved';
  const detail = statusDetail(reservation);
  return (
    <div className="ecran">
      <EnTete title={approved ? 'Réservation acceptée' : 'Demande refusée'} onBack={finish} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          {approved ? (
            <CircleCheckBig className="ep-icone pret-fait__icone" />
          ) : (
            <OctagonX className="ep-icone pret-fait__icone" />
          )}
          <h2 className="titre-ecran sans-marge">
            {approved ? 'Réservation acceptée' : 'Demande refusée'}
          </h2>
          <p className="corps texte-doux sans-marge">
            {`${reservation.borrower.displayName} · ${periodText(reservation.startOn, reservation.endOn)}`}
          </p>
        </div>
        {detail && <p className="corps sans-marge">{detail}</p>}
        {email ? (
          <ApercuEmail title="Email à l'adhérent" email={email} />
        ) : (
          <p className="legende texte-doux sans-marge">
            Pas d&apos;email connu pour cet adhérent : prévenez-le autrement.
          </p>
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={finish}
        >
          Terminer
        </button>
      </footer>
    </div>
  );
}
