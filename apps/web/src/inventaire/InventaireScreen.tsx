import { NO_LOCATION } from '@app/domain';
import { NomInterne } from '../ui/NomInterne';
import type { EquipmentSummary } from '@app/contracts';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Backpack,
  ClipboardCheck,
  ListChecks,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { newIdempotencyKey } from '../api/client';
import {
  addToBasket,
  basketQuery,
  equipmentListQuery,
  onLoanBorrowersQuery,
  useEquipmentTypes,
  useMe,
  useSites,
} from '../api/queries';
import { controleHref } from '../controle/FileControles';
import type { ControleSerie } from '../controle/serie';
import { etiquettesHref } from '../etiquettes/EtiquettesScreen';
import type { FicheState } from '../fiche/FicheRapideScreen';
import { FAMILY_ICON } from '../fiche/Verdict';
import { VERDICT_FAMILIES } from '../fiche/verdictText';
import { VERDICT_LABELS } from '../labels';
import { countItems } from '../panier/texte';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { EnTeteSelection } from '../ui/EnTeteSelection';
import { Lieu } from '../ui/Lieu';
import { useAppuiLong } from '../ui/useAppuiLong';
import { FiltresInventaire } from './FiltresInventaire';
import { TriInventaire } from './TriInventaire';
import { QuantitesReservees } from './QuantitesReservees';
import {
  activeFilters,
  countText,
  listParams,
  placeText,
  readFilters,
  referenceNames,
  sortButtonLabel,
  withGroupHeadings,
  withSort,
  writeFilters,
  type ActiveFilter,
  type InventoryFilters,
} from './filtres';

export const NOUVEL_EQUIPEMENT_HREF = '/inventaire/nouveau';

/** Le verdict réduit à son icône ; son libellé est lu par les lecteurs d'écran (maquettes, 03/12). */
export function VerdictIcone({ item }: { item: EquipmentSummary }) {
  const family = VERDICT_FAMILIES[item.verdict.title];
  const Icon = FAMILY_ICON[family];
  return (
    <span
      className={`verdict-disque verdict-disque--${family}`}
      role="img"
      aria-label={VERDICT_LABELS[item.verdict.title]}
    >
      <Icon className="ep-icone" aria-hidden="true" />
    </span>
  );
}

/**
 * Les deux lignes : l'identifiant et le modèle, puis le lieu. [VALIDÉ le 16/12, Q97] Le nom
 * interne, quand il existe, s'ajoute sous le modèle.
 */
function Textes({ item, filters }: { item: EquipmentSummary; filters: InventoryFilters }) {
  return (
    <span className="ep-ligne__textes">
      <span className="ligne-inventaire__tete">
        <span className="ep-ligne__code">{item.code}</span>{' '}
        <span className="corps-fort">{item.modelName}</span>
      </span>
      <NomInterne name={item.internalName} />
      <Lieu color={item.placeColor} className="legende texte-doux">
        {placeText(item, filters)}
      </Lieu>
    </span>
  );
}

/**
 * INV-01 · Inventaire sur téléphone, d'après InventaireMobile, InventaireFiltresMobile et
 * InventaireSelectionMobile : la liste resserrée de l'API, deux lignes par équipement, le verdict
 * réduit à son icône. Les filtres vivent dans l'adresse. Une action sans permission n'apparaît pas
 * (phase B, section 2) : le + demande equipment.write. La sélection propose « Contrôler » (P7)
 * avec inspection.record et « Imprimer les étiquettes » (INV-07) avec label.print (Q93, réponse
 * du club du 18/12) ; elle n'apparaît qu'avec l'une des deux. Les autres actions attendent leurs
 * parcours.
 *
 * Décision du 12/12 (« Panier ») : la sélection propose aussi « Ajouter au panier », pour qui a
 * au moins une action groupée (`basketActions`, H197) ; elle apparaît alors aussi avec ce seul
 * droit. « Contrôler N » ouvre la file des cochés, une fiche après l'autre (H30).
 *
 * Décisions de Guillaume du 16/12 : le panier s'appelle « Sac » à l'écran ; un appui long sur une
 * ligne ouvre la sélection, cette ligne cochée (`useAppuiLong`) ; le bouton de sélection reste.
 */
