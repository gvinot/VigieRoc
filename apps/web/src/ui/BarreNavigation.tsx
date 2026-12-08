import {
  ArrowRightLeft,
  CalendarPlus,
  CircleUserRound,
  Ellipsis,
  House,
  Package,
  ScanLine,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useMe } from '../api/queries';

export type Rubrique = 'accueil' | 'inventaire' | 'operations' | 'plus' | 'reserver' | 'compte';

const RUBRIQUES = {
  accueil: { label: 'Accueil', to: '/accueil', Icon: House },
  inventaire: { label: 'Inventaire', to: '/inventaire', Icon: Package },
  operations: { label: 'Opérations', to: '/operations', Icon: ArrowRightLeft },
  plus: { label: 'Plus', to: '/plus', Icon: Ellipsis },
  // Section 11 : la barre de l'adhérent ; `calendar-plus` est l'icône de Réserver (Icônes).
  reserver: { label: 'Réserver', to: '/reserver', Icon: CalendarPlus },
  compte: { label: 'Mon compte', to: '/compte', Icon: CircleUserRound },
} as const;

/**
 * La barre du bas : quatre rubriques et, au centre, le bouton Scanner (design system). Section 11
 * (validée le 07/12, [HYPOTHÈSE H156]) : un adhérent sans autre rôle a quatre entrées, Inventaire,
 * Réserver, Scanner et Mon compte. L'API le dit (`memberInterface`) ; « Plus » s'ouvre alors
 * depuis Mon compte, et l'éclaire. Décision du 08/12 ([HYPOTHÈSE H169]) : sans majorité
 * confirmée, pas d'entrée Réserver (`reserveEntry`) ; la barre a trois entrées.
 */
export function BarreNavigation({ current }: { current?: Rubrique }) {
  const navigate = useNavigate();
  const me = useMe().data;
  const member = me?.memberInterface === true;
  const lien = (key: Rubrique) => {
    const { label, to, Icon } = RUBRIQUES[key];
    const here = current === key || (member && key === 'compte' && current === 'plus');
    return (
      <Link
        className="ep-nav__lien mini"
        to={to}
        {...(here ? { 'aria-current': 'page' as const } : {})}
      >
        <Icon className="ep-icone" />
        {label}
      </Link>
    );
  };
  const scanner = (
    <button
      type="button"
      className="ep-nav__scanner"
      aria-label="Scanner"
      onClick={() => void navigate('/scanner')}
    >
      <ScanLine className="ep-icone" />
    </button>
  );
  if (member) {
    const reserve = me.reserveEntry;
    return (
      <nav
        className={`ep-nav ${reserve ? 'ep-nav--quatre' : 'ep-nav--trois'}`}
        aria-label="Navigation principale"
      >
        {lien('inventaire')}
        {reserve && lien('reserver')}
        {scanner}
        {lien('compte')}
      </nav>
    );
  }
  return (
    <nav className="ep-nav" aria-label="Navigation principale">
      {lien('accueil')}
      {lien('inventaire')}
      {scanner}
      {lien('operations')}
      {lien('plus')}
    </nav>
  );
}
