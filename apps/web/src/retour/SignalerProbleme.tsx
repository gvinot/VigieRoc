import type { ReturnItem, ReturnProblem } from '@app/contracts';
import { Feuille } from '../ui/Feuille';
import { FormulaireProbleme } from '../ui/FormulaireProbleme';
import type { PhotoPrise } from '../ui/Photos';

/**
 * OPS-08 · Signaler un problème pendant le retour (P6, étape 2), dans une feuille (maquette
 * RetourProbleme). Le signalement part avec le retour, à la validation (H14), avec ses photos,
 * jointes à l'anomalie. Le formulaire est celui du signalement depuis la fiche.
 */
export function SignalerProbleme({
  item,
  initial,
  initialPhotos,
  onSave,
  onRemove,
  onClose,
}: {
  item: Pick<ReturnItem, 'code' | 'modelName'>;
  /** Le problème déjà signalé sur cette ligne, à modifier. */
  initial?: ReturnProblem | undefined;
  /** Les photos déjà prises pour ce signalement, avec leur vignette. */
  initialPhotos?: readonly PhotoPrise[] | undefined;
  onSave: (problem: ReturnProblem, photos: readonly PhotoPrise[]) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <Feuille label={`Problème sur ${item.code}`} onClose={onClose}>
      <div>
        <h2 className="titre-section sans-marge">Problème sur {item.code}</h2>
        <p className="legende texte-doux sans-marge">{item.modelName}</p>
      </div>
      <FormulaireProbleme
        className="feuille__section"
        initial={initial}
        initialPhotos={initialPhotos}
        onSave={onSave}
      >
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={initial ? onRemove : onClose}
        >
          {initial ? 'Retirer le signalement' : 'Annuler'}
        </button>
      </FormulaireProbleme>
    </Feuille>
  );
}
