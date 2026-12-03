import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { NavigationType, useBlocker, type BlockerFunction } from 'react-router';

/** Ce que l'écran fait d'une sortie retenue, ou d'une sortie qu'il demande lui-même. */
export interface Garde {
  /** La navigation retenue est abandonnée : on reste sur l'écran. */
  readonly stay: () => void;
  /** On quitte : la navigation retenue repart, ou `go` navigue sans être retenu. */
  readonly leave: (go: () => void) => void;
}

/**
 * Quitter une saisie (validé le 02/12) : tant qu'elle est active, toute navigation qui quitterait
 * l'écran est retenue, geste retour du téléphone compris. L'écran décide alors, dans
 * `onAttempt(gesture, garde)` : revenir à son étape précédente comme son bouton Retour, ou
 * demander confirmation si un scan serait perdu. `gesture` vaut true pour un retour de
 * l'historique (geste du téléphone, bouton du navigateur), false pour un lien.
 */
export function useGardeSaisie(
  active: boolean,
  onAttempt: (gesture: boolean, garde: Garde) => void,
): Garde {
  const allowed = useRef(false);
  const gesture = useRef(false);
  // La garde suit l'écran dès qu'il est affiché : un geste retour juste après un scan est retenu.
  // useBlocker n'enregistre une nouvelle fonction que dans un effet, qui peut venir après
  // l'affichage ; la fonction reste donc la même et lit l'état noté au rendu.
  const armed = useRef(active);
  useLayoutEffect(() => {
    armed.current = active;
  }, [active]);
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation, historyAction }) => {
      if (!armed.current || allowed.current || currentLocation.key === nextLocation.key) {
        return false;
      }
      gesture.current = historyAction === NavigationType.Pop;
      return true;
    },
    [],
  );
  const blocker = useBlocker(shouldBlock);

  const garde: Garde = {
    stay: () => {
      if (blocker.state === 'blocked') blocker.reset();
    },
    leave: (go) => {
      if (blocker.state === 'blocked') {
        blocker.proceed();
        return;
      }
      allowed.current = true;
      go();
    },
  };

  const attempt = useEffectEvent(() => {
    onAttempt(gesture.current, garde);
  });
  useEffect(() => {
    if (blocker.state === 'blocked') attempt();
  }, [blocker.state]);

  return garde;
}
