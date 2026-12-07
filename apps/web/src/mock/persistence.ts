/**
 * La démonstration gardée dans le navigateur (phase B, section 9 : « données dans le navigateur,
 * bouton de réinitialisation » ; Q57). Après chaque écriture de l'API simulée, son état complet,
 * photos comprises, est écrit dans IndexedDB ; au chargement suivant, il est repris. Seule la
 * réinitialisation repart du jeu fictif, puisqu'elle écrit l'état neuf à son tour.
 *
 * Deux cas ne cassent pas l'écran, et l'avis s'affiche une fois :
 * - l'état gardé vient d'une autre version du prototype, ou il est illisible : la démonstration
 *   repart du jeu fictif (avis « remplacée ») ;
 * - le navigateur refuse le stockage ou n'a plus de place : la démonstration continue en mémoire
 *   (avis « mémoire »), comme avant Q57.
 */
import type { IsoDate } from '@app/domain';
import type { MockStore, StoreSnapshot } from './store';

/**
 * La version de l'état gardé. L'augmenter quand le jeu fictif ou la forme de l'état change :
 * un état d'une autre version est remplacé par le jeu fictif. Le test `persistence.test.ts`
 * échoue si le jeu fictif change sans elle.
 */
export const SNAPSHOT_VERSION = 10;

/** Ce qui est écrit dans IndexedDB. */
export interface SavedDemo {
  readonly version: number;
  /** Le jour réel de l'enregistrement, pour information : les règles lisent toujours le jour réel. */
  readonly savedOn: IsoDate;
  readonly snapshot: StoreSnapshot;
}

/** Le stockage du navigateur, remplaçable dans les tests. */
export interface SnapshotBackend {
  read(): Promise<unknown>;
  write(saved: SavedDemo): Promise<void>;
  remove(): Promise<void>;
}

/** Ce que l'écran dit une fois. */
export type DemoNotice = 'replaced' | 'memory';

const DB_NAME = 'vigieroc-demonstration';
const OBJECT_STORE = 'etat';
const KEY = 'demonstration';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error('IndexedDB'));
    };
  });
}

/** IndexedDB : le clonage structuré garde les photos (ArrayBuffer) sans conversion. */
export function indexedDbBackend(): SnapshotBackend {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => {
    db ??= (() => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(OBJECT_STORE);
      };
      return request(req);
    })();
    return db;
  };
  const run = async <T>(
    mode: IDBTransactionMode,
    body: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const tx = (await open()).transaction(OBJECT_STORE, mode);
    const result = request(body(tx.objectStore(OBJECT_STORE)));
    // Une écriture n'est acquise qu'une fois la transaction terminée (quota compris).
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => {
        resolve();
      };
      tx.onabort = tx.onerror = () => {
        reject(tx.error ?? new Error('IndexedDB'));
      };
    });
    return result;
  };
  return {
    read: () => run('readonly', (s) => s.get(KEY) as IDBRequest<unknown>),
    write: async (saved) => {
      await run('readwrite', (s) => s.put(saved, KEY));
    },
    remove: async () => {
      await run('readwrite', (s) => s.delete(KEY));
    },
  };
}

function isSavedDemo(value: unknown): value is SavedDemo {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    'snapshot' in value &&
    typeof value.snapshot === 'object' &&
    value.snapshot !== null
  );
}

export class DemoPersistence {
  /** Sans stockage utilisable, la démonstration reste en mémoire jusqu'au prochain chargement. */
  private backend: SnapshotBackend | undefined;
  private saving: Promise<void> | undefined;
  private pending = false;
  private readonly told = new Set<DemoNotice>();

  constructor(
    private readonly store: MockStore,
    backend: SnapshotBackend | undefined,
    private readonly today: IsoDate,
    private readonly notify: (notice: DemoNotice) => void,
  ) {
    this.backend = backend;
    if (!backend) this.tell('memory');
  }

  private tell(notice: DemoNotice): void {
    if (this.told.has(notice)) return;
    this.told.add(notice);
    this.notify(notice);
  }

  /** Le stockage est refusé ou plein : on n'y touche plus, et l'état ancien n'y reste pas. */
  private toMemory(): void {
    const backend = this.backend;
    this.backend = undefined;
    this.tell('memory');
    void backend?.remove().catch(() => undefined);
  }

  /** Au démarrage, avant le premier écran : reprend l'état gardé s'il est de cette version. */
  async restore(): Promise<void> {
    const backend = this.backend;
    if (!backend) return;
    let saved: unknown;
    try {
      saved = await backend.read();
    } catch {
      this.toMemory();
      return;
    }
    if (saved === undefined) return;
    try {
      if (!isSavedDemo(saved) || saved.version !== SNAPSHOT_VERSION) throw new Error('version');
      this.store.restore(saved.snapshot);
    } catch {
      // Le store n'a rien changé : il garde le jeu fictif du jour, qui remplace l'ancien état.
      this.tell('replaced');
      await backend.remove().catch(() => undefined);
    }
  }

  /**
   * Après une écriture : l'état courant est écrit. Les demandes rapprochées se regroupent ; la
   * dernière écriture lit l'état le plus récent.
   */
  save(): Promise<void> {
    if (!this.backend) return Promise.resolve();
    if (this.saving) {
      this.pending = true;
      return this.saving;
    }
    this.saving = (async () => {
      do await this.writeNow();
      while (this.takePending());
      this.saving = undefined;
    })();
    return this.saving;
  }

  /** Une demande arrivée pendant l'écriture en cours : il faudra écrire encore. */
  private takePending(): boolean {
    const pending = this.pending;
    this.pending = false;
    return pending;
  }

  private async writeNow(): Promise<void> {
    const backend = this.backend;
    if (!backend) return;
    try {
      await backend.write({
        version: SNAPSHOT_VERSION,
        savedOn: this.today,
        snapshot: this.store.snapshot(),
      });
    } catch {
      this.toMemory();
    }
  }
}

/** Le stockage du navigateur, s'il existe : certains navigateurs privés n'en donnent pas. */
export function browserBackend(): SnapshotBackend | undefined {
  return typeof indexedDB === 'undefined' ? undefined : indexedDbBackend();
}

/** Les requêtes qui écrivent : tout sauf les lectures. */
export function isWrite(request: Request): boolean {
  return request.method !== 'GET' && request.method !== 'HEAD';
}

/** Les événements de MSW, du worker du navigateur comme du serveur des tests. */
export interface MockedResponses {
  on(type: 'response:mocked', listener: (event: { readonly request: Request }) => void): unknown;
}

/** Après chaque réponse simulée à une écriture, l'état est gardé. */
export function saveAfterWrites(events: MockedResponses, persistence: DemoPersistence): void {
  events.on('response:mocked', ({ request }) => {
    if (isWrite(request)) void persistence.save();
  });
}
