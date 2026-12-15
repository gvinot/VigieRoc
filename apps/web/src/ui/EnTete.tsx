import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { BoutonPanier } from '../panier/BoutonPanier';
import { Logo } from './Logo';

/**
 * À gauche : Retour sur tout écran qui n'est pas une racine de la barre du bas ; sur les racines
 * (Accueil, Inventaire, Opérations, Plus), le logo de PeakMat (décision du club du 06/12).
 * L'écran doit choisir l'un ou l'autre.
 */
type Gauche =
  | { readonly onBack: () => void; readonly racine?: never }
  | { readonly racine: true; readonly onBack?: never };

/** La barre brune en haut de chaque écran mobile (design system, EnTete, mis à jour le 06/12). */
export function EnTete({
  title,
  isCode = false,
  action,
  panier,
  ...gauche
}: {
  title: string;
  /** Un code d'équipement s'écrit en style code, un titre d'écran en titre-section. */
  isCode?: boolean;
  /** Au plus une action secondaire, à droite. */
  action?: ReactNode;
  /**
   * Décision du 12/12 : l'icône Panier, à gauche de l'action, quand le panier n'est pas vide. Par
   * défaut sur les écrans racines ([HYPOTHÈSE H203]).
   */
  panier?: boolean;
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
        // Le symbole en on-brun (couleur de la barre), 24 px, nommé « PeakMat ».
        <Logo />
      )}
      <h1 className={`ep-entete__titre ${isCode ? 'code' : 'titre-section'}`}>{title}</h1>
      {(panier ?? gauche.racine === true) && <BoutonPanier />}
      {action}
    </header>
  );
}
