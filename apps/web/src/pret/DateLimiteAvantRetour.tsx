import { endOfLifeBeforeReturn, isIsoDate } from '@app/domain';
import { Hourglass } from 'lucide-react';
import { useId } from 'react';
import { formatDate } from '../format';

/** Un équipement dont la date limite tombe avant le retour prévu (Q34). */
export interface DateLimite {
  readonly code: string;
  readonly date: string;
}

/**
 * Q34 (validé le 29/11) : les équipements dont la date limite tombe avant le retour prévu. La
 * règle est dans packages/domain ; rien sans date de retour lisible.
 */
export function endOfLifeWarnings(
  dueOn: string,
  equipment: readonly { code: string; endOfLife: Parameters<typeof endOfLifeBeforeReturn>[1] }[],
): DateLimite[] {
  if (!isIsoDate(dueOn)) return [];
  return equipment.flatMap((eq) => {
    const date = endOfLifeBeforeReturn(dueOn, eq.endOfLife);
    return date ? [{ code: eq.code, date }] : [];
  });
}

/**
 * L'avertissement de Q34 (maquette PretValider) : simple, sans blocage. `closing` dit ce qui
 * reste possible : « L'emprunt reste possible. », « La remise reste possible. »
 */
export function DateLimiteAvantRetour({
  warnings,
  closing,
}: {
  warnings: readonly DateLimite[];
  closing: string;
}) {
  const titleId = useId();
  if (warnings.length === 0) return null;
  return (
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
      <p className="corps sans-marge">{closing}</p>
    </div>
  );
}
