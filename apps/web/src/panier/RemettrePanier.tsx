import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { basketQuery, outingsQuery, useMe } from '../api/queries';
import { COLON } from '../controle/texte';
import { formatDate } from '../format';
import { PastilleEtat } from '../sortie/commun';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { basketSubset, countItems, PANIER_HREF, type PanierState } from './texte';

/**
 * P4 depuis le panier (décision du 12/12) : « Remettre pour une sortie », la sortie à choisir.
 * [HYPOTHÈSE H204] Les sorties officielles validées qui attendent du matériel : rien encore remis,
 * ou une remise incomplète (H52), comme l'écran de la remise les accepte. Une sortie perso se
 * prête par « Prêter » (P5), qui la propose à l'étape Emprunteur. La sortie choisie ouvre la
 * remise, avec les équipements du panier déjà vérifiés pour elle.
 */
export function RemettrePanier() {
  const navigate = useNavigate();
  const me = useMe().data;
  const allowed = me?.basketActions.includes('hand_over') === true;
  const basket = useQuery({ ...basketQuery(), enabled: allowed });
  // Décision du 16/12 : seulement la sélection du sac, si elle est portée par la navigation.
  const codes = basketSubset(useLocation().state, basket.data?.items.map((i) => i.code) ?? []);
  const outings = useQuery({ ...outingsQuery(), enabled: allowed });
  const titleId = useId();
  const leave = useRetour(PANIER_HREF);
  const candidates = (outings.data?.items ?? []).flatMap((e) =>
    e.kind === 'official' &&
    e.outing.approval !== undefined &&
    (e.outing.handovers.length === 0 || e.outing.shortages.length > 0)
      ? [e.outing]
      : [],
  );

  return (
    <div className="ecran">
      <EnTete title="Remettre pour une sortie" onBack={leave} />
      <main className="ecran__contenu">
        <p className="corps sans-marge">
          {`Les ${countItems(codes.length)} du sac, vérifiés pour la sortie choisie${COLON} un équipement refusé reste dans le sac, avec sa raison.`}
        </p>
        <h2 id={titleId} className="titre-section sans-marge">
          Sortie officielle
        </h2>
        {outings.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              Les sorties n&apos;ont pas pu être chargées. Réessayez dans un instant.
            </p>
          </div>
        ) : !outings.data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement des sorties…
          </p>
        ) : candidates.length === 0 ? (
          <p className="corps sans-marge" role="status">
            Aucune sortie officielle validée n&apos;attend de matériel.
          </p>
        ) : (
          <ul className="liste-lignes" aria-labelledby={titleId}>
            {candidates.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  className="ep-ligne ligne-bouton"
                  disabled={codes.length === 0}
                  onClick={() => {
                    const state: PanierState = { basket: codes };
                    void navigate(`/sorties/${o.id}/remise`, { state });
                  }}
                >
                  <span className="ep-ligne__textes">
                    <span className="ep-ligne__tete">
                      <PastilleEtat state={o.state} />
                    </span>
                    <span className="corps-fort">{o.title}</span>
                    <span className="legende texte-doux">
                      {`Du ${formatDate(o.startOn)} au ${formatDate(o.endOn)} · ${o.leader.displayName}`}
                    </span>
                  </span>
                  <ChevronRight className="ep-icone" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
