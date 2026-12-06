import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * À gauche : Retour sur tout écran qui n'est pas une racine de la barre du bas ; sur les racines
 * (Accueil, Inventaire, Opérations, Plus), la place du futur logo, vide d'ici là (06/12). L'écran
 * doit choisir l'un ou l'autre.
 */
type Gauche =
  | { readonly onBack: () => void; readonly racine?: never }
  | { readonly racine: true; readonly onBack?: never };

/** La barre brune en haut de chaque écran mobile (design system, EnTete, mis à jour le 06/12). */
export function EnTete({
  title,
  isCode = false,
  action,
  ...gauche
}: {
  title: string;
  /** Un code d'équipement s'écrit en style code, un titre d'écran en titre-section. */
  isCode?: boolean;
  /** Au plus une action secondaire, à droite. */
  action?: ReactNode;
} & Gauche) {
  return (
    <header className="ep-entete">
      {gauche.onBack ? (
        <button
          type="button"
          className="ep-entete__bouton"
          aria-label="Retour"
          onClick={gauche.onBack}
        >
          <ChevronLeft className="ep-icone" />
        </button>
      ) : (
        // La place du logo de l'application, une fois son nom choisi (06/12) ; vide d'ici là.
        <span className="entete__logo" aria-hidden="true" />
      )}
      <h1 className={`ep-entete__titre ${isCode ? 'code' : 'titre-section'}`}>{title}</h1>
      {action}
    </header>
  );
}
