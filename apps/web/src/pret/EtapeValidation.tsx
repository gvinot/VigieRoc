import type { ScanResponse } from '@app/contracts';
import { endOfLifeBeforeReturn, isIsoDate } from '@app/domain';
import { Hourglass, OctagonX } from 'lucide-react';
import { useId } from 'react';
import { formatCents, formatDate, formatFiscalYear } from '../format';
import type { ChosenBorrower, FiscalInfo } from './brouillon';
import { Codes } from './Codes';

/**
 * OPS-03, étape 3 : le récapitulatif, la date de retour facultative (RM-20) et la validation.
 * Q34 (validé le 29/11) : un retour prévu après la date limite d'un équipement donne un
 * avertissement simple, sans blocage ; la règle est dans packages/domain.
 */
export function EtapeValidation({
  equipment,
  borrower,
  participation,
  fiscal,
  dueOn,
  minDueOn,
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
  pending: boolean;
  failure: string | undefined;
  onDueOnChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const dateId = useId();
  const titleId = useId();
  const year = formatFiscalYear(fiscal.year);
  const warnings = isIsoDate(dueOn)
    ? equipment.flatMap((eq) => {
        const date = endOfLifeBeforeReturn(dueOn, eq.endOfLife);
        return date ? [{ code: eq.code, date }] : [];
      })
    : [];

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
        <div className="ep-champ">
          <label className="ep-champ__libelle legende" htmlFor={dateId}>
            Date de retour (facultative)
          </label>
          <div className="ep-champ__boite">
            <input
              id={dateId}
              type="date"
              value={dueOn}
              min={minDueOn}
              onChange={(e) => {
                onDueOnChange(e.target.value);
              }}
            />
          </div>
        </div>
        {warnings.length > 0 && (
          <div className="ep-message ep-message--attente" role="status" aria-labelledby={titleId}>
            <p id={titleId} className="ep-message__titre corps-fort sans-marge">
              <Hourglass className="ep-icone" />
              Date limite avant le retour
            </p>
            {warnings.map((w) => (
              <p key={w.code} className="corps sans-marge">
                {`${w.code} atteint sa date limite le ${formatDate(w.date)}, avant le retour prévu.`}
              </p>
            ))}
            <p className="corps sans-marge">L&apos;emprunt reste possible.</p>
          </div>
        )}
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
          disabled={pending}
          onClick={onSubmit}
        >
          {pending ? 'Enregistrement…' : "Valider l'emprunt"}
        </button>
      </footer>
    </>
  );
}
