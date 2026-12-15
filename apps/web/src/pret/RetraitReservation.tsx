import { isIsoDate } from '@app/domain';
import { useQuery } from '@tanstack/react-query';
import { loanPreviewQuery } from '../api/queries';
import { Avancement } from '../sortie/commun';

/**
 * Q75 (réponse du club du 12/12) [VALIDÉ le 12/12] · Au retrait d'une réservation perso (P5), le
 * prêté comparé au réservé, type par type : « 2 sur 4 », « 3 prêtés, non réservés ». L'API le
 * compte (`reservationProgress`, `handoverProgress`) ; l'écran l'affiche. Rien ne bloque : on peut
 * prêter moins, ou plus, que la réservation.
 */
export function RetraitReservation({
  equipmentIds,
  dueOn,
  reservationId,
}: {
  equipmentIds: readonly string[];
  dueOn: string;
  reservationId: string;
}) {
  const preview = useQuery({
    ...loanPreviewQuery(equipmentIds, isIsoDate(dueOn) ? dueOn : undefined, reservationId),
    enabled: equipmentIds.length > 0,
  });
  const progress = preview.data?.reservationProgress ?? [];
  if (progress.length === 0) return null;
  return (
    <>
      <Avancement label="Matériel prêté" progress={progress} done="prêtés" />
      <p className="legende texte-doux sans-marge">
        La comparaison ne bloque pas : vous pouvez prêter moins, ou plus, que la réservation.
      </p>
    </>
  );
}
