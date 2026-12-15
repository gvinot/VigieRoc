import { useQuery } from '@tanstack/react-query';
import { ShoppingBasket } from 'lucide-react';
import { Link } from 'react-router';
import { basketQuery, useMe } from '../api/queries';
import { PastilleNombre } from '../ui/NombreATraiter';
import { basketButtonName, PANIER_HREF } from './texte';

/**
 * Décision du 12/12 (« Panier ») : l'icône Panier de l'en-tête, avec son nombre, visible dès que
 * le panier n'est pas vide. Le nombre vient de l'API ; il fait partie du nom (« Panier, 5
 * équipements »), comme les pastilles de nombre. Sans action groupée, pas de panier (H197).
 * [HYPOTHÈSE H203] Sur les écrans racines (Accueil, Inventaire, Opérations, Plus) et sur la
 * fiche ; pas pendant une saisie, qu'il ferait quitter.
 */
export function BoutonPanier() {
  const me = useMe().data;
  const has = (me?.basketActions.length ?? 0) > 0;
  const count = useQuery({ ...basketQuery(), enabled: has }).data?.items.length ?? 0;
  if (!has || count === 0) return null;
  return (
    <Link
      className="ep-entete__bouton entete__panier"
      to={PANIER_HREF}
      aria-label={basketButtonName(count)}
    >
      <ShoppingBasket className="ep-icone" />
      <PastilleNombre count={count} className="nav__nombre entete__nombre" />
    </Link>
  );
}
