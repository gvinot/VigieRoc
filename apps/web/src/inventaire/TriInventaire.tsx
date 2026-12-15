import type { InventorySort } from '@app/domain';
import { Check, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId } from 'react';
import { NavigationType, useBlocker } from 'react-router';
import { Feuille } from '../ui/Feuille';
import { useMe } from '../api/queries';
import { availableSorts, SORT_LABELS } from './filtres';

/**
 * Le choix du tri de l'inventaire (demande du club du 05/12, [HYPOTHÈSE H92]) : une feuille ouverte
 * par l'icône de tri, à droite du nombre d'équipements. Les quatre tris en puces, le tri actif
 * coché ; un appui choisit le tri et ferme la feuille. Ce n'est pas un filtre : la feuille Filtres
 * ne le propose plus.
 * Décision du 12/12 : Sortie et Emprunteur en plus ; Emprunteur seulement avec `borrower.read`.
 *
 * La croix, Échap, un appui sur le voile ou le geste retour du téléphone ferment la feuille sans
 * changer le tri ; le geste retour ne quitte pas l'inventaire, comme pour les filtres.
 */
export function TriInventaire({
  sort,
  onChoose,
  onClose,
}: {
  sort: InventorySort;
  onChoose: (sort: InventorySort) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const sorts = availableSorts(useMe().data?.permissions ?? []);
  const blocker = useBlocker(({ historyAction }) => historyAction === NavigationType.Pop);
  const closeOnBack = useEffectEvent(() => {
    blocker.reset?.();
    onClose();
  });
  useEffect(() => {
    if (blocker.state === 'blocked') closeOnBack();
  }, [blocker.state]);

  return (
    <Feuille label="Trier par" onClose={onClose}>
      <div className="feuille__tete">
        <h2 id={titleId} className="titre-section sans-marge">
          Trier par
        </h2>
        <button type="button" className="feuille__fermer" aria-label="Fermer" onClick={onClose}>
          <X className="ep-icone" aria-hidden="true" />
        </button>
      </div>
      <div className="ep-puces" role="group" aria-labelledby={titleId}>
        {sorts.map((value) => (
          <button
            key={value}
            type="button"
            className="ep-puce"
            aria-pressed={value === sort}
            onClick={() => {
              onChoose(value);
            }}
          >
            {value === sort && <Check className="ep-icone" aria-hidden="true" />}
            {SORT_LABELS[value]}
          </button>
        ))}
      </div>
    </Feuille>
  );
}
