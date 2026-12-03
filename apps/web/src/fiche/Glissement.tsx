import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

/** Part de la largeur à parcourir pour changer d'unité, ou distance d'un geste rapide. */
const THRESHOLD_RATIO = 0.25;
const FLICK_MIN_PX = 40;
const FLICK_MAX_MS = 250;
/** En bout de série, le panneau résiste et revient : le glissement s'arrête (OPS-02). */
const RESISTANCE = 4;

interface Gesture {
  readonly x: number;
  readonly y: number;
  readonly time: number;
  axis?: 'x' | 'y';
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * OPS-02 : glisser vers la gauche ouvre l'unité suivante, vers la droite la précédente (Q36).
 * Les fiches voisines sont posées de part et d'autre de la fiche courante et suivent le doigt.
 * Le défilement vertical reste au navigateur. Le parent remonte ce composant à chaque changement
 * d'unité (clé sur le code) : il repart alors au centre.
 */
export function Glissement({
  previous,
  current,
  next,
  onPrevious,
  onNext,
}: {
  previous?: ReactNode;
  current: ReactNode;
  next?: ReactNode;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [settling, setSettling] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const offsetRef = useRef(0);
  const dragged = useRef(false);
  const afterSettle = useRef<(() => void) | undefined>(undefined);

  const move = (value: number) => {
    offsetRef.current = value;
    setOffset(value);
  };

  const settle = (target: number, then?: () => void) => {
    if (reducedMotion() || target === offsetRef.current) {
      move(0);
      then?.();
      return;
    }
    afterSettle.current = then;
    setSettling(true);
    move(target);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (settling) return;
    gesture.current = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    dragged.current = false;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (g.axis === 'x') {
        e.currentTarget.setPointerCapture(e.pointerId);
        // À la souris, le début du geste a pu sélectionner du texte.
        window.getSelection()?.removeAllRanges();
      }
    }
    if (g.axis !== 'x') return;
    dragged.current = true;
    const blocked = (dx > 0 && !onPrevious) || (dx < 0 && !onNext);
    move(blocked ? dx / RESISTANCE : dx);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.axis !== 'x') return;
    const width = e.currentTarget.clientWidth;
    const dx = offsetRef.current;
    const flick = Math.abs(dx) >= FLICK_MIN_PX && e.timeStamp - g.time <= FLICK_MAX_MS;
    const far = Math.abs(dx) >= width * THRESHOLD_RATIO;
    if ((far || flick) && dx < 0 && onNext) settle(-width, onNext);
    else if ((far || flick) && dx > 0 && onPrevious) settle(width, onPrevious);
    else settle(0);
  };

  const onPointerCancel = () => {
    gesture.current = null;
    settle(0);
  };

  return (
    <div
      className={`glissement${offset !== 0 ? ' glissement--en-cours' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={(e) => {
        // Un glissement n'est pas un appui : il ne déclenche pas le bouton sous le doigt.
        if (dragged.current) {
          e.preventDefault();
          e.stopPropagation();
          dragged.current = false;
        }
      }}
    >
      <div
        className={`glissement__piste${settling ? ' glissement__piste--retour' : ''}`}
        style={{ transform: `translateX(${String(offset)}px)` }}
        onTransitionEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          setSettling(false);
          const then = afterSettle.current;
          afterSettle.current = undefined;
          if (then) then();
          else move(0);
        }}
      >
        {previous && (
          <div className="glissement__voisin glissement__voisin--precedent" aria-hidden inert>
            {previous}
          </div>
        )}
        {current}
        {next && (
          <div className="glissement__voisin glissement__voisin--suivant" aria-hidden inert>
            {next}
          </div>
        )}
      </div>
    </div>
  );
}
