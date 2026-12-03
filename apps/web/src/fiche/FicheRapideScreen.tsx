import type { NeighborsResponse } from '@app/contracts';
import { ChevronRight, Ellipsis, Info } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { useNeighbors, useScan, type SeriesOptions } from '../api/queries';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { FicheContenu } from './FicheContenu';
import { Glissement } from './Glissement';
import { SerieOptions } from './SerieOptions';
import { Voisins, type AccessMode } from './Voisins';

type NeighborRef = NonNullable<NeighborsResponse['next']>;

/**
 * Ce que porte l'historique de navigation : le mode d'accès et les options de la série. Ni l'un
 * ni l'autre n'est mémorisé ailleurs. Sans trace d'un scan (lien direct, page rechargée), la
 * fiche est « Non scannée » : par prudence, R22.
 */
export interface FicheState {
  readonly access: AccessMode;
  readonly series?: SeriesOptions;
}

function readState(state: unknown): FicheState {
  if (typeof state !== 'object' || state === null) return { access: 'swipe' };
  const s = state as Partial<FicheState>;
  return {
    access: s.access === 'scan' ? 'scan' : 'swipe',
    ...(s.series ? { series: s.series } : {}),
  };
}

export const ficheHref = (code: string) => `/fiche/${code}`;

/** OPS-02 : la fiche rapide, ouverte après un scan ou par glissement depuis une unité voisine. */
export function FicheRapideScreen() {
  const { code = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = readState(location.state);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const scan = useScan(code);
  const equipment = scan.data?.equipment;
  const series: SeriesOptions = state.series ?? {
    originSiteId: equipment?.siteId ?? '',
    includeOtherSites: false,
    showDisposed: false,
  };
  const neighbors = useNeighbors(equipment?.id, series).data;

  // Les fiches voisines se chargent d'avance : elles suivent le doigt pendant le glissement.
  const previous = useScan(neighbors?.previous?.code).data;
  const next = useScan(neighbors?.next?.code).data;

  // Fin de la série sur le site : s'il reste des unités ailleurs, proposer de continuer (Q37).
  const siteEnd = neighbors !== undefined && !neighbors.next && neighbors.otherSitesAvailable;
  const beyond = useNeighbors(siteEnd ? equipment?.id : undefined, {
    ...series,
    includeOtherSites: true,
  }).data?.next;

  const open = (target: NeighborRef, options: SeriesOptions = series) => {
    const nextState: FicheState = { access: 'swipe', series: options };
    void navigate(ficheHref(target.code), { replace: true, state: nextState });
  };
  const changeOptions = (options: SeriesOptions) => {
    const nextState: FicheState = { access: state.access, series: options };
    void navigate(location.pathname, { replace: true, state: nextState });
  };
  // Les glissements remplacent la page : le retour quitte la série.
  const back = () => {
    if (location.key === 'default') void navigate('/scanner');
    else void navigate(-1);
  };

  const header = (
    <EnTete
      title={equipment?.code ?? code}
      isCode
      onBack={back}
      action={
        equipment && (
          <button
            type="button"
            className="ep-entete__bouton"
            aria-label="Plus d'actions"
            aria-haspopup="dialog"
            onClick={() => {
              setOptionsOpen(true);
            }}
          >
            <Ellipsis className="ep-icone" />
          </button>
        )
      }
    />
  );

  if (!scan.data) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {scan.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="ep-message__titre corps-fort sans-marge">Fiche introuvable</p>
              <p className="corps sans-marge">
                {scan.error instanceof ApiError && scan.error.status === 404
                  ? `${scan.error.message}. Vérifiez le code sur l'étiquette.`
                  : "La fiche n'a pas pu être chargée. Réessayez dans un instant."}
              </p>
            </div>
          ) : (
            <p className="legende texte-doux" role="status">
              Chargement de la fiche…
            </p>
          )}
        </main>
        <BarreNavigation current="inventaire" />
      </div>
    );
  }

  const banner = siteEnd && (
    <div className="ep-message ep-message--info" role="status">
      <p className="ep-message__titre corps-fort sans-marge">
        <Info className="ep-icone" />
        Dernière unité du site {scan.data.equipment.siteName}
      </p>
      {beyond && (
        <button
          type="button"
          className="lien-action corps-fort"
          onClick={() => {
            open(beyond, { ...series, includeOtherSites: true });
          }}
        >
          Continuer sur {beyond.siteName}
          <ChevronRight className="ep-icone" />
        </button>
      )}
    </div>
  );

  const previousRef = neighbors?.previous;
  const nextRef = neighbors?.next;
  const goPrevious = previousRef
    ? () => {
        open(previousRef);
      }
    : undefined;
  const goNext = nextRef
    ? () => {
        open(nextRef);
      }
    : undefined;

  return (
    <div className="ecran">
      {header}
      <Voisins
        neighbors={neighbors}
        access={state.access}
        onPrevious={() => goPrevious?.()}
        onNext={() => goNext?.()}
      />
      <main className="ecran__glissement">
        <Glissement
          key={code}
          current={
            <FicheContenu data={scan.data} afterScan={state.access === 'scan'} banner={banner} />
          }
          {...(previous ? { previous: <FicheContenu data={previous} afterScan={false} /> } : {})}
          {...(next ? { next: <FicheContenu data={next} afterScan={false} /> } : {})}
          {...(goPrevious ? { onPrevious: goPrevious } : {})}
          {...(goNext ? { onNext: goNext } : {})}
        />
      </main>
      <BarreNavigation current="inventaire" />
      {optionsOpen && (
        <SerieOptions
          options={series}
          onChange={changeOptions}
          onClose={() => {
            setOptionsOpen(false);
          }}
        />
      )}
    </div>
  );
}
