/**
 * Une option qui s'active ou se désactive (design system, Interrupteur). Quand une règle impose
 * la valeur, l'interrupteur ne change plus et l'aide en donne la raison.
 */
export function Interrupteur({
  title,
  help,
  checked,
  imposed = false,
  onChange,
}: {
  title: string;
  /** Ce qui se passe quand l'option est activée, ou la raison d'une valeur imposée. */
  help: string;
  checked: boolean;
  imposed?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="ep-interrupteur">
      <div className="ep-interrupteur__textes">
        <p className="corps-fort sans-marge">{title}</p>
        <p className="ep-interrupteur__aide legende sans-marge">{help}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        {...(imposed ? { 'aria-disabled': true } : {})}
        onClick={() => {
          if (!imposed) onChange(!checked);
        }}
      />
    </div>
  );
}
