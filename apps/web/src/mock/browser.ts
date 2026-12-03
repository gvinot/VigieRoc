/**
 * L'API simulée dans le navigateur (D-01) : MSW intercepte les appels du frontend et répond
 * avec le jeu de données fictives du jour, lu à travers les règles de packages/domain.
 */
import { setupWorker } from 'msw/browser';
import { createHandlers } from './handlers';
import { MockStore } from './store';
import { localToday } from '../today';

export async function startMockApi(): Promise<void> {
  const store = new MockStore(localToday());
  const worker = setupWorker(...createHandlers(store));
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    // Polices, scripts et décodeur QR passent sans bruit dans la console.
    onUnhandledFrame: 'bypass',
    quiet: true,
  });
}
