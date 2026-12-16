import type { PersonalReservation, ReservationCancelled } from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HandHelping, Move, RotateCcw } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { cancelPersonalReservation, personalReservationQuery, useMe } from '../api/queries';
import { failureText } from '../anomalie/commun';
import type { PretState } from '../pret/PretScreen';
import {
  declinedText,
  LENT_MATERIAL,
  movesText,
  shortageText,
  sitesText,
  STOCK_SHORTAGE,
  statusDetail,
} from '../reservation/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { BoutonRetour } from './SortieScreen';
import { Champ, PastilleEtat, useEnvoi } from './commun';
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

/**
 * Décision du 12/12 : la répartition d'un type sur plusieurs sites, « 2 à Louis Blanc, 2 à
 * Aplemont », telle que l'API la donne ; rien si tout est sur un seul site.
 */
function allocationText(r: PersonalReservation, typeId: string): string | undefined {
  const parts = (r.allocation ?? []).filter((p) => p.typeId === typeId);
  if (parts.length < 2) return undefined;
  return parts.map((p) => `${String(p.quantity)} à ${p.site.name}`).join(', ');
}

/**
 * Q78 ([PROPOSITION de Guillaume, 08/12]) · La fiche d'une sortie perso, ouverte depuis l'onglet
 * Sorties ou Mon compte : celle d'une sortie officielle, simplifiée. Le type, l'adhérent (son nom
 * seulement avec `borrower.read`, décision du 08/12), les dates, le lieu de la sortie, le lieu
 * d'emprunt, le matériel réservé par type, et l'état tel que l'API le donne ([HYPOTHÈSE H176]).
 * Avec `loan.write`, une réservation acceptée se prête : « Prêter » ouvre le prêt perso (P5),
 * l'adhérent et la réservation déjà choisis.
 *
 * Décisions du 12/12 : la répartition par site, et ce qui est à déplacer avant la remise ; pour
 * le responsable du matériel, « Stock insuffisant » sur une demande (Q71, Q72) ; l'annulation
 * quand l'API la permet (Q73), avec un motif pour le responsable du matériel.
 *
 * Décisions du 16/12 : acceptée en partie, le matériel est celui accepté, et « Non accepté : … »
 * suit la liste (Q81) ; l'adhérent qui annule une réservation acceptée voit l'email parti au
 * responsable du matériel (Q82).
 */
