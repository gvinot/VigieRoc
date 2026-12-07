import type { EventDto } from '@app/contracts';
import type { Permission } from '@app/domain';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { formatDateTime } from '../format';
import { EVENT_TYPE_LABELS } from '../labels';
import {
  EVENT_ICONS,
  auteur,
  lienEvenement,
  phrase,
  prochainControle,
  resultatControle,
} from './texte';

/**
 * Une ligne de l'historique, comme la maquette FicheComplete : la date, l'icône du type, le type
 * et son auteur (ou « Automatique »), puis ce qui s'est passé. Un événement annulé par une
 * correction reste affiché, marqué « Annulé » (RM-07). La ligne mène à son contrôle, son anomalie
 * ou sa sortie quand l'écran existe ([HYPOTHÈSE H106]). Un contrôle montre sa prochaine échéance
 * après la date et son résultat après l'auteur (demande du 06/12, H110). Demande du 07/12 : lignes
 * plus serrées, le texte secondaire (la phrase, la prochaine échéance) en légende.
 */
export function LigneEvenement({
  event,
  code,
  permissions,
}: {
  event: EventDto;
  /** Le code de l'équipement, pour l'adresse du contrôle. */
  code: string;
  permissions: readonly Permission[];
}) {
  const Icon = EVENT_ICONS[event.eventType];
  const text = phrase(event);
  const lien = lienEvenement(event, code, permissions);
  const annule = event.correctedByEventId !== undefined;
  const prochain = prochainControle(event);
  const resultat = resultatControle(event);
  return (
    <li className={`historique__ligne${annule ? ' historique__ligne--annulee' : ''}`}>
      <p className="historique__date code sans-marge">
        {formatDateTime(event.occurredAt)}
        {prochain && <span className="legende">{` ${prochain}`}</span>}
      </p>
      <Icon className="ep-icone historique__icone" aria-hidden="true" />
      <div className="historique__texte">
        <p className="sans-marge">
          <span className="corps-fort">{EVENT_TYPE_LABELS[event.eventType]}</span>
          <span className="legende texte-doux">{` · ${auteur(event)}`}</span>
          {resultat && <span className="corps-fort">{` · ${resultat}`}</span>}
        </p>
        {annule && <span className="ep-pastille etiquette historique__annule">Annulé</span>}
        {text && <p className="legende sans-marge">{text}</p>}
        {lien && (
          <Link className="lien-action corps-fort" to={lien.href}>
            {lien.label}
            <ChevronRight className="ep-icone" />
          </Link>
        )}
      </div>
    </li>
  );
}
