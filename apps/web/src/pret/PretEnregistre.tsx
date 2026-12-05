import type { LoanCreated } from '@app/contracts';
import { CircleCheckBig, ScanLine, TriangleAlert, UserRound } from 'lucide-react';
import { useId } from 'react';
import {
  countEquipment,
  formatDate,
  formatDateTime,
  formatFiscalYear,
  formatTime,
  placeLabel,
} from '../format';
import { ApercuEmail } from '../ui/ApercuEmail';
import { Lieu } from '../ui/Lieu';
import { VignettesPhotos, photosText } from '../ui/Photos';
import { Codes } from './Codes';

/**
 * OPS-03 · Emprunt enregistré : le récapitulatif, l'alerte d'une participation manquante, et
 * l'aperçu de l'email renvoyé par l'API. Rien n'est envoyé (phase B, section 9) ; sans adresse,
 * pas d'aperçu.
 */
export function PretEnregistre({
  result,
  borrowerName,
  onNew,
  onDone,
}: {
  result: LoanCreated;
  borrowerName: string;
  onNew: () => void;
  onDone: () => void;
}) {
  const warningId = useId();
  const { loan, participation, warnings, email } = result;
  const recordedAt = result.events[0]?.recordedAt;
  // Un seul avertissement pour l'instant : la participation manquante (RM-18).
  const missing = warnings[0];

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">
            {`${countEquipment(loan.lines.length)} prêté${loan.lines.length > 1 ? 's' : ''} à ${borrowerName}`}
          </h2>
          <p className="corps texte-doux sans-marge">
            {loan.dueOn ? `Retour prévu le ${formatDate(loan.dueOn)}` : 'Sans date de retour'}
          </p>
        </div>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Emprunteur</dt>
            <dd className="ep-liste__valeur etiquette">{borrowerName}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Matériel</dt>
            <dd className="ep-liste__valeur etiquette">
              <Codes codes={loan.lines.map((l) => l.code)} />
            </dd>
          </div>
          {loan.returnPlace && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Lieu de retour</dt>
              <dd className="ep-liste__valeur etiquette">
                <Lieu color={loan.returnPlace.placeColor}>{placeLabel(loan.returnPlace)}</Lieu>
              </dd>
            </div>
          )}
          {participation && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Participation</dt>
              <dd className="ep-liste__valeur etiquette">
                {formatFiscalYear(participation.fiscalYear)} · enregistrée
              </dd>
            </div>
          )}
          {loan.photos.length > 0 && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Photos</dt>
              <dd className="ep-liste__valeur etiquette">
                {photosText(loan.photos.length, "à l'emprunt")}
              </dd>
            </div>
          )}
        </dl>
        <VignettesPhotos photos={loan.photos} label="Photos du matériel remis" />
        {recordedAt && (
          <p className="legende sans-marge trace-ligne">
            <UserRound className="ep-icone" />
            <span>
              <strong>{loan.handedOverBy.displayName}</strong>
              {` · emprunt enregistré le ${formatDateTime(recordedAt)} à ${formatTime(recordedAt)}`}
            </span>
          </p>
        )}
        {missing && (
          <div className="ep-message ep-message--attente" role="status" aria-labelledby={warningId}>
            <p id={warningId} className="ep-message__titre corps-fort sans-marge">
              <TriangleAlert className="ep-icone" />
              Participation non enregistrée
            </p>
            <p className="corps sans-marge">
              {`L'emprunt est noté sans participation pour l'exercice ${formatFiscalYear(missing.fiscalYear)}. Le retour vous le rappellera.`}
            </p>
          </div>
        )}
        {email && <ApercuEmail title="Email à l'emprunteur" email={email} />}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={onNew}
        >
          <ScanLine className="ep-icone" />
          Nouvel emprunt
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onDone}>
          Terminer
        </button>
      </footer>
    </>
  );
}
