/**
 * L'API simulée dans le navigateur (D-01) : MSW intercepte les appels du frontend et répond
 * avec le jeu de données fictives du jour, lu à travers les règles de packages/domain. Son état
 * est gardé dans le navigateur après chaque écriture (section 9, Q57).
 */
import { setupWorker } from 'msw/browser';
import { createHandlers } from './handlers';
import { browserBackend, DemoPersistence, saveAfterWrites, type DemoNotice } from './persistence';
import { MockStore } from './store';
import { localToday } from '../today';

export async function startMockApi(notify: (notice: DemoNotice) => void): Promise<void> {
  const today = localToday();
  const store = new MockStore(today);
  const persistence = new DemoPersistence(store, browserBackend(), today, notify);
  await persistence.restore();
  const worker = setupWorker(...createHandlers(store));
  saveAfterWrites(worker.events, persistence);
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    // Polices, scripts et décodeur QR passent sans bruit dans la console.
    onUnhandledFrame: 'bypass',
    quiet: true,
  });
}
