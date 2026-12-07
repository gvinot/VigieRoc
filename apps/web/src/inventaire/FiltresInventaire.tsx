import { useQuery } from '@tanstack/react-query';
import {
  AVAILABILITIES,
  LABEL_STATES,
  NO_LOCATION,
  EFFECTIVE_SAFETY_STATUSES,
  VERDICT_FILTERS,
  type PlaceColor,
} from '@app/domain';
import { ChevronRight, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useState, type ReactNode } from 'react';
import { NavigationType, useBlocker } from 'react-router';
import {
  equipmentCountQuery,
  onLoanBorrowersQuery,
  useEquipmentTypes,
  useMe,
  useSites,
} from '../api/queries';
import { formatCount } from '../accueil/texte';
import { AVAILABILITY_LABELS, EFFECTIVE_SAFETY_STATUS_LABELS } from '../labels';
import { Feuille } from '../ui/Feuille';
import { Lieu } from '../ui/Lieu';
import {
  DEADLINES,
  LABEL_FILTER_LABELS,
  NO_LOCATION_LABEL,
  VERDICT_FILTER_LABELS,
  clearedFilters,
  deadlinesOf,
  listParams,
  locationGroups,
  toggleDeadline,
  toggleSite,
  toggleValue,
  withoutFilter,
  type InventoryFilters,
  type ListKey,
} from './filtres';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr');

/**
 * Un groupe de puces. Un appui coche la puce, un second la décoche ; le groupe décide si une puce
 * cochée remplace les autres. Un groupe `repliable` s'ouvre fermé (le Type, demande du club du
 * 06/12, [HYPOTHÈSE H122]) : son titre l'ouvre, et dit combien de puces sont cochées.
 */
