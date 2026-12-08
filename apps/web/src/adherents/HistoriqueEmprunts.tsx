import type { BorrowerLoan } from '@app/contracts';
import { formatDate } from '../format';

/** Le type de sortie d'un emprunt, comme la pastille de l'onglet Sorties (décision du 08/12). */
const KIND_LABELS: Readonly<Record<BorrowerLoan['kind'], string>> = {
  official_outing: 'Officielle',
  personal: 'Perso',
};

/**
 * Les dates d'un emprunt : « Emprunté le 01/12/2026 · retour prévu le 12/12/2026 » tant qu'il est
 * en cours, « Emprunté le 01/12/2026 · rendu le 05/12/2026 » ensuite.
 */
export function loanDatesText(
  l: Pick<BorrowerLoan, 'status' | 'loanedOn' | 'dueOn' | 'returnedOn'>,
): string {
  const loaned = `Emprunté le ${formatDate(l.loanedOn)}`;
  if (l.status === 'closed' && l.returnedOn)
    return `${loaned} · rendu le ${formatDate(l.returnedOn)}`;
  return l.dueOn ? `${loaned} · retour prévu le ${formatDate(l.dueOn)}` : loaned;
}

/**
 * L'historique d'emprunt d'un emprunteur (décision du 08/12, [VALIDÉ le 08/12], [HYPOTHÈSE
 * H172]) : ses emprunts en cours et passés, le plus récent d'abord, tels que l'API les donne, avec
 * la date d'emprunt, la date de retour, le matériel et le type de sortie. Dans Mon compte, et sur
 * la fiche de l'emprunteur pour qui a `borrower.read`.
 */
export function HistoriqueEmprunts({
  loans,
  label,
}: {
  loans: readonly BorrowerLoan[];
  /** Le nom de la liste : « Mes emprunts », « Historique d'emprunt ». */
  label: string;
}) {
  if (loans.length === 0) return <p className="corps texte-doux sans-marge">Aucun emprunt.</p>;
  return (
    <ul className="liste-lignes" aria-label={label}>
      {loans.map((l) => (
        <li key={l.loanId} className="ep-ligne">
          <span className="ep-ligne__textes">
            <span className="ep-ligne__tete">
              <span className="ep-pastille etiquette">{KIND_LABELS[l.kind]}</span>
              {l.status === 'open' && <span className="ep-pastille etiquette">En cours</span>}
            </span>
            <span className="corps-fort">
              {l.items.map((i) => `${i.typeName} ${i.code}`).join(', ')}
            </span>
            <span className="legende texte-doux">{loanDatesText(l)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
