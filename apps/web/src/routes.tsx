import type { RouteObject } from 'react-router';
import { App } from './App';

/**
 * Les écrans sous un routeur de données : il permet de retenir une sortie de saisie, geste retour
 * du téléphone compris (useBlocker). Les routes elles-mêmes sont dans App.
 */
export const appRoutes: RouteObject[] = [{ path: '*', element: <App /> }];
