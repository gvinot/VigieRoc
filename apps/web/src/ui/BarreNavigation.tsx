import { ArrowRightLeft, Ellipsis, House, Package, ScanLine } from 'lucide-react';
import { Link, useNavigate } from 'react-router';

export type Rubrique = 'accueil' | 'inventaire' | 'operations' | 'plus';

const RUBRIQUES = {
  accueil: { label: 'Accueil', to: '/accueil', Icon: House },
  inventaire: { label: 'Inventaire', to: '/inventaire', Icon: Package },
  operations: { label: 'Opérations', to: '/operations', Icon: ArrowRightLeft },
  plus: { label: 'Plus', to: '/plus', Icon: Ellipsis },
} as const;

/** La barre du bas : quatre rubriques et, au centre, le bouton Scanner (design system). */
export function BarreNavigation({ current }: { current?: Rubrique }) {
  const navigate = useNavigate();
  const lien = (key: Rubrique) => {
    const { label, to, Icon } = RUBRIQUES[key];
    return (
      <Link
        className="ep-nav__lien mini"
        to={to}
        {...(current === key ? { 'aria-current': 'page' as const } : {})}
      >
        <Icon className="ep-icone" />
        {label}
      </Link>
    );
  };
  return (
    <nav className="ep-nav" aria-label="Navigation principale">
      {lien('accueil')}
      {lien('inventaire')}
      <button
        type="button"
        className="ep-nav__scanner"
        aria-label="Scanner"
        onClick={() => void navigate('/scanner')}
      >
        <ScanLine className="ep-icone" />
      </button>
      {lien('operations')}
      {lien('plus')}
    </nav>
  );
}
