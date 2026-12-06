import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight, History } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { equipmentEventsQuery, useMe } from '../api/queries';
import { LigneEvenement } from './LigneEvenement';

/** Combien d'événements l'anomalie montre ; le reste est dans l'historique complet. */
const DERNIERS = 3;

/**
 * P8, étape 1 : l'anomalie montre l'historique de son équipement ([HYPOTHÈSE H106]) : les trois
 * derniers événements, comme dans l'historique, puis le lien vers l'écran complet.
 */
export function DerniersEvenements({ equipment }: { equipment: { id: string; code: string } }) {
  const titreId = useId();
  const permissions = useMe().data?.permissions ?? [];
  const events = useInfiniteQuery(equipmentEventsQuery(equipment.id, undefined, DERNIERS));
  const items = events.data?.pages[0]?.items;
  return (
    <section className="derniers-evenements" aria-labelledby={titreId}>
      <h3 id={titreId} className="surtitre capitales texte-doux sans-marge">
        Derniers événements
      </h3>
      {events.error ? (
        <p className="corps texte-doux sans-marge" role="status">
          L&apos;historique n&apos;a pas pu être chargé.
        </p>
      ) : !items ? (
        <p className="legende texte-doux sans-marge" role="status">
          Chargement de l&apos;historique…
        </p>
      ) : (
        <ol className="historique" aria-labelledby={titreId}>
          {items.map((e) => (
            <LigneEvenement key={e.id} event={e} code={equipment.code} permissions={permissions} />
          ))}
        </ol>
      )}
      <Link className="lien-action corps-fort" to={`/equipement/${equipment.code}/historique`}>
        <History className="ep-icone" />
        Voir tout l&apos;historique
        <ChevronRight className="ep-icone" />
      </Link>
    </section>
  );
}
