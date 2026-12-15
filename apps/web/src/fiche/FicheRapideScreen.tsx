import type { NeighborsResponse } from '@app/contracts';
import { ChevronRight, Ellipsis, Info } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { useQuery } from '@tanstack/react-query';
import {
  onLoanBorrowersQuery,
  useEquipmentTypes,
  useMe,
  useListNeighbors,
  useNeighbors,
  useScan,
  useSites,
  type SeriesOptions,
} from '../api/queries';
import {
  listParams,
  listSeriesText,
  referenceNames,
  type InventoryFilters,
} from '../inventaire/filtres';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { FicheContenu } from './FicheContenu';
import { Glissement } from './Glissement';
import { SerieOptions } from './SerieOptions';
import { Voisins, type AccessMode } from './Voisins';

type NeighborRef = NonNullable<NeighborsResponse['next']>;

/**
 * Ce que porte l'historique de navigation : le mode d'accès, les options de la série et, pour une
 * fiche ouverte depuis l'inventaire, ses filtres. Rien n'est mémorisé ailleurs. Sans trace d'un
 * scan (lien direct, page rechargée, inventaire), la fiche est « Non scannée » : par prudence, R22.
 */
export interface FicheState {
  readonly access: AccessMode;
  readonly series?: SeriesOptions;
  /** Ouverte depuis l'inventaire : le glissement suit sa liste filtrée (décision du 04/12). */
  readonly list?: InventoryFilters;
}

function readState(state: unknown): FicheState {
  if (typeof state !== 'object' || state === null) return { access: 'swipe' };
  const s = state as Partial<FicheState>;
  return {
    access: s.access === 'scan' ? 'scan' : 'swipe',
    ...(s.series ? { series: s.series } : {}),
    ...(s.list ? { list: s.list } : {}),
  };
}

/** « Louis Blanc · Placard sortie » : le lieu d'une unité voisine. */
const placeOf = (n: NeighborRef) =>
  n.locationName ? `${n.siteName} · ${n.locationName}` : n.siteName;

export const ficheHref = (code: string) => `/fiche/${code}`;

/**
 * OPS-02 : la fiche rapide, ouverte après un scan, depuis l'inventaire ou par glissement depuis
 * une unité voisine (décision du 04/12). Depuis l'inventaire, le glissement suit la liste filtrée,
 * dans son ordre, tous types confondus, et l'écran montre la place (« 3 sur 12 ») et le filtre.
 * Après un scan, même code de type, par défaut au même emplacement, sinon sur le même site ; les
 * options élargissent aux autres emplacements, puis aux autres sites.
 */
export function FicheRapideScreen() {
  const { code = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = readState(location.state);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const scan = useScan(code);
  const equipment = scan.data?.equipment;
  const list = state.list;
  const series: SeriesOptions = state.series ?? {
    originSiteId: equipment?.siteId ?? '',
    originLocationId: equipment?.locationId,
    includeOtherLocations: false,
    includeOtherSites: false,
    showDisposed: false,
  };
  const byType = useNeighbors(list ? undefined : equipment?.id, series).data;
  const inList = useListNeighbors(
    list ? equipment?.id : undefined,
    list ? listParams(list) : undefined,
  ).data;
  const neighbors = list ? inList : byType;
  const types = useEquipmentTypes().data ?? [];
  const sites = useSites().data ?? [];
  // Les noms des emprunteurs filtrés, pour dire le filtre (borrower.read, demande du 05/12).
  const canReadBorrowers = useMe().data?.permissions.includes('borrower.read') ?? false;
  const borrowers =
    useQuery({
      ...onLoanBorrowersQuery(),
      enabled: list?.borrowerId !== undefined && canReadBorrowers,
    }).data?.items ?? [];

  // Les fiches voisines se chargent d'avance : elles suivent le doigt pendant le glissement.
  const previous = useScan(neighbors?.previous?.code).data;
  const next = useScan(neighbors?.next?.code).data;

  // Fin de la série : s'il reste des unités ailleurs, proposer de continuer, sur le reste du site
  // d'abord, puis sur les autres sites (Q37, 04/12).
  const end = !list && neighbors !== undefined && !neighbors.next;
  const widen: SeriesOptions | undefined = !end
    ? undefined
    : neighbors.otherLocationsAvailable
      ? { ...series, includeOtherLocations: true }
      : neighbors.otherSitesAvailable
        ? { ...series, includeOtherLocations: true, includeOtherSites: true }
        : undefined;
  const beyond = useNeighbors(widen ? equipment?.id : undefined, widen ?? series).data?.next;

  const open = (target: NeighborRef, options: SeriesOptions = series) => {
    const nextState: FicheState = list
      ? { access: 'swipe', list }
      : { access: 'swipe', series: options };
    void navigate(ficheHref(target.code), { replace: true, state: nextState });
  };
  const changeOptions = (options: SeriesOptions) => {
    const nextState: FicheState = { access: state.access, series: options };
    void navigate(location.pathname, { replace: true, state: nextState });
  };
  // Les glissements remplacent la page : le retour quitte la série.
  const back = useRetour();

  const header = (
    <EnTete
      title={equipment?.code ?? code}
      isCode
      onBack={back}
      // [HYPOTHÈSE H203] L'icône Panier sur la fiche, d'où l'on ajoute au panier.
      panier
      action={
        // Depuis l'inventaire, la série est la liste : ses options n'ont pas d'objet.
        !list &&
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

  const shown = scan.data.equipment;
  const banner = widen && (
    <div className="ep-message ep-message--info" role="status">
      <p className="ep-message__titre corps-fort sans-marge">
        <Info className="ep-icone" />
        {widen.includeOtherSites
          ? `Dernière unité du site ${shown.siteName}`
          : `Dernière unité de ${shown.siteName} · ${shown.locationName ?? ''}`}
      </p>
      {beyond && (
        <button
          type="button"
          className="lien-action corps-fort"
          onClick={() => {
            open(beyond, widen);
          }}
        >
          Continuer sur {placeOf(beyond)}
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
      {list && inList?.list && (
        <p className="serie-liste legende">
          {listSeriesText(inList.list, list, referenceNames(types, sites, borrowers))}
        </p>
      )}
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
