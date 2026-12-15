import type { ReservationDecided, ReservationDecision, ReservationRequest } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { CircleCheckBig, Minus, OctagonX, Plus, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { decidePersonalReservation, reservationRequestsQuery } from '../api/queries';
import { formatDate } from '../format';
import { Champ, useEnvoi } from '../sortie/commun';
import { FILE_A_ACCEPTER_HREF, inSentence, periodText, typeName } from '../sortie/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { linesText, movesText, shortageText, sitesText, statusDetail } from './texte';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/** La répartition saisie : la quantité de chaque type sur chaque site. */
type Repartition = Readonly<Record<string, number>>;
const partKey = (typeId: string, siteId: string) => `${typeId}|${siteId}`;

/** La répartition préremplie par l'API pour ce lieu de remise (décision du 12/12). */
function proposed(r: ReservationRequest, pickupSiteId: string): Repartition {
  const parts = r.proposedAllocations.find((p) => p.pickupSiteId === pickupSiteId)?.parts ?? [];
  return Object.fromEntries(parts.map((p) => [partKey(p.typeId, p.siteId), p.quantity]));
}

/**
 * P11, étape 5 · Accepter ou refuser une demande [VALIDÉ le 07/12], au vu du stock, des dates et
 * de la personne. Accepter : choisir le lieu d'emprunt parmi les sites qui prêtent ; refuser :
 * donner un motif. L'adhérent reçoit un email dans les deux cas (Q68), montré en aperçu.
 * [HYPOTHÈSE H163] L'API n'empêche pas d'accepter une demande que le stock ne couvre plus : la
 * disponibilité par site est là pour en juger. Depuis le 08/12, elle s'ouvre depuis le filtre « À
 * accepter » de l'onglet Sorties, et y revient.
 *
 * Décision du 12/12 : le responsable choisit le lieu de remise et voit la répartition par site et
 * par type, préremplie par l'API (le lieu de remise d'abord, le reste sur les autres sites
 * cochés) ; il peut la modifier. Q71, Q72 : l'écart au disponible, « Stock insuffisant ».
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
  const [pickupSiteId, setPickupSiteId] = useState(r.requestedSites[0]?.id ?? '');
  const [repartition, setRepartition] = useState<Repartition>(() =>
    proposed(r, r.requestedSites[0]?.id ?? ''),
  );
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
  // Les sites de la répartition : le lieu de remise, puis les autres sites cochés.
  const allocationSites = [
    pickupSiteId,
    ...r.requestedSites.map((x) => x.id).filter((id) => id !== pickupSiteId),
  ].flatMap((id) => r.availability.filter((a) => a.siteId === id));
  const allocation = r.lines.flatMap((l) =>
    allocationSites.map((a) => ({
      typeId: l.typeId,
      siteId: a.siteId,
      quantity: repartition[partKey(l.typeId, a.siteId)] ?? 0,
    })),
  );
  const shortage = shortageText(r.stockShortage);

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
            <dt className="ep-liste__libelle legende">
              {r.requestedSites.length > 1 ? 'Sites demandés' : 'Site de retrait demandé'}
            </dt>
            <dd className="ep-liste__valeur etiquette">{sitesText(r.requestedSites)}</dd>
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
        {shortage && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">{shortage}</p>
          </div>
        )}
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
                  setRepartition(proposed(r, a.siteId));
                }}
              >
                {a.siteName}
              </button>
            ))}
          </div>
        </div>
        <RepartitionParSite
          request={r}
          sites={allocationSites}
          repartition={repartition}
          onStep={(typeId, siteId, step) => {
            setRepartition((q) => ({
              ...q,
              [partKey(typeId, siteId)]: Math.max(0, (q[partKey(typeId, siteId)] ?? 0) + step),
            }));
          }}
        />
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
              onClick={() => void decide({ decision: 'approve', pickupSiteId, allocation })}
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

/**
 * Décision du 12/12 · La répartition, type par type : sur chaque site (le lieu de remise, puis les
 * autres sites cochés), la quantité, modifiable, et le disponible pour cette demande que l'API a
 * compté (Q72). Une part au-delà du disponible est signalée, sans blocage (Q71).
 */
function RepartitionParSite({
  request: r,
  sites,
  repartition,
  onStep,
}: {
  request: ReservationRequest;
  sites: ReservationRequest['availability'];
  repartition: Repartition;
  onStep: (typeId: string, siteId: string, step: 1 | -1) => void;
}) {
  const titleId = useId();
  return (
    <section className="sortie-section" aria-labelledby={titleId}>
      <h3 id={titleId} className="surtitre capitales texte-doux sans-marge">
        Répartition par site
      </h3>
      {r.lines.map((line) => {
        const total = sites.reduce(
          (n, a) => n + (repartition[partKey(line.typeId, a.siteId)] ?? 0),
          0,
        );
        const name = typeName(line.typeName, 2);
        return (
          <ul key={line.typeId} className="liste-lignes" aria-label={`Répartition : ${name}`}>
            <li className="ep-ligne">
              <span className="ep-ligne__textes">
                <span className="corps-fort">{inSentence(line.typeName, line.quantity)}</span>
                {total !== line.quantity && (
                  <span className="legende sortie-manque__texte">
                    {`Réparti${COLON} ${String(total)} sur ${String(line.quantity)}`}
                  </span>
                )}
              </span>
            </li>
            {sites.map((a) => {
              const q = repartition[partKey(line.typeId, a.siteId)] ?? 0;
              const available = a.lines.find((l) => l.typeId === line.typeId)?.available ?? 0;
              const short = q > available;
              const label = `${name} à ${a.siteName}`;
              return (
                <li key={a.siteId} className={`ep-ligne${short ? ' sortie-manque' : ''}`}>
                  <span className="ep-ligne__textes">
                    <span className="corps">{a.siteName}</span>
                    <span className={`legende${short ? ' sortie-manque__texte' : ' texte-doux'}`}>
                      {short && <TriangleAlert className="ep-icone" aria-hidden="true" />}
                      {`${String(available)} disponible${available > 1 ? 's' : ''} sur la période`}
                    </span>
                  </span>
                  <span className="ep-compteur">
                    <button
                      type="button"
                      aria-label={`${label}${COLON} retirer`}
                      disabled={q === 0}
                      onClick={() => {
                        onStep(line.typeId, a.siteId, -1);
                      }}
                    >
                      <Minus className="ep-icone" />
                    </button>
                    <output aria-live="polite" aria-label={label}>
                      {q}
                    </output>
                    <button
                      type="button"
                      aria-label={`${label}${COLON} ajouter`}
                      onClick={() => {
                        onStep(line.typeId, a.siteId, 1);
                      }}
                    >
                      <Plus className="ep-icone" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        );
      })}
    </section>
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
        {movesText(reservation.moves) && (
          <p className="corps sans-marge">{movesText(reservation.moves)}</p>
        )}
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
