import { useQuery } from '@tanstack/react-query';
import { AVAILABILITIES, SAFETY_STATUSES, VERDICT_FILTERS } from '@app/domain';
import { useId, useState } from 'react';
import { equipmentCountQuery, useEquipmentTypes, useSites } from '../api/queries';
import { formatCount } from '../accueil/texte';
import { AVAILABILITY_LABELS, SAFETY_STATUS_LABELS } from '../labels';
import { Feuille } from '../ui/Feuille';
import {
  DEADLINES,
  VERDICT_FILTER_LABELS,
  deadlineOf,
  listParams,
  withDeadline,
  withoutFilter,
  type InventoryFilters,
} from './filtres';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr');

/** Un groupe de puces : une seule valeur ; un second appui sur la puce choisie la retire. */
function Groupe<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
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
            aria-pressed={value === o.value}
            onClick={() => {
              onChange(value === o.value ? undefined : o.value);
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
  const titleId = useId();

  const set = (key: keyof InventoryFilters, value: string | undefined) => {
    setDraft(value === undefined ? withoutFilter(draft, key) : { ...draft, [key]: value });
  };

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
            setDraft(draft.q ? { q: draft.q } : {});
          }}
        >
          Effacer
        </button>
      </div>
      <Groupe
        label="Type"
        options={types.map((t) => ({ value: t.id, label: t.name }))}
        value={draft.typeId}
        onChange={(v) => {
          set('typeId', v);
        }}
      />
      <Groupe
        label="Site"
        options={sites.map((s) => ({ value: s.id, label: s.name }))}
        value={draft.siteId}
        onChange={(v) => {
          set('siteId', v);
        }}
      />
      <Groupe
        label="Échéances"
        options={DEADLINES.map((d) => ({ value: d.key, label: d.label }))}
        value={deadlineOf(draft)}
        onChange={(v) => {
          setDraft(withDeadline(draft, v));
        }}
      />
      <Groupe
        label="Verdict"
        options={VERDICT_FILTERS.map((v) => ({ value: v, label: VERDICT_FILTER_LABELS[v] }))}
        value={draft.verdictFilter}
        onChange={(v) => {
          set('verdictFilter', v);
        }}
      />
      <Groupe
        label="Statut de sécurité"
        options={SAFETY_STATUSES.map((s) => ({ value: s, label: SAFETY_STATUS_LABELS[s] }))}
        value={draft.safetyStatus}
        onChange={(v) => {
          set('safetyStatus', v);
        }}
      />
      <Groupe
        label="Disponibilité"
        options={AVAILABILITIES.map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))}
        value={draft.availability}
        onChange={(v) => {
          set('availability', v);
        }}
      />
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
