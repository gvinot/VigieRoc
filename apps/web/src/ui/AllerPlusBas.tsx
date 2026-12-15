import { ArrowDown } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Audit du club du 12/12 : une flèche flottante, au-dessus du bouton du pied, qui fait défiler
 * jusqu'à `target` tant que celui-ci est sous le bas de la zone qui défile ; elle disparaît dès
 * qu'il est visible. [HYPOTHÈSE H178] Le bouton porte un texte visible à côté de la flèche, qui est
 * aussi son nom pour un lecteur d'écran ; l'appui fait défiler puis place le focus sur `target`
 * (qui doit avoir `tabIndex={-1}`), puisque le bouton disparaît.
 *
 * À rendre dans un pied `pied--ancre`. Sans IntersectionObserver, la flèche n'apparaît pas.
 */
export function AllerPlusBas({ target, label }: { target: HTMLElement | null; label: string }) {
  const below = useSousLeBas(target);
  if (!below || !target) return null;
  return (
    <button
      type="button"
      className="bouton-flottant bouton-flottant--texte aller-plus-bas"
      onClick={() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus({ preventScroll: true });
      }}
    >
      <ArrowDown className="ep-icone" aria-hidden="true" />
      {label}
    </button>
  );
}

/** `element` est-il sous le bas de la zone qui défile qui le contient ? */
function useSousLeBas(element: HTMLElement | null): boolean {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const root = element.closest<HTMLElement>('.ecran__contenu');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const bottom = entry.rootBounds?.bottom ?? window.innerHeight;
        setBelow(!entry.isIntersecting && entry.boundingClientRect.top >= bottom);
      },
      { root },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return below;
}
