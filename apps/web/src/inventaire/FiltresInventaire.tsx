import { useQuery } from '@tanstack/react-query';
import { AVAILABILITIES, INVENTORY_SORTS, SAFETY_STATUSES, VERDICT_FILTERS } from '@app/domain';
import { X } from 'lucide-react';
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
import { AVAILABILITY_LABELS, SAFETY_STATUS_LABELS } from '../labels';
import { Feuille } from '../ui/Feuille';
import { Lieu } from '../ui/Lieu';
import {
  DEADLINES,
  SORT_LABELS,
  VERDICT_FILTER_LABELS,
  clearedFilters,
  deadlinesOf,
  listParams,
  toggleDeadline,
  withSort,
  withoutFilter,
  type InventoryFilters,
} from './filtres';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr');

/**
 * Un groupe de puces. Un appui coche la puce, un second la décoche ; le groupe décide si une puce
 * cochée remplace les autres.
 */
function Groupe<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="feuille__section" role="group" aria-labelledby={id}>
      <p id={id} className="legende texte-doux sans-marge">
        {label}
      </p>
      <div className="ep-puces">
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
 * INV-01 · Filtres de l'inventaire, d'après InventaireFiltresMobile. Les choix restent en brouillon
 * jusqu'à « Voir N équipements », dont le nombre vient de l'API ; « Effacer » retire tous les
 * filtres, sauf la recherche.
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

  /** Les groupes à une seule valeur : la puce cochée remplace l'autre, ou se décoche. */
  const single = <
    K extends
      'typeId' | 'siteId' | 'verdictFilter' | 'safetyStatus' | 'availability' | 'borrowerId',
  >(
    key: K,
  ) => ({
    selected: draft[key] === undefined ? [] : [draft[key]],
    onToggle: (value: string) => {
      setDraft(draft[key] === value ? withoutFilter(draft, key) : { ...draft, [key]: value });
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
        {/* Demande du club du 05/12 : un tri, qui se combine avec les filtres. */}
        <Groupe
          label="Trier par"
          options={INVENTORY_SORTS.map((v) => ({ value: v, label: SORT_LABELS[v] }))}
          selected={[draft.sort ?? 'code']}
          onToggle={(v) => {
            setDraft(withSort(draft, v));
          }}
        />
        <Groupe
          label="Type"
          options={types.map((t) => ({ value: t.id, label: t.name }))}
          {...single('typeId')}
        />
        <Groupe
          label="Site"
          options={sites.map((s) => ({
            value: s.id,
            label: <Lieu color={s.color}>{s.name}</Lieu>,
          }))}
          {...single('siteId')}
        />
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
          {...single('verdictFilter')}
        />
        <Groupe
          label="Statut de sécurité"
          options={SAFETY_STATUSES.map((s) => ({ value: s, label: SAFETY_STATUS_LABELS[s] }))}
          {...single('safetyStatus')}
        />
        <Groupe
          label="Disponibilité"
          options={AVAILABILITIES.map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))}
          {...single('availability')}
        />
        {canReadBorrowers && borrowers.length > 0 && (
          <Groupe
            label="Emprunteur"
            options={borrowers.map((b) => ({ value: b.id, label: `${b.firstName} ${b.lastName}` }))}
            {...single('borrowerId')}
          />
        )}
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
