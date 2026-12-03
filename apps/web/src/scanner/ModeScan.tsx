/** Le scan en rafale du prototype : le retour (P6). */
export const RETOUR_HREF = '/retour';

/** Les deux modes du scanner (OPS-01) : un équipement à la fois, ou en rafale. */
export type ScanMode = 'unitaire' | 'rafale';

/**
 * Le choix du mode de scan (design system, Selecteur), sous l'en-tête du scanner. Dans le
 * prototype, le scan en rafale sert le retour (P6), seul parcours en rafale construit.
 */
export function ModeScan({
  mode,
  onChange,
}: {
  mode: ScanMode;
  onChange: (mode: ScanMode) => void;
}) {
  const option = (value: ScanMode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => {
        if (value !== mode) onChange(value);
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="mode-scan">
      <div className="ep-selecteur" role="group" aria-label="Mode de scan">
        {option('unitaire', 'Unitaire')}
        {option('rafale', 'En rafale')}
      </div>
    </div>
  );
}