function Groupe<T extends string>({
  label,
  options,
  selected,
  onToggle,
  repliable = false,
}: {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  repliable?: boolean;
}) {
  const id = useId();
  const listId = useId();
  const [open, setOpen] = useState(!repliable);
  const checked = options.filter((o) => selected.includes(o.value)).length;
  return (
    <div className="feuille__section" role="group" aria-labelledby={id}>
      {repliable ? (
        <button
          type="button"
          className="ligne-bouton groupe-repliable"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span id={id} className="legende texte-doux">
            {label}
          </span>
          {!open && checked > 0 && (
            <span className="legende groupe-repliable__nombre">
              {checked === 1 ? '1 coché' : `${String(checked)} cochés`}
            </span>
          )}
          <ChevronRight className="ep-icone" aria-hidden="true" />
        </button>
      ) : (
        <p id={id} className="legende texte-doux sans-marge">
          {label}
        </p>
      )}
      <div className="ep-puces" id={listId} hidden={!open}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="ep-puce"
            aria-pressed={selected.includes(o.value)}
            onClick={() => {
              onToggle(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Le groupe Emplacement (demande du 06/12, H100) : les emplacements sous le nom de leur site, puis
 * « Sans emplacement ». Les sites choisis seulement, s'il y en a.
 */
function GroupeEmplacements({
  sites,
  selected,
  onToggle,
}: {
  sites: readonly {
    id: string;
    name: string;
    color?: PlaceColor | undefined;
    locations: readonly { id: string; name: string; color?: PlaceColor | undefined }[];
  }[];
  selected: readonly string[];
  onToggle: (value: string) => void;
}) {
  const id = useId();
  const puce = (value: string, label: ReactNode) => (
    <button
      key={value}
      type="button"
      className="ep-puce"
      aria-pressed={selected.includes(value)}
      onClick={() => {
        onToggle(value);
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="feuille__section" role="group" aria-labelledby={id}>
      <p id={id} className="legende texte-doux sans-marge">
        Emplacement
      </p>
      {sites.map((site) => (
        <div key={site.id} role="group" aria-label={`Emplacements de ${site.name}`}>
          <p className="mini texte-doux sans-marge">
            <Lieu color={site.color}>{site.name}</Lieu>
          </p>
          <div className="ep-puces">
            {site.locations.map((l) => puce(l.id, <Lieu color={l.color}>{l.name}</Lieu>))}
          </div>
        </div>
      ))}
      <div className="ep-puces">{puce(NO_LOCATION, NO_LOCATION_LABEL)}</div>
    </div>
  );
}

/**
 * INV-01 · Filtres de l'inventaire, d'après InventaireFiltresMobile. Les choix restent en brouillon
 * jusqu'à « Voir N équipements », dont le nombre vient de l'API. Depuis le 06/12 (H101), chaque
 * groupe prend plusieurs valeurs, sauf Verdict, dont les valeurs s'emboîtent ; un appui coche, un
 * second décoche. Emplacement suit Site (H100), Étiquette vient en dernier (H105). « Effacer » retire tous les
 * filtres, sauf la recherche et le tri. Le tri ne s'y choisit plus : il s'ouvre par son icône, à
 * droite du nombre d'équipements (demande du club du 05/12, H92) ; la feuille le garde tel quel.
 *
 * Seule la liste des filtres défile : l'en-tête et « Voir N équipements » restent visibles. La
 * croix, Échap, un appui sur le voile ou le geste retour du téléphone ferment la feuille sans rien
 * appliquer ; le geste retour ne quitte pas l'inventaire.
 */
export function FiltresInventaire({
  filters,
  onApply,
  onClose,
}: {
  filters: InventoryFilters;
  onApply: (filters: InventoryFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<InventoryFilters>(filters);
  const types = [...(useEquipmentTypes().data ?? [])].sort(byName);
  const sites = [...(useSites().data ?? [])].sort(byName);
  const count = useQuery(equipmentCountQuery(listParams(draft))).data;
  // Demande du club du 05/12 : le groupe Emprunteur n'apparaît qu'avec l'accès aux emprunteurs
  // (section 7), et ne propose que ceux qui ont un emprunt en cours (minimisation, phase D).
  const canReadBorrowers = useMe().data?.permissions.includes('borrower.read') ?? false;
  const borrowers =
    useQuery({ ...onLoanBorrowersQuery(), enabled: canReadBorrowers }).data?.items ?? [];
  const titleId = useId();

  // Le geste retour (ou le bouton du navigateur) est retenu : il ferme la feuille, et l'adresse
  // reste celle de l'inventaire.
  const blocker = useBlocker(({ historyAction }) => historyAction === NavigationType.Pop);
  const closeOnBack = useEffectEvent(() => {
    blocker.reset?.();
    onClose();
  });
  useEffect(() => {
    if (blocker.state === 'blocked') closeOnBack();
  }, [blocker.state]);

  /** Les groupes à plusieurs valeurs : une puce cochée s'ajoute aux autres (H101). */
  const multiple = (key: ListKey) => ({
    selected: draft[key] ?? [],
    onToggle: (value: string) => {
      setDraft(toggleValue(draft, key, value));
    },
  });

  return (
    <Feuille label="Filtres" onClose={onClose}>
      <div className="feuille__tete">
        <h2 id={titleId} className="titre-section sans-marge">
          Filtres
        </h2>
        <button
          type="button"
          className="lien-action corps-fort"
          onClick={() => {
            setDraft(clearedFilters(draft));
          }}
        >
          Effacer
        </button>
        <button type="button" className="feuille__fermer" aria-label="Fermer" onClick={onClose}>
          <X className="ep-icone" aria-hidden="true" />
        </button>
      </div>
      <div className="feuille__defilement">
        <Groupe
          label="Type"
          repliable
          options={types.map((t) => ({ value: t.id, label: t.name }))}
          {...multiple('typeId')}
        />
        <Groupe
          label="Site"
          options={sites.map((s) => ({
            value: s.id,
            label: <Lieu color={s.color}>{s.name}</Lieu>,
          }))}
          selected={draft.siteId ?? []}
          onToggle={(v) => {
            setDraft(toggleSite(draft, v, sites));
          }}
        />
        <GroupeEmplacements sites={locationGroups(sites, draft)} {...multiple('locationId')} />
        <Groupe
          label="Échéances"
          options={DEADLINES.map((d) => ({ value: d.key, label: d.label }))}
          selected={deadlinesOf(draft)}
          onToggle={(v) => {
            setDraft(toggleDeadline(draft, v));
          }}
        />
        <Groupe
          label="Verdict"
          options={VERDICT_FILTERS.map((v) => ({ value: v, label: VERDICT_FILTER_LABELS[v] }))}
          selected={draft.verdictFilter ? [draft.verdictFilter] : []}
          onToggle={(v) => {
            // Un seul choix : ses valeurs s'emboîtent (H33).
            setDraft(
              draft.verdictFilter === v
                ? withoutFilter(draft, 'verdictFilter')
                : { ...draft, verdictFilter: v },
            );
          }}
        />
        <Groupe
          label="Statut de sécurité"
          // Le statut effectif (validé le 07/12) : « Non autorisé », calculé, entre les autres.
          options={EFFECTIVE_SAFETY_STATUSES.map((s) => ({
            value: s,
            label: EFFECTIVE_SAFETY_STATUS_LABELS[s],
          }))}
          {...multiple('safetyStatus')}
        />
        <Groupe
          label="Disponibilité"
          options={AVAILABILITIES.map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))}
          {...multiple('availability')}
        />
        {canReadBorrowers && borrowers.length > 0 && (
          <Groupe
            label="Emprunteur"
            options={borrowers.map((b) => ({ value: b.id, label: `${b.firstName} ${b.lastName}` }))}
            {...multiple('borrowerId')}
          />
        )}
        <Groupe
          label="Étiquette"
          options={LABEL_STATES.map((l) => ({ value: l, label: LABEL_FILTER_LABELS[l] }))}
          {...multiple('label')}
        />
      </div>
      <button
        type="button"
        className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
        onClick={() => {
          onApply(draft);
        }}
      >
        {count === undefined
          ? 'Voir les équipements'
          : `Voir ${formatCount(count)} équipement${count > 1 ? 's' : ''}`}
      </button>
    </Feuille>
  );
}
