import type { ReturnRecorded } from '@app/contracts';
import { CircleCheckBig, Info, OctagonX, ScanLine, TriangleAlert, UserRound } from 'lucide-react';
import { useId } from 'react';
import { formatDateTime, formatFiscalYear, formatTime } from '../format';
import { ApercuEmail } from '../ui/ApercuEmail';
import { Codes } from '../pret/Codes';
import { countWith, loanReminder } from './texte';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/** « casque » : le type en minuscule dans une phrase. */
const inSentence = (typeName: string) => typeName.charAt(0).toLowerCase() + typeName.slice(1);

/** La description saisie, terminée par un point. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/**
 * OPS-04 · Retour enregistré (P6, étape 4), d'après la maquette : ce qui redevient disponible,
 * les équipements immobilisés par un problème, ce qui manque et reste emprunté, l'alerte d'une
 * participation toujours absente (RM-18) et l'aperçu des emails des manquants. Tout vient de la
 * réponse de l'API.
 */
export function RetourEnregistre({
  result,
  onNew,
  onDone,
}: {
  result: ReturnRecorded;
  onNew: () => void;
  onDone: () => void;
}) {
  const ids = { immobilized: useId(), minor: useId(), missing: useId(), participation: useId() };
  const returned = result.loans.flatMap((l) => l.returned);
  const immobilized = result.anomalies.filter((a) => a.immobilizing);
  const minor = result.anomalies.filter((a) => !a.immobilizing);
  const withMissing = result.loans.filter((l) => l.missing.length > 0);
  const missingCount = withMissing.reduce((n, l) => n + l.missing.length, 0);
  // Maquette : un équipement immobilisé au retour ne compte pas parmi les disponibles.
  const available = returned.length - immobilized.length;
  const nameOf = (borrowerId: string) =>
    result.loans.find((l) => l.borrowerId === borrowerId)?.borrowerName;

  return (
    <>
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">
            {available === 0
              ? 'Aucun équipement de nouveau disponible'
              : `${countWith(available, 'équipement')} de nouveau ${available > 1 ? 'disponibles' : 'disponible'}`}
          </h2>
          <p className="corps texte-doux sans-marge">
            {countWith(returned.length, 'équipement', 'scanné')}
          </p>
        </div>

        {immobilized.length > 0 && (
          <div
            className="ep-message ep-message--stop"
            role="status"
            aria-labelledby={ids.immobilized}
          >
            <p id={ids.immobilized} className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              {countWith(immobilized.length, 'équipement', 'immobilisé')}
            </p>
            {immobilized.map((a) => (
              <p key={a.id} className="corps sans-marge">
                {`${a.code}, ${inSentence(a.typeName)}${COLON} ${sentence(a.description)} Une anomalie est ouverte.`}
              </p>
            ))}
          </div>
        )}

        {minor.length > 0 && (
          <div className="ep-message ep-message--neutre" role="status" aria-labelledby={ids.minor}>
            <p id={ids.minor} className="ep-message__titre corps-fort sans-marge">
              <Info className="ep-icone" />
              {countWith(minor.length, 'anomalie', 'ouverte')}
            </p>
            {minor.map((a) => (
              <p key={a.id} className="corps sans-marge">
                {`${a.code}, ${inSentence(a.typeName)}${COLON} ${sentence(a.description)} L'équipement reste utilisable.`}
              </p>
            ))}
          </div>
        )}

        {missingCount > 0 && (
          <div
            className="ep-message ep-message--neutre"
            role="status"
            aria-labelledby={ids.missing}
          >
            <p id={ids.missing} className="ep-message__titre corps-fort sans-marge">
              <TriangleAlert className="ep-icone" />
              {countWith(missingCount, 'équipement', 'manquant')}
            </p>
            {withMissing.map((l) => (
              <p key={l.loanId} className="corps sans-marge">
                <Codes codes={l.missing.map((m) => m.code)} separator=", " />
                {` ${l.missing.length > 1 ? 'restent empruntés' : 'reste emprunté'}, ${loanReminder(l)}.`}
              </p>
            ))}
          </div>
        )}

        {result.warnings.length > 0 && (
          <div
            className="ep-message ep-message--attente"
            role="status"
            aria-labelledby={ids.participation}
          >
            <p id={ids.participation} className="ep-message__titre corps-fort sans-marge">
              <TriangleAlert className="ep-icone" />
              Participation toujours absente
            </p>
            {result.warnings.map((w) => (
              <p key={`${w.borrowerId}-${String(w.fiscalYear)}`} className="corps sans-marge">
                {`${w.borrowerName ?? "L'emprunteur"} n'a pas de participation pour l'exercice ${formatFiscalYear(w.fiscalYear)}.`}
              </p>
            ))}
          </div>
        )}

        <p className="legende sans-marge trace-ligne">
          <UserRound className="ep-icone" />
          <span>
            <strong>{result.receivedBy.displayName}</strong>
            {` · retour enregistré le ${formatDateTime(result.recordedAt)} à ${formatTime(result.recordedAt)}`}
          </span>
        </p>

        {result.emails.map(({ borrowerId, email }) => (
          <ApercuEmail
            key={borrowerId}
            title={`Email à ${nameOf(borrowerId) ?? "l'emprunteur"}`}
            email={email}
          />
        ))}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={onNew}
        >
          <ScanLine className="ep-icone" />
          Nouveau retour
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onDone}>
          Terminer
        </button>
      </footer>
    </>
  );
}
