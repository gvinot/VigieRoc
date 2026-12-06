import type { NeighborsResponse } from '@app/contracts';
import { ChevronLeft, ChevronRight, Eye, ScanLine } from 'lucide-react';

export type AccessMode = 'scan' | 'swipe';

/**
 * La barre sous l'en-tête (design system, Voisins) : l'unité précédente, le mode d'accès,
 * l'unité suivante. Elle fait la même chose que le glissement, sans geste.
 */
export function Voisins({
  neighbors,
  access,
  onPrevious,
  onNext,
}: {
  /** Absent pendant le chargement. */
  neighbors: NeighborsResponse | undefined;
  access: AccessMode;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const previous = neighbors?.previous;
  const next = neighbors?.next;
  return (
    <div className="ep-voisins">
      {previous ? (
        <button
          type="button"
          className="ep-voisins__lien"
          aria-label={`${previous.code}, unité précédente`}
          onClick={onPrevious}
        >
          <ChevronLeft className="ep-icone" />
          {previous.code}
        </button>
      ) : (
        <button
          type="button"
          className="ep-voisins__lien"
          disabled
          aria-label={neighbors ? 'Premier, première unité de la série' : 'Unité précédente'}
        >
          {neighbors && 'Premier'}
        </button>
      )}
      {access === 'scan' ? (
        <span className="ep-voisins__acces legende">
          <ScanLine className="ep-icone" />
          Scannée
        </span>
      ) : (
        <span className="ep-pastille ep-pastille--info etiquette">
          <Eye className="ep-icone" />
          Non scannée
        </span>
      )}
      {next ? (
        <button
          type="button"
          className="ep-voisins__lien"
          aria-label={`${next.code}, unité suivante`}
          onClick={onNext}
        >
          {next.code}
          <ChevronRight className="ep-icone" />
        </button>
      ) : (
        <button
          type="button"
          className="ep-voisins__lien"
          disabled
          aria-label={neighbors ? 'Dernier, dernière unité de la série' : 'Unité suivante'}
        >
          {neighbors && 'Dernier'}
        </button>
      )}
    </div>
  );
}
