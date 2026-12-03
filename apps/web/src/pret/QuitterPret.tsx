import { QuitterSaisie } from '../ui/QuitterSaisie';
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
    <QuitterSaisie
      title="Quitter l'emprunt ?"
      stayLabel="Continuer l'emprunt"
      leaveLabel="Quitter sans prêter"
      onStay={onStay}
      onLeave={onLeave}
    >
      {codes.length === 1 ? (
        <>
          <Codes codes={codes} /> ne sera pas prêté.
        </>
      ) : (
        <>
          Ces équipements ne seront pas prêtés{NBSP}: <Codes codes={codes} separator=", " />.
        </>
      )}
    </QuitterSaisie>
  );
}
