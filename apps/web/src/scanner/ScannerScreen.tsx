import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { scanQuery, useMe } from '../api/queries';
import { ficheHref, type FicheState } from '../fiche/FicheRapideScreen';
import { BarreNavigation } from '../ui/BarreNavigation';
import { useRetour } from '../ui/retour';
import { ModeScan, RETOUR_HREF } from './ModeScan';
import { VueScan } from './VueScan';

/** La raison d'un code refusé, au scan comme à la saisie. */
export function scanFailureText(error: unknown, typed: boolean): string {
  if (error instanceof ApiError && error.code === 'scan.unknown_code') {
    return `${error.message}. Vérifiez le code sur l'étiquette.`;
  }
  if (error instanceof ApiError && error.code === 'scan.invalid_code') {
    return typed
      ? `${error.message}. Saisissez le code de l'étiquette, par exemple BAU-00142.`
      : "Ce QR n'est pas une étiquette du club.";
  }
  if (error instanceof ApiError && error.code === 'auth.forbidden') {
    return "Votre profil ne permet pas d'ouvrir les fiches.";
  }
  return "La fiche n'a pas pu être chargée. Réessayez dans un instant.";
}

/**
 * OPS-01 : scanner un QR du club, ou saisir le code, pour ouvrir la fiche rapide : le scan simple
 * reste le geste pour ouvrir une fiche. En rafale, le scanner enregistre un retour (P6). Depuis le
 * 07/12, l'application s'ouvre sur l'Accueil ; le scanner reste le bouton central de la barre du
 * bas. Correction du 08/12 ([HYPOTHÈSE H168]) : le sélecteur « Unitaire / En rafale » ne s'affiche
 * qu'avec `loan.write`, puisque « En rafale » ouvre le retour.
 */
export function ScannerScreen() {
  const navigate = useNavigate();
  const me = useMe().data;
  // Demande du 06/12 (H99) : le scanner a Retour ; ouvert directement, il mène à l'Accueil, ou à
  // l'Inventaire pour un adhérent sans autre rôle, dont la barre n'a pas d'Accueil (H168).
  const back = useRetour(me?.memberInterface ? '/inventaire' : undefined);
  const canReturn = me?.permissions.includes('loan.write') === true;
  const queryClient = useQueryClient();

  /** Ouvre la fiche, ou rend la raison du refus. */
  const resolve = async (raw: string, typed: boolean): Promise<string | undefined> => {
    try {
      // Un scan veut l'état de maintenant : pas de réponse en cache.
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      const code = data.equipment.code;
      queryClient.setQueryData(scanQuery(code).queryKey, data);
      const state: FicheState = { access: 'scan' };
      void navigate(ficheHref(code), { state });
      return undefined;
    } catch (error) {
      return scanFailureText(error, typed);
    }
  };

  return (
    <div className="ecran">
      <VueScan
        onBack={back}
        resolve={resolve}
        pendingText="Ouverture de la fiche…"
        failureTitle="Fiche non ouverte"
        submitLabel="Ouvrir la fiche"
        mode={
          canReturn && (
            <ModeScan
              mode="unitaire"
              onChange={() => {
                void navigate(RETOUR_HREF);
              }}
            />
          )
        }
      />
      <BarreNavigation />
    </div>
  );
}
