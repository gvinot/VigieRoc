import type { LoanReservationWarning } from '@app/contracts';
import { isIsoDate } from '@app/domain';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus } from 'lucide-react';
import { useId } from 'react';
import { loanPreviewQuery } from '../api/queries';
import { formatDate } from '../format';
import { inSentence } from '../sortie/texte';

/**
 * « Sortie falaise, le 10/12/2026, réserve 6 baudriers à Aplemont. Prêtables après ce prêt : 4. »
 * Plusieurs sorties se suivent, la plus proche d'abord.
 */
export function reservationWarningText(w: LoanReservationWarning): string {
  const outings = w.outings.map((o) => `${o.title}, le ${formatDate(o.startOn)}`);
  const who =
    outings.length > 1
      ? `${outings.slice(0, -1).join(', ')} et ${outings.at(-1) ?? ''}, réservent`
      : `${outings[0] ?? ''}, réserve`;
  return `${who} ${inSentence(w.typeName, w.reserved)} à ${w.siteName}. Prêtables après ce prêt : ${String(w.loanableAfter)}.`;
}

/**
 * [PROPOSITION de Guillaume du 06/12, H112, à faire confirmer par le club : Q61, Q62] Au prêt
 * perso, un avertissement simple, sans blocage, comme celui de Q34 : la période du prêt, marge du
 * club comprise, chevauche une réservation du même type et du même site, et le prêt ferait passer
 * les unités prêtables sous la quantité réservée. L'API le calcule (`reservationsAtRisk`) ; l'écran
 * l'affiche.
 */
export function ReservationsPendantPret({
  equipmentIds,
  dueOn,
  reservationId,
}: {
  equipmentIds: readonly string[];
  dueOn: string;
  reservationId?: string | undefined;
}) {
  const titleId = useId();
  const preview = useQuery({
    ...loanPreviewQuery(equipmentIds, dueOn, reservationId),
    enabled: equipmentIds.length > 0 && isIsoDate(dueOn),
  });
  const warnings = isIsoDate(dueOn) ? (preview.data?.reservationWarnings ?? []) : [];
  if (warnings.length === 0) return null;
  return (
    <div className="ep-message ep-message--attente" role="status" aria-labelledby={titleId}>
      <p id={titleId} className="ep-message__titre corps-fort sans-marge">
        <CalendarPlus className="ep-icone" />
        Sortie réservée pendant le prêt
      </p>
      {warnings.map((w) => (
        <p key={`${w.siteId}-${w.typeId}`} className="corps sans-marge">
          {reservationWarningText(w)}
        </p>
      ))}
      <p className="corps sans-marge">Le prêt reste possible.</p>
    </div>
  );
}
