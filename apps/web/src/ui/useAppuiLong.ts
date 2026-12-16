import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from 'react';

/** Décision du 16/12 : la durée d'un appui long, et le déplacement qui l'annule. */
export const APPUI_LONG_MS = 500;
export const APPUI_TOLERANCE_PX = 10;

/** Les gestionnaires qu'une ligne reçoit. */
export interface AppuiLongProps {
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerMove: (e: ReactPointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onContextMenu: (e: SyntheticEvent) => void;
}

interface Appui {
  readonly x: number;
  readonly y: number;
  readonly timer: number;
}

/**
 * Après l'appui, le doigt qui se lève ne doit rien faire d'autre : le clic qu'il envoie ouvrirait
 * la fiche, ou décocherait la ligne que l'appui vient de cocher, puisqu'elle devient une case à
 * cocher sous le doigt ; le menu contextuel du navigateur peut aussi arriver à ce moment. La ligne
 * sous le doigt a changé : l'écoute se fait donc sur la fenêtre. Seul le premier clic est absorbé,
 * et seulement jusqu'à peu après le lever : le toucher suivant coche ou décoche.
 */
function absorbRelease(): void {
  const stop = () => {
    window.removeEventListener('click', swallowClick, true);
    window.removeEventListener('contextmenu', swallow, true);
  };
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const swallowClick = (e: Event) => {
    swallow(e);
    stop();
  };
  const release = () => {
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    // Le clic suit le lever du doigt de quelques millisecondes.
    window.setTimeout(stop, 400);
  };
  window.addEventListener('click', swallowClick, true);
  window.addEventListener('contextmenu', swallow, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
}

/**
 * Décision de Guillaume du 16/12 : un appui d'environ 500 ms sur une ligne ouvre la sélection
 * multiple, avec cette ligne cochée. L'appui est annulé si le doigt bouge de plus de 10 px (c'est
 * un défilement) ou si le navigateur reprend le geste pour défiler (`pointercancel`). Il ne
 * déclenche ni le menu contextuel du navigateur ni la sélection de texte (classe `appui-long` de
 * la ligne) ; une vibration brève l'accompagne, si le téléphone le permet. Le bouton de sélection
 * de l'en-tête reste, pour qui ne peut pas faire d'appui long.
 */
export function useAppuiLong(onLongPress: (key: string) => void): (key: string) => AppuiLongProps {
  const press = useRef<Appui | undefined>(undefined);
  const callback = useRef(onLongPress);
  useEffect(() => {
    callback.current = onLongPress;
  });

  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = undefined;
  };
  useEffect(() => cancel, []);

  return (key) => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      cancel();
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          press.current = undefined;
          absorbRelease();
          try {
            // Absente sur certains navigateurs (iPhone), malgré son type.
            if ('vibrate' in navigator) navigator.vibrate(30);
          } catch {
            // Vibration refusée : la sélection s'ouvre quand même.
          }
          callback.current(key);
        }, APPUI_LONG_MS),
      };
    },
    onPointerMove: (e) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > APPUI_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e) => {
      // Le menu du navigateur (« Ouvrir dans un nouvel onglet ») arrive pendant l'appui.
      if (press.current) e.preventDefault();
    },
  });
}
