import type { ReactNode } from 'react';
import { Feuille } from './Feuille';

/**
 * Quitter une saisie (validé le 02/12) : dès qu'un scan serait perdu, Retour, le geste retour du
 * téléphone ou un lien demandent confirmation. Le bouton principal fait rester.
 */
export function QuitterSaisie({
  title,
  children,
  stayLabel,
  leaveLabel,
  onStay,
  onLeave,
}: {
  /** « Quitter l'emprunt ? » */
  title: string;
  /** Ce qui serait perdu. */
  children: ReactNode;
  stayLabel: string;
  leaveLabel: string;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Feuille label={title} onClose={onStay}>
      <h2 className="titre-section sans-marge">{title}</h2>
      <div className="feuille__section">
        <p className="corps sans-marge">{children}</p>
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={onStay}
        >
          {stayLabel}
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onLeave}>
          {leaveLabel}
        </button>
      </div>
    </Feuille>
  );
}
