import { OctagonX } from 'lucide-react';
import { COLON } from '../controle/texte';
import { countItems } from './texte';

/** Un équipement refusé par une action du panier, avec la raison donnée par l'API. */
export interface RefusPanier {
  readonly code: string;
  /** La raison, terminée par un point. */
  readonly text: string;
}

/**
 * Décision du 12/12 : une action du panier s'applique un par un ; ce qui est refusé l'est avec sa
 * raison et reste dans le panier ([HYPOTHÈSE H199]).
 */
export function RefusesPanier({ refused }: { refused: readonly RefusPanier[] }) {
  if (refused.length === 0) return null;
  return (
    <div className="ep-message ep-message--stop" role="alert">
      <p className="ep-message__titre corps-fort sans-marge">
        <OctagonX className="ep-icone" />
        {refused.length > 1
          ? `${countItems(refused.length)} refusés, restés dans le panier`
          : `${refused[0]?.code ?? ''} refusé, resté dans le panier`}
      </p>
      <ul className="resultat-groupe corps">
        {refused.map((r) => (
          <li key={r.code}>{`${r.code}${COLON} ${r.text}`}</li>
        ))}
      </ul>
    </div>
  );
}
