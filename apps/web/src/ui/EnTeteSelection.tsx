import { SquareCheckBig, X } from 'lucide-react';

/**
 * L'en-tête d'une sélection multiple (InventaireSelectionMobile) : « Quitter la sélection », le
 * nombre de cochés, « Tout sélectionner », qui décoche tout si tout est coché. Repris par le sac
 * (décision du 16/12).
 */
export function EnTeteSelection({
  count,
  total,
  onQuit,
  onToggleAll,
}: {
  count: number;
  total: number;
  onQuit: () => void;
  onToggleAll: (all: boolean) => void;
}) {
  return (
    <header className="ep-entete">
      <button
        type="button"
        className="ep-entete__bouton"
        aria-label="Quitter la sélection"
        onClick={onQuit}
      >
        <X className="ep-icone" />
      </button>
      <h1 className="ep-entete__titre titre-section">
        {`${String(count)} sélectionné${count > 1 ? 's' : ''}`}
      </h1>
      <button
        type="button"
        className="ep-entete__bouton"
        aria-label="Tout sélectionner"
        onClick={() => {
          onToggleAll(count !== total);
        }}
      >
        <SquareCheckBig className="ep-icone" />
      </button>
    </header>
  );
}
