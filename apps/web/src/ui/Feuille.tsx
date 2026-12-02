import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';

/**
 * Un panneau qui monte du bas sur un voile (design system, Feuille). Le focus entre dans la
 * feuille à l'ouverture et revient au bouton d'origine à la fermeture ; Échap la ferme, un appui
 * sur le voile aussi.
 */
export function Feuille({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const sheet = ref.current;
    const first = sheet?.querySelector<HTMLElement>(
      'input, textarea, select, button:not([disabled]), [href]',
    );
    (first ?? sheet)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      origin?.focus();
    };
  }, []);

  return (
    <div
      className="ep-voile"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className="ep-feuille"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        <span className="ep-feuille__poignee" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
