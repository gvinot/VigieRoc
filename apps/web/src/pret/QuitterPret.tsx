import { Feuille } from '../ui/Feuille';
import { Codes } from './Codes';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const NBSP = ' ';

/**
 * Quitter une saisie (validé le 02/12) : dès qu'un équipement est dans le prêt, Retour demande
 * confirmation, puisque les scans seraient perdus.
 */
export function QuitterPret({
  codes,
  onStay,
  onLeave,
}: {
  codes: readonly string[];
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Feuille label="Quitter l'emprunt ?" onClose={onStay}>
      <h2 className="titre-section sans-marge">Quitter l&apos;emprunt ?</h2>
      <div className="feuille__section">
        <p className="corps sans-marge">
          {codes.length === 1 ? (
            <>
              <Codes codes={codes} /> ne sera pas prêté.
            </>
          ) : (
            <>
              Ces équipements ne seront pas prêtés{NBSP}: <Codes codes={codes} separator=", " />.
            </>
          )}
        </p>
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={onStay}
        >
          Continuer l&apos;emprunt
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onLeave}>
          Quitter sans prêter
        </button>
      </div>
    </Feuille>
  );
}
