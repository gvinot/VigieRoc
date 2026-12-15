import type { ScanResponse } from '@app/contracts';
import { OctagonX } from 'lucide-react';
import { useId } from 'react';
import { formatCents, formatFiscalYear } from '../format';
import { PrisePhotos, type Photos } from '../ui/Photos';
import type { ChosenBorrower, FiscalInfo } from './brouillon';
import { Codes } from './Codes';
import { DateLimiteAvantRetour, endOfLifeWarnings } from './DateLimiteAvantRetour';
import { LieuRetour, type LieuChoisi } from './LieuRetour';
import { ReservationsPendantPret } from './ReservationsPendantPret';
import { RetraitReservation } from './RetraitReservation';

/**
 * OPS-03, étape 3 : le récapitulatif, la date de retour, obligatoire depuis le 05/12 (RM-20
 * modifiée), le lieu de retour facultatif (05/12) et la validation.
 * Q34 (validé le 29/11) : un retour prévu après la date limite d'un équipement donne un
 * avertissement simple, sans blocage ; la règle est dans packages/domain. Une sortie réservée
 * pendant le prêt aussi ([PROPOSITION] H112), calculée par l'API. P5, étape 5 : la photo
 * du matériel remis (section 9), qui part au stockage dès qu'elle est prise.
 */
export function EtapeValidation({
  equipment,
  borrower,
  participation,
  fiscal,
  dueOn,
  minDueOn,
  dueOnError,
  returnPlace,
  onReturnPlaceChange,
  photos,
  pending,
  failure,
  onDueOnChange,
  onSubmit,
}: {
  equipment: readonly ScanResponse['equipment'][];
  borrower: ChosenBorrower;
  participation: boolean;
  fiscal: FiscalInfo;
  dueOn: string;
  /** H9 : pas de retour avant le jour du prêt. */
  minDueOn: string;
  /** La date manque : dit à la validation, sans appeler l'API. */
  dueOnError: string | undefined;
  returnPlace: LieuChoisi;
  onReturnPlaceChange: (value: LieuChoisi) => void;
  photos: Photos;
  pending: boolean;
  failure: string | undefined;
  onDueOnChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const dateId = useId();
  const dateHelpId = useId();
  const year = formatFiscalYear(fiscal.year);
  const warnings = endOfLifeWarnings(dueOn, equipment);

  return (
    <>
      <main className="ecran__contenu">
        <p className="surtitre capitales texte-doux sans-marge">Étape 3 sur 3 · Valider</p>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Emprunteur</dt>
            <dd className="ep-liste__valeur etiquette">{borrower.name}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Sortie</dt>
            <dd className="ep-liste__valeur etiquette">Perso</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Matériel</dt>
            <dd className="ep-liste__valeur etiquette">
              <Codes codes={equipment.map((eq) => eq.code)} />
            </dd>
          </div>
          {participation ? (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Participation</dt>
              <dd className="ep-liste__valeur etiquette">
                {year} · {formatCents(fiscal.amountCents)}, avec l&apos;emprunt
              </dd>
            </div>
          ) : (
            !borrower.participationRecorded && (
              <div className="ep-liste__ligne">
                <dt className="ep-liste__libelle legende">Participation</dt>
                <dd className="ep-liste__valeur etiquette">Aucune pour {year}</dd>
              </div>
            )
          )}
        </dl>
        {borrower.reservationId && (
          <RetraitReservation
            equipmentIds={equipment.map((eq) => eq.id)}
            dueOn={dueOn}
            reservationId={borrower.reservationId}
          />
        )}
        <div className={`ep-champ${dueOnError ? ' ep-champ--erreur' : ''}`}>
          <label className="ep-champ__libelle legende" htmlFor={dateId}>
            Date de retour
          </label>
          <div className="ep-champ__boite">
            <input
              id={dateId}
              type="date"
              required
              value={dueOn}
              min={minDueOn}
              {...(dueOnError ? { 'aria-invalid': true, 'aria-describedby': dateHelpId } : {})}
              onChange={(e) => {
                onDueOnChange(e.target.value);
              }}
            />
          </div>
          {dueOnError && (
            <p id={dateHelpId} className="ep-champ__aide legende sans-marge">
              {dueOnError}
            </p>
          )}
        </div>
        <DateLimiteAvantRetour warnings={warnings} closing="L'emprunt reste possible." />
        {/* [PROPOSITION] H112 : une sortie réservée pendant le prêt, sans blocage. */}
        <ReservationsPendantPret
          equipmentIds={equipment.map((eq) => eq.id)}
          dueOn={dueOn}
          reservationId={borrower.reservationId}
        />
        <LieuRetour value={returnPlace} onChange={onReturnPlaceChange} />
        <PrisePhotos label="Photographier le matériel remis" photos={photos} />
        {failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              Emprunt non enregistré
            </p>
            <p className="corps sans-marge">{failure}</p>
          </div>
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={pending || photos.sending}
          onClick={onSubmit}
        >
          {pending
            ? 'Enregistrement…'
            : photos.sending
              ? 'Envoi de la photo…'
              : "Valider l'emprunt"}
        </button>
      </footer>
    </>
  );
}
