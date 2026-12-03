import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { inspectionTemplateQuery, scanQuery } from '../api/queries';
import { scanFailureText } from '../scanner/ScannerScreen';
import { VueScan } from '../scanner/VueScan';
import { FILE_HREF, controleHref } from './FileControles';

/**
 * P7, étape 1 : scanner l'équipement à contrôler (OPS-01), depuis la file des contrôles à faire.
 * Un équipement qui ne se contrôle pas est refusé dès le scan, avec la raison donnée par l'API
 * (liste de points absente, Q22 ; composant ; immobilisé…). Rien n'est saisi : pas de confirmation
 * pour sortir.
 */
export function ScanControle() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const resolve = async (raw: string, typed: boolean): Promise<string | undefined> => {
    let code: string;
    let equipmentId: string;
    try {
      // Un scan veut l'état de maintenant : pas de réponse en cache.
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      code = data.equipment.code;
      equipmentId = data.equipment.id;
    } catch (error) {
      return scanFailureText(error, typed);
    }
    try {
      await queryClient.query(inspectionTemplateQuery(equipmentId));
    } catch (error) {
      return error instanceof ApiError
        ? `${error.message}.`
        : "La liste de points n'a pas pu être chargée. Réessayez dans un instant.";
    }
    void navigate(controleHref(code), { replace: true, state: { access: 'scan' } });
    return undefined;
  };

  return (
    <div className="ecran">
      <VueScan
        onBack={() => {
          if (location.key === 'default') void navigate(FILE_HREF);
          else void navigate(-1);
        }}
        resolve={resolve}
        readyText="Visez l'étiquette QR de l'équipement à contrôler."
        pendingText="Ouverture du contrôle…"
        failureTitle="Contrôle impossible"
        submitLabel="Contrôler"
      />
    </div>
  );
}