export function SortiePersoScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const reservation = useQuery(personalReservationQuery(id));
  const permissions = useMe().data?.permissions ?? [];
  const back = useRetour();
  const [cancelled, setCancelled] = useState<ReservationCancelled>();
  const header = <EnTete title="Sortie" onBack={back} />;
  const r = reservation.data;
  if (cancelled) return <AnnulationEnregistree result={cancelled} onDone={back} />;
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
  const shortage = shortageText(r.stockShortage);
  const moves = movesText(r.moves);
  const declined = declinedText(r.declinedLines);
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
          <h2 className="titre-ecran sans-marge">{r.title}</h2>
          <p className="legende texte-doux sans-marge">{periodText(r.startOn, r.endOn)}</p>
        </div>
        <div className="ep-rangee">
          <span className="ep-pastille etiquette">Perso</span>
          {/* Décision du 12/12 : l'état que l'API a calculé, emprunts compris. */}
          <PastilleEtat state={r.state} />
          {shortage && <span className="ep-pastille ep-pastille--controle">{STOCK_SHORTAGE}</span>}
        </div>
        <dl className="ep-liste">
          {permissions.includes('borrower.read') && (
            <Info label="Adhérent">{r.borrower.displayName}</Info>
          )}
          {r.outingPlace && <Info label="Lieu de la sortie">{r.outingPlace}</Info>}
          {r.pickupSite ? (
            <Info label="Lieu d'emprunt">{r.pickupSite.name}</Info>
          ) : (
            <Info
              label={r.requestedSites.length > 1 ? 'Sites demandés' : 'Site de retrait demandé'}
            >
              {sitesText(r.requestedSites)}
            </Info>
          )}
        </dl>
        {detail && (
          <p className="corps sans-marge" role="status">
            {detail}
          </p>
        )}
        {shortage && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">{shortage}</p>
          </div>
        )}
        {moves && (
          <div className="ep-message ep-message--neutre" role="status">
            <p className="ep-message__titre corps-fort sans-marge">
              <Move className="ep-icone" />
              Avant la remise
            </p>
            <p className="corps sans-marge">{moves}</p>
          </div>
        )}
        <ul
          className="liste-lignes"
          aria-label={
            r.createdByLoan ? LENT_MATERIAL : reserved ? 'Matériel réservé' : 'Matériel demandé'
          }
        >
          {r.lines.map((l) => {
            const split = allocationText(r, l.typeId);
            return (
              <li key={l.typeId} className="ep-ligne">
                <span className="ep-ligne__textes">
                  <span className="corps-fort">{inSentence(l.typeName, l.quantity)}</span>
                  {split && <span className="legende texte-doux">{split}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {declined && <p className="corps texte-doux sans-marge">{declined}</p>}
      </main>
      {(canLend || r.cancellation || r.toReturn) && (
        <Pied reservation={r} canLend={canLend} onLend={lend} onCancelled={setCancelled} />
      )}
    </div>
  );
}

/**
 * Le pied de la fiche : « Prêter » ; l'annulation, qui demande confirmation, avec le motif pour
 * le responsable du matériel (Q73). L'API dit qui peut annuler (`cancellation`).
 */
function Pied({
  reservation: r,
  canLend,
  onLend,
  onCancelled,
}: {
  reservation: PersonalReservation;
  canLend: boolean;
  onLend: () => void;
  onCancelled: (result: ReservationCancelled) => void;
}) {
  const reasonId = useId();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const send = useEnvoi(
    (body: { reason?: string }, key: string) => cancelPersonalReservation(r.id, body, key),
    "L'annulation n'a pas pu être enregistrée. Vérifiez la connexion, puis recommencez.",
  );
  const required = r.cancellation?.reasonRequired === true;
  const what = r.status === 'requested' ? 'la demande' : 'la réservation';
  const confirm = async () => {
    const text = reason.trim();
    if (required && !text) {
      setReasonError('Donnez le motif : il part à l’adhérent.');
      return;
    }
    const done = await send.submit(text ? { reason: text } : {});
    if (done) onCancelled(done);
  };

  if (confirming) {
    return (
      <footer className="ecran__pied">
        <Champ
          id={reasonId}
          label={required ? "Motif de l'annulation" : "Motif de l'annulation (facultatif)"}
          error={reasonError}
        >
          <div className="ep-champ__boite ep-champ__boite--zone">
            <textarea
              id={reasonId}
              rows={2}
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
        {send.failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{send.failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine ep-bouton--danger corps-fort"
          disabled={send.pending}
          onClick={() => void confirm()}
        >
          {`Annuler ${what}`}
        </button>
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={() => {
            setConfirming(false);
          }}
        >
          {`Garder ${what}`}
        </button>
      </footer>
    );
  }
  return (
    <footer className="ecran__pied">
      {r.toReturn && <BoutonRetour title={r.title} codes={r.toReturn} />}
      {canLend && (
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={onLend}
        >
          <HandHelping className="ep-icone" />
          Prêter
        </button>
      )}
      {r.cancellation && (
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={() => {
            setConfirming(true);
          }}
        >
          <RotateCcw className="ep-icone" />
          {`Annuler ${what}…`}
        </button>
      )}
    </footer>
  );
}

/**
 * L'annulation enregistrée : le stock est libéré ; l'email qui part, s'il en part un : à
 * l'adhérent (Q73), ou au responsable du matériel qui avait accepté (Q82), selon l'API.
 */
function AnnulationEnregistree({
  result,
  onDone,
}: {
  result: ReservationCancelled;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const finish = () => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    onDone();
  };
  const { reservation: r, email, emailTo } = result;
  return (
    <div className="ecran">
      <EnTete title="Réservation annulée" onBack={finish} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <RotateCcw className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">Réservation annulée</h2>
          <p className="corps texte-doux sans-marge">
            {`${periodText(r.startOn, r.endOn)} · ${r.title}`}
          </p>
        </div>
        <p className="corps sans-marge">
          Le matériel redevient disponible pour d&apos;autres sorties.
        </p>
        {email && (
          <ApercuEmail
            title={
              emailTo === 'manager' ? 'Email au responsable du matériel' : "Email à l'adhérent"
            }
            email={email}
          />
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
