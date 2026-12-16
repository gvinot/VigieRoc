import type { DatePrecision } from '@app/domain';
import { CalendarDays } from 'lucide-react';
import type { ReactNode } from 'react';
import { Champ } from '../sortie/commun';
import { localToday } from '../today';

/** RM-32 : une date se saisit au jour, au mois ou à l'année près. */
export const PRECISIONS: readonly (readonly [DatePrecision, string])[] = [
  ['day', 'Jour'],
  ['month', 'Mois'],
  ['year', 'Année'],
];

/** Une date telle qu'on la tape : sa précision, et le texte du champ à cette précision. */
export interface DateSaisie {
  readonly precision: DatePrecision;
  readonly value: string;
}

/** La date saisie, en ISO : le premier jour du mois ou de l'année quand elle est moins précise. */
export function isoOf({ precision, value }: DateSaisie): string | undefined {
  if (precision === 'day') return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  if (precision === 'month') return /^\d{4}-\d{2}$/.test(value) ? `${value}-01` : undefined;
  return /^\d{4}$/.test(value) ? `${value}-01-01` : undefined;
}

/** Une date enregistrée, remise dans le champ à sa précision ; vide, au mois par défaut. */
export function saisieOf(iso: string | undefined, precision: DatePrecision = 'month'): DateSaisie {
  if (!iso) return { precision, value: '' };
  if (precision === 'day') return { precision, value: iso };
  if (precision === 'month') return { precision, value: iso.slice(0, 7) };
  return { precision, value: iso.slice(0, 4) };
}

/**
 * Une date et sa précision (RM-32), d'après « Compléter la fiche » : le sélecteur Jour, Mois,
 * Année, puis le champ à cette précision. Changer de précision vide le champ.
 */
export function ChampDate({
  id,
  legend,
  saisie,
  error,
  help,
  onChange,
}: {
  id: string;
  legend: string;
  saisie: DateSaisie;
  error?: string | undefined;
  help?: ReactNode;
  onChange: (next: DateSaisie) => void;
}) {
  return (
    <fieldset className="champ-groupe completer__date">
      <legend className="corps-fort">{legend}</legend>
      <div className="ep-selecteur" role="group" aria-label={`Précision, ${legend}`}>
        {PRECISIONS.map(([precision, label]) => (
          <button
            key={precision}
            type="button"
            aria-pressed={saisie.precision === precision}
            onClick={() => {
              onChange({ precision, value: '' });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <Champ
        id={id}
        label={
          saisie.precision === 'day' ? 'Le' : saisie.precision === 'month' ? 'Le mois' : "L'année"
        }
        error={error}
        {...(help ? { help } : {})}
      >
        <div className="ep-champ__boite">
          <CalendarDays className="ep-icone" aria-hidden="true" />
          <input
            id={id}
            type={
              saisie.precision === 'day' ? 'date' : saisie.precision === 'month' ? 'month' : 'text'
            }
            {...(saisie.precision === 'year'
              ? { inputMode: 'numeric' as const, maxLength: 4, placeholder: 'AAAA' }
              : {})}
            max={
              saisie.precision === 'day'
                ? localToday()
                : saisie.precision === 'month'
                  ? localToday().slice(0, 7)
                  : undefined
            }
            autoComplete="off"
            value={saisie.value}
            {...(error || help ? { 'aria-describedby': `${id}-aide` } : {})}
            {...(error ? { 'aria-invalid': true } : {})}
            onChange={(e) => {
              onChange({ precision: saisie.precision, value: e.target.value });
            }}
          />
        </div>
      </Champ>
    </fieldset>
  );
}