export function InventaireScreen() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const location = useLocation();
  const navigate = useNavigate();
  const me = useMe().data;
  const canCreate = me?.permissions.includes('equipment.write') ?? false;
  const canInspect = me?.permissions.includes('inspection.record') ?? false;
  const canBasket = (me?.basketActions.length ?? 0) > 0;
  const canPrint = me?.permissions.includes('label.print') ?? false;
  const canSelect = canInspect || canPrint || canBasket;
  const queryClient = useQueryClient();
  /** Ce que le dernier « Ajouter au panier » a donné, ou pourquoi il a échoué. */
  const [basketNote, setBasketNote] = useState<{ text: string; failed: boolean }>();
  const types = useEquipmentTypes().data ?? [];
  const sites = useSites().data ?? [];
  // Le nom de l'emprunteur filtré, pour sa puce (borrower.read).
  const borrowers =
    useQuery({
      ...onLoanBorrowersQuery(),
      enabled:
        filters.borrowerId !== undefined && (me?.permissions.includes('borrower.read') ?? false),
    }).data?.items ?? [];

  const list = useInfiniteQuery(equipmentListQuery(listParams(filters)));
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.total;

  const [search, setSearch] = useState(filters.q ?? '');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  /** La sélection, dans l'ordre de la liste ; un équipement sorti de la liste n'y est plus. */
  const chosen = items.filter((i) => selected.has(i.code));

  const apply = (next: InventoryFilters) => {
    setParams(writeFilters(next), { replace: true });
  };
  const chips = activeFilters(filters, referenceNames(types, sites, borrowers));
  /** La couleur d'une puce de lieu (H39) : celle du site ou de l'emplacement retiré. */
  const chipColor = (chip: ActiveFilter) => {
    if (chip.group === 'siteId') return { color: sites.find((s) => s.id === chip.value)?.color };
    if (chip.group === 'locationId' && chip.value !== NO_LOCATION) {
      const location = sites.flatMap((s) => s.locations).find((l) => l.id === chip.value);
      return { color: location?.color };
    }
    return undefined;
  };

  const toggle = (code: string) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelected(next);
  };
  const quitSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const addSelection = async () => {
    try {
      const answer = await addToBasket(
        chosen.map((i) => i.code),
        newIdempotencyKey(),
      );
      queryClient.setQueryData(basketQuery().queryKey, answer.basket);
      const n = answer.added.length;
      setBasketNote({
        text: n === 0 ? 'Déjà dans le sac.' : `${countItems(n)} ajouté${n > 1 ? 's' : ''} au sac.`,
        failed: false,
      });
      quitSelection();
    } catch {
      setBasketNote({
        text: "Le sac n'a pas pu être mis à jour. Réessayez dans un instant.",
        failed: true,
      });
    }
  };
  // Décision du 16/12 : un appui long sur une ligne ouvre la sélection, cette ligne cochée.
  const appui = useAppuiLong((code) => {
    setBasketNote(undefined);
    setSelected(new Set([code]));
    setSelecting(true);
  });
  const inspect = () => {
    const [first] = chosen;
    if (!first) return;
    const series: ControleSerie = {
      codes: chosen.map((i) => i.code),
      returnTo: `${location.pathname}${location.search}`,
    };
    void navigate(controleHref(first.code), { state: { access: 'search', series } });
  };

  const header = selecting ? (
    <EnTeteSelection
      count={chosen.length}
      total={items.length}
      onQuit={quitSelection}
      onToggleAll={(all) => {
        setSelected(all ? new Set(items.map((i) => i.code)) : new Set());
      }}
    />
  ) : (
    <EnTete
      title="Inventaire"
      racine
      {...(canSelect
        ? {
            action: (
              <button
                type="button"
                className="ep-entete__bouton"
                aria-label="Sélectionner"
                onClick={() => {
                  setBasketNote(undefined);
                  setSelecting(true);
                }}
              >
                <ListChecks className="ep-icone" />
              </button>
            ),
          }
        : {})}
    />
  );

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        {basketNote && (
          <p
            className={`corps sans-marge${basketNote.failed ? ' ep-champ--erreur' : ''}`}
            role={basketNote.failed ? 'alert' : 'status'}
          >
            {basketNote.text}
          </p>
        )}
        {!selecting && (
          <div className="recherche">
            <div className="ep-champ__boite">
              <Search className="ep-icone" aria-hidden="true" />
              <input
                type="search"
                aria-label="Identifiant, n° de série ou nom"
                placeholder="Identifiant, n° de série ou nom"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  const q = e.target.value.trim();
                  const next = { ...filters };
                  delete next.q;
                  apply(q ? { ...next, q } : next);
                }}
              />
            </div>
            {/* InventaireMobile (03/12) : un seul bouton, à droite de la recherche, ouvre la feuille. */}
            <button
              type="button"
              className="bouton-filtres"
              aria-haspopup="dialog"
              aria-label={
                chips.length > 0
                  ? `Filtres, ${String(chips.length)} actif${chips.length > 1 ? 's' : ''}`
                  : 'Filtres'
              }
              onClick={() => {
                setSheetOpen(true);
              }}
            >
              <SlidersHorizontal className="ep-icone" aria-hidden="true" />
              {chips.length > 0 && (
                <span className="bouton-filtres__nombre" aria-hidden="true">
                  {chips.length}
                </span>
              )}
            </button>
          </div>
        )}
        {chips.length > 0 && (
          <div className="ep-puces" role="group" aria-label="Filtres en cours">
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className="ep-puce"
                aria-pressed="true"
                aria-label={`Retirer le filtre ${chip.label}`}
                onClick={() => {
                  apply(chip.without);
                }}
              >
                {chipColor(chip) ? (
                  <Lieu color={chipColor(chip)?.color}>{chip.label}</Lieu>
                ) : (
                  chip.label
                )}
                <X className="ep-icone" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        {/* Demande du 06/12 (H111) : filtré sur « Réservé », les quantités réservées d'abord. */}
        {!selecting && filters.availability?.includes('reserved') && (
          <QuantitesReservees
            siteId={filters.siteId}
            categoryId={filters.categoryId}
            typeId={filters.typeId}
          />
        )}

        {list.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              L&apos;inventaire n&apos;a pas pu être chargé. Réessayez dans un instant.
            </p>
          </div>
        ) : total === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement de l&apos;inventaire…
          </p>
        ) : (
          <>
            {/* Demande du club du 05/12 : le tri s'ouvre par l'icône, à droite du nombre (H92). */}
            <div className="compte-tri">
              <p className="legende texte-doux sans-marge" role="status">
                {countText(total, listParams(filters).includeDisposed ?? false, filters.sort)}
              </p>
              {!selecting && (
                <button
                  type="button"
                  className="bouton-tri"
                  aria-haspopup="dialog"
                  aria-label={sortButtonLabel(filters.sort)}
                  onClick={() => {
                    setSortOpen(true);
                  }}
                >
                  <ArrowUpDown className="ep-icone" aria-hidden="true" />
                </button>
              )}
            </div>
            {items.length > 0 && (
              <ul className="liste-groupee" aria-label="Équipements">
                {/* Triée par obsolescence, par sortie ou par emprunteur : l'intitulé du groupe que
                    donne l'API (H93, décision du 12/12). */}
                {withGroupHeadings(items, filters.sort).flatMap(({ item, heading, headingKey }) => [
                  ...(heading
                    ? [
                        <li key={`groupe-${headingKey ?? heading}`} className="ligne-groupe">
                          <span className="surtitre capitales texte-doux">{heading}</span>
                        </li>,
                      ]
                    : []),
                  <li key={item.id}>
                    {selecting ? (
                      <label className="ep-ligne ligne-inventaire">
                        <input
                          type="checkbox"
                          checked={selected.has(item.code)}
                          onChange={() => {
                            toggle(item.code);
                          }}
                        />
                        <Textes item={item} filters={filters} />
                        <VerdictIcone item={item} />
                      </label>
                    ) : (
                      <Link
                        className={`ep-ligne ligne-inventaire${canSelect ? ' appui-long' : ''}`}
                        to={`/fiche/${item.code}`}
                        state={{ access: 'swipe', list: filters } satisfies FicheState}
                        {...(canSelect ? appui(item.code) : {})}
                      >
                        <Textes item={item} filters={filters} />
                        <VerdictIcone item={item} />
                      </Link>
                    )}
                  </li>,
                ])}
              </ul>
            )}
            {list.hasNextPage && (
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Afficher plus
              </button>
            )}
          </>
        )}
      </main>

      {canCreate && !selecting && (
        <Link
          className="bouton-flottant"
          to={NOUVEL_EQUIPEMENT_HREF}
          aria-label="Nouvel équipement"
        >
          <Plus className="ep-icone" />
        </Link>
      )}
      {selecting ? (
        // InventaireSelectionMobile : l'action secondaire à gauche, « Contrôler » en principal.
        <footer className="ecran__pied pied--rangee">
          {canBasket && (
            <button
              type="button"
              className={`ep-bouton ${canInspect || canPrint ? 'corps-fort' : 'ep-bouton--principal bouton'}`}
              disabled={chosen.length === 0}
              onClick={() => void addSelection()}
            >
              <Backpack className="ep-icone" />
              Ajouter au sac
            </button>
          )}
          {canPrint && (
            <button
              type="button"
              className={`ep-bouton ${canInspect ? 'corps-fort' : 'ep-bouton--principal bouton'}`}
              disabled={chosen.length === 0}
              onClick={() => {
                void navigate(etiquettesHref(chosen.map((i) => i.code)));
              }}
            >
              <Printer className="ep-icone" />
              Imprimer les étiquettes
            </button>
          )}
          {canInspect && (
            <button
              type="button"
              className="ep-bouton ep-bouton--principal bouton"
              disabled={chosen.length === 0}
              onClick={inspect}
            >
              <ClipboardCheck className="ep-icone" />
              {chosen.length > 0 ? `Contrôler ${String(chosen.length)}` : 'Contrôler'}
            </button>
          )}
        </footer>
      ) : (
        <BarreNavigation current="inventaire" />
      )}
      {sortOpen && (
        <TriInventaire
          sort={filters.sort ?? 'code'}
          onChoose={(sort) => {
            setSortOpen(false);
            apply(withSort(filters, sort));
          }}
          onClose={() => {
            setSortOpen(false);
          }}
        />
      )}
      {sheetOpen && (
        <FiltresInventaire
          filters={filters}
          onApply={(next) => {
            setSheetOpen(false);
            apply(next);
          }}
          onClose={() => {
            setSheetOpen(false);
          }}
        />
      )}
    </div>
  );
}
