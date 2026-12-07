import { LOAN_MODES, type LoanMode } from '@app/domain';
import { NBSP } from '../controle/texte';
import { LOAN_MODE_LABELS } from '../labels';

/**
 * [PROPOSITION du 07/12, à valider ; modifie RM-17 et RM-28] La modalité d'emprunt d'un
 * équipement, à sa création et à « Compléter la fiche » : non empruntable, sorties officielles
 * seulement, sortie perso autorisée, ou « comme le modèle » (vide). Ce que donne « comme le
 * modèle » vient de l'API.
 */
export function ChoixModalite({
  id,
  value,
  modelMode,
  onChange,
}: {
  id: string;
  value: LoanMode | '';
  /** La modalité du modèle, sinon celle de son type ; absente tant qu'aucun modèle n'est choisi. */
  modelMode: LoanMode | undefined;
  onChange: (mode: LoanMode | '') => void;
}) {
  return (
    <div className="ep-champ">
      <label htmlFor={id} className="ep-champ__libelle legende">
        Modalité d&apos;emprunt
      </label>
      <div className="ep-champ__boite">
        <select
          id={id}
          className="corps"
          value={value}
          aria-describedby={`${id}-aide`}
          onChange={(e) => {
            onChange(e.target.value as LoanMode | '');
          }}
        >
          <option value="">
            {modelMode ? `Comme le modèle (${LOAN_MODE_LABELS[modelMode]})` : 'Comme le modèle'}
          </option>
          {LOAN_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {LOAN_MODE_LABELS[mode]}
            </option>
          ))}
        </select>
      </div>
      <p id={`${id}-aide`} className="ep-champ__aide legende sans-marge">
        {`L'équipement, puis le modèle, puis le type${NBSP}: le plus précis l'emporte.`}
      </p>
    </div>
  );
}
