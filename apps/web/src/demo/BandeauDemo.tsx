import { Info, TriangleAlert, X } from 'lucide-react';
import { Link } from 'react-router';
import type { DemoNotice } from '../mock/persistence';
import { dismissNotice, useNotices } from './avis';

export const A_PROPOS_HREF = '/demonstration';

const NOTICES: Readonly<
  Record<DemoNotice, { variant: 'info' | 'attente'; title: string; text: string }>
> = {
  replaced: {
    variant: 'info',
    title: 'Démonstration repartie de zéro',
    text: 'Le prototype a changé depuis votre dernière visite : vos saisies ont été remplacées par les données fictives du jour.',
  },
  memory: {
    variant: 'attente',
    title: 'Démonstration non gardée',
    text: "Ce navigateur refuse de garder la démonstration, ou il n'a plus de place. Vos saisies seront perdues au prochain chargement de la page.",
  },
};

/**
 * Phase B, section 9 : « Un bandeau "Démonstration" reste visible en permanence. » Il surmonte
 * chaque écran tant que le frontend parle à l'API simulée, et ouvre « À propos de la
 * démonstration ». Dessous, les avis de la démonstration, une fois chacun.
 */
export function BandeauDemo() {
  const notices = useNotices();
  return (
    <div className="demo">
      <Link
        className="bandeau-demo mini capitales"
        to={A_PROPOS_HREF}
        aria-label="À propos de la démonstration"
      >
        Démonstration
        <Info className="ep-icone" aria-hidden="true" />
      </Link>
      {notices.map((notice) => {
        const { variant, title, text } = NOTICES[notice];
        const Icon = variant === 'info' ? Info : TriangleAlert;
        return (
          <div
            key={notice}
            className={`ep-message ep-message--${variant} demo__avis`}
            role="status"
          >
            <p className="ep-message__titre corps-fort sans-marge">
              <Icon className="ep-icone" aria-hidden="true" />
              {title}
              <button
                type="button"
                className="demo__fermer"
                aria-label="Fermer"
                onClick={() => {
                  dismissNotice(notice);
                }}
              >
                <X className="ep-icone" aria-hidden="true" />
              </button>
            </p>
            <p className="corps sans-marge">{text}</p>
          </div>
        );
      })}
    </div>
  );
}
