/** Une option qui s'active ou se désactive (design system, Interrupteur). */
export function Interrupteur({
  title,
  help,
  checked,
  onChange,
}: {
  title: string;
  /** Ce qui se passe quand l'option est activée. */
  help: string;
  checked: boolean;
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
        onClick={() => {
          onChange(!checked);
        }}
      />
    </div>
  );
}
