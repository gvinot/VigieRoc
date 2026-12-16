import type { EquipmentType } from '@app/contracts';
import { NBSP } from '../controle/texte';
import {
  lifespanText,
  yearFields,
  type LifespanCount,
  type LifespanDraft,
  type LifespanErrors,
} from './dureeDeVie';

const COUNTS: readonly (readonly [LifespanCount, string])[] = [
  ['manufacture', 'La fabrication'],
  ['first_use', 'La 1re utilisation'],
  ['both', 'Les deux'],
];

const YEAR_LABELS = {
  manufactureYears: 'Années depuis la fabrication',
  firstUseYears: 'Années depuis la première utilisation',
} as const;

/**
 * La saisie d'une durée de vie de type, sur la fiche (« Donner une durée de vie », H217) et à la
 * création d'un type EPI (H221) : comme un type existant, ou d'après la notice. [VALIDÉ le 16/12,
 * Q99] La notice compte depuis la fabrication, depuis la première utilisation, ou les deux ; avec
 * les deux, la date limite est la plus proche, et c'est l'API qui la calcule.
 */
export function ChampsDureeDeVie({
  idBase,
  draft,
  errors,
  references,
  onChange,
}: {
  idBase: string;
  draft: LifespanDraft;
  errors: LifespanErrors;
  /** Les types EPI dont l'API donne la durée de vie (`referenceLifespan`). */
  references: readonly EquipmentType[];
  onChange: (next: LifespanDraft, touched: readonly (keyof LifespanErrors)[]) => void;
}) {
  const set = <K extends keyof LifespanDraft>(key: K, value: LifespanDraft[K]) => {
    const touched: (keyof LifespanErrors)[] =
      key === 'likeTypeId' || key === 'manufactureYears' || key === 'firstUseYears'
        ? [key]
        : ['likeTypeId', 'manufactureYears', 'firstUseYears'];
    onChange({ ...draft, [key]: value }, touched);
  };
  const fields = yearFields(draft.count);
  const both = draft.count === 'both';

  return (
    <>
      <div className="ep-selecteur" role="group" aria-label="Origine de la durée de vie">
        <button
          type="button"
          aria-pressed={draft.mode === 'like'}
          onClick={() => {
            set('mode', 'like');
          }}
        >
          Comme un type existant
        </button>
        <button
          type="button"
          aria-pressed={draft.mode === 'notice'}
          onClick={() => {
            set('mode', 'notice');
          }}
        >
          D&apos;après la notice
        </button>
      </div>
      {draft.mode === 'like' ? (
        <div className={`ep-champ${errors.likeTypeId ? ' ep-champ--erreur' : ''}`}>
          <label htmlFor={`${idBase}-type`} className="ep-champ__libelle legende">
            Type
          </label>
          <div className="ep-champ__boite">
            <select
              id={`${idBase}-type`}
              className="corps"
              value={draft.likeTypeId}
              aria-describedby={`${idBase}-type-aide`}
              {...(errors.likeTypeId ? { 'aria-invalid': true } : {})}
              onChange={(e) => {
                set('likeTypeId', e.target.value);
              }}
            >
              <option value="">Choisir un type</option>
              {references.map((t) =>
                t.referenceLifespan ? (
                  <option key={t.id} value={t.id}>
                    {`${t.name} · ${lifespanText(t.referenceLifespan.durations)}`}
                  </option>
                ) : null,
              )}
            </select>
          </div>
          <p id={`${idBase}-type-aide`} className="ep-champ__aide legende sans-marge">
            {errors.likeTypeId ?? 'Parmi les types EPI du club qui ont une durée de vie.'}
          </p>
        </div>
      ) : (
        <>
          <fieldset className="ep-champ champ-groupe">
            <legend className="ep-champ__libelle legende">Durée comptée depuis</legend>
            <div className="ep-selecteur ep-selecteur--compact">
              {COUNTS.map(([count, label]) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={draft.count === count}
                  onClick={() => {
                    set('count', count);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          {fields.map((f) => (
            <div key={f} className={`ep-champ${errors[f] ? ' ep-champ--erreur' : ''}`}>
              <label htmlFor={`${idBase}-${f}`} className="ep-champ__libelle legende">
                {YEAR_LABELS[f]}
              </label>
              <div className="ep-champ__boite">
                <input
                  id={`${idBase}-${f}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft[f]}
                  {...(errors[f]
                    ? { 'aria-invalid': true, 'aria-describedby': `${idBase}-${f}-aide` }
                    : {})}
                  onChange={(e) => {
                    set(f, e.target.value);
                  }}
                />
                <span aria-hidden="true">ans</span>
              </div>
              {errors[f] && (
                <p id={`${idBase}-${f}-aide`} className="ep-champ__aide legende sans-marge">
                  {errors[f]}
                </p>
              )}
            </div>
          ))}
          <p className="legende texte-doux sans-marge">
            {both
              ? `Source${NBSP}: la notice du fabricant. Avant la première utilisation, seule la durée depuis la fabrication compte${NBSP}; ensuite, la date limite est la plus proche des deux.`
              : `Source${NBSP}: la notice du fabricant. Une règle complète (stockage avant usage)${NBSP}: sur ordinateur.`}
          </p>
        </>
      )}
    </>
  );
}
