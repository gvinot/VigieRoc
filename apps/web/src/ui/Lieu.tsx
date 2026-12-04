import type { PlaceColor } from '@app/domain';
import type { CSSProperties, ReactNode } from 'react';

/** La couleur d'un lieu, prise au jeton `--lieu-*` du design system (H39). */
function colorStyle(color: PlaceColor | undefined): CSSProperties | undefined {
  return color ? ({ '--lieu-couleur': `var(--lieu-${color})` } as CSSProperties) : undefined;
}

/**
 * Le carré seul, pour un champ dont le nom du lieu est déjà écrit à côté (le choix du site à la
 * création). La couleur seule ne dit rien : le carré est caché aux lecteurs d'écran.
 */
export function CarreLieu({ color }: { color: PlaceColor | undefined }) {
  return (
    <span
      className={color ? 'ep-lieu' : 'ep-lieu ep-lieu--sans-couleur'}
      style={colorStyle(color)}
      aria-hidden="true"
    >
      <span className="ep-lieu__carre" />
    </span>
  );
}

/**
 * Composant Lieu : le carré de couleur, puis le nom du lieu. Sans couleur, un carré vide
 * (`ep-lieu--sans-couleur`), comme un équipement « sur l'ensemble des sites ».
 */
export function Lieu({
  color,
  className,
  children,
}: {
  color: PlaceColor | undefined;
  className?: string;
  children: ReactNode;
}) {
  const classes = ['ep-lieu', color ? undefined : 'ep-lieu--sans-couleur', className];
  return (
    <span className={classes.filter(Boolean).join(' ')} style={colorStyle(color)}>
      <span className="ep-lieu__carre" aria-hidden="true" />
      {children}
    </span>
  );
}
