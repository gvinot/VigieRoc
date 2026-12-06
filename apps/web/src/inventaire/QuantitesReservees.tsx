import type { ReservedQuantityLine } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { reservedQuantitiesQuery } from '../api/queries';
import { formatDate } from '../format';
import { inSentence, sortieHref } from '../sortie/texte';

/** « 10/12 au 11/12/2026 », « 10/12/2026 » pour un jour, l'année deux fois si elle change. */
function periode(startOn: string, endOn: string): string {
  if (startOn === endOn) return formatDate(startOn);
  const start = formatDate(startOn);
  const sameYear = startOn.slice(0, 4) === endOn.slice(0, 4);
  return `${sameYear ? start.slice(0, 5) : start} au ${formatDate(endOn)}`;
}

/** « Sortie falaise, 10/12 au 11/12/2026 · 24 dégaines · Aplemont » (demande du 06/12, H111). */
export const reservedLineText = (l: ReservedQuantityLine): string =>
  `${l.title}, ${periode(l.startOn, l.endOn)} · ${inSentence(l.typeName, l.quantity)} · ${l.siteName}`;

/**
 * Le bloc « Quantités réservées », en haut de l'inventaire filtré sur « Réservé » (demande du
 * 06/12, [VALIDÉ le 06/12], H111) : une ligne par sortie, type et site, sur les 30 prochains
 * jours, au site, à la catégorie et aux types filtrés. Son total est le nombre de la tuile
 * Réservés de l'Accueil. Une réservation porte sur un type, pas sur un modèle (RM-27) : le bloc ne
 * nomme aucune unité. Chaque ligne mène à la fiche de sa sortie (OPS-05, demande du 06/12). L'API
 * calcule tout ; l'écran affiche.
 */
export function QuantitesReservees({
  siteId,
  categoryId,
  typeId,
}: {
  siteId: readonly string[] | undefined;
  categoryId: string | undefined;
  typeId: readonly string[] | undefined;
}) {
  const titleId = useId();
  const reserved = useQuery(reservedQuantitiesQuery({ siteId, categoryId, typeId }));
  const data = reserved.data;
  return (
    <section className="quantites-reservees" aria-labelledby={titleId}>
      <h2 id={titleId} className="titre-carte sans-marge">
        Quantités réservées
      </h2>
      {reserved.error ? (
        <div className="ep-message ep-message--stop" role="alert">
          <p className="corps sans-marge">
            Les quantités réservées n&apos;ont pas pu être chargées. Réessayez dans un instant.
          </p>
        </div>
      ) : !data ? (
        <p className="legende texte-doux sans-marge" role="status">
          Chargement des réservations…
        </p>
      ) : data.items.length === 0 ? (
        <p className="corps texte-doux sans-marge">
          Aucune quantité réservée sur les 30 prochains jours.
        </p>
      ) : (
        <>
          <p className="legende texte-doux sans-marge">
            {`${String(data.total)} sur les 30 prochains jours, par sortie, type et site`}
          </p>
          <ul className="ep-liste quantites-reservees__liste">
            {data.items.map((l) => (
              <li
                key={`${l.outingId ?? l.title}-${l.siteId}-${l.typeId}-${l.startOn}`}
                className="ep-liste__ligne corps"
              >
                {l.outingId ? (
                  <Link className="quantites-reservees__lien" to={sortieHref(l.outingId)}>
                    <span>{reservedLineText(l)}</span>
                    <ChevronRight className="ep-icone" aria-hidden="true" />
                  </Link>
                ) : (
                  reservedLineText(l)
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
