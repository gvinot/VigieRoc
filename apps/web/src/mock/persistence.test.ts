/**
 * La démonstration gardée dans le navigateur (phase B, section 9 ; Q57) : les saisies et les
 * photos survivent à un rechargement, seule la réinitialisation repart du jeu fictif. Un état
 * d'une autre version est remplacé, un stockage refusé ou plein laisse la démonstration en
 * mémoire ; chaque avis n'est dit qu'une fois. IndexedDB est remplacé par une copie en mémoire
 * qui clone comme lui (clonage structuré).
 */
import {
  IDEMPOTENCY_KEY_HEADER,
  LoanCreatedSchema,
  PhotoUploadSchema,
  ROUTES,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { buildDemoDataset } from '@app/fixtures';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHandlers } from './handlers';
import {
  DemoPersistence,
  saveAfterWrites,
  SNAPSHOT_VERSION,
  type DemoNotice,
  type SavedDemo,
  type SnapshotBackend,
} from './persistence';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T16:40:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));
const BASE = 'http://demo.invalid';

/** IndexedDB en mémoire : il garde une copie clonée, et peut refuser lecture ou écriture. */
class MemoryBackend implements SnapshotBackend {
  saved: unknown;
  writes = 0;
  failRead = false;
  failWrite = false;
  read(): Promise<unknown> {
    if (this.failRead) return Promise.reject(new DOMException('refusé', 'SecurityError'));
    return Promise.resolve(structuredClone(this.saved));
  }
  write(saved: SavedDemo): Promise<void> {
    this.writes++;
    if (this.failWrite) return Promise.reject(new DOMException('plein', 'QuotaExceededError'));
    this.saved = structuredClone(saved);
    return Promise.resolve();
  }
  remove(): Promise<void> {
    this.saved = undefined;
    return Promise.resolve();
  }
}

let backend: MemoryBackend;
let notices: DemoNotice[];
let persistence: DemoPersistence;
/** Les écritures branchées une seule fois sur le serveur, vers la persistance du test en cours. */
const current = { save: () => persistence.save() };

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  saveAfterWrites(server.events, current as unknown as DemoPersistence);
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  store.reset(today);
  backend = new MemoryBackend();
  notices = [];
  persistence = start(backend);
});

function start(b: SnapshotBackend | undefined): DemoPersistence {
  return new DemoPersistence(store, b, today, (n) => notices.push(n));
}

/** Un rechargement de la page : le jeu fictif du jour, puis l'état gardé s'il y en a un. */
async function reload(b: SnapshotBackend | null = backend): Promise<void> {
  store.reset(today);
  persistence = start(b ?? undefined);
  await persistence.restore();
}

let keyCounter = 0;
const newKey = () => `01938ddd-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function send(method: 'POST' | 'PUT', path: string, body: unknown, key = true) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { [IDEMPOTENCY_KEY_HEADER]: newKey() } : {}),
    },
  });
  return { status: response.status, json: (await response.json().catch(() => null)) as unknown };
}

/** L'écriture qui suit une réponse est faite : la persistance a rattrapé l'API. */
async function settled(): Promise<void> {
  await vi.waitFor(async () => {
    await persistence.save();
    expect((backend.saved as SavedDemo | undefined)?.snapshot).toEqual(store.snapshot());
  });
}

const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

/** Un emprunt perso avec une photo du matériel : son identifiant et l'adresse de la photo. */
async function loanWithPhoto(): Promise<{ loanId: string; photoUrl: string }> {
  const upload = await send(
    'POST',
    ROUTES.photoUploads,
    { name: 'materiel.jpg', mimeType: 'image/jpeg', size: BYTES.byteLength },
    false,
  );
  const { storageKey, uploadUrl } = PhotoUploadSchema.parse(upload.json);
  await fetch(`${BASE}${uploadUrl}`, {
    method: 'PUT',
    body: BYTES,
    headers: { 'Content-Type': 'image/jpeg' },
  });
  const equipment = store.dataset.equipment.find(
    (e) => e.parentEquipmentId === undefined && store.verdictOf(e, 'personal').loanable,
  );
  const borrower = store.dataset.borrowers.find((b) => b.lastName === 'Bernard');
  if (!equipment || !borrower) throw new Error('jeu fictif');
  const { status, json } = await send('POST', ROUTES.loans, {
    kind: 'personal',
    borrower: { mode: 'existing', id: borrower.id },
    lines: [{ equipmentId: equipment.id, accessMode: 'scan' }],
    dueOn: today,
    photos: [{ storageKey }],
  });
  expect(status, JSON.stringify(json)).toBe(201);
  const { loan } = LoanCreatedSchema.parse(json);
  return { loanId: loan.id, photoUrl: loan.photos[0]?.url ?? '' };
}

describe('Les saisies survivent à un rechargement (section 9)', () => {
  it('un emprunt et sa photo, après chaque écriture', async () => {
    const { loanId, photoUrl } = await loanWithPhoto();
    await settled();
    // Autorisation, envoi de la photo, emprunt : une écriture gardée après chacune.
    expect(backend.writes).toBeGreaterThanOrEqual(1);

    await reload();
    expect(notices).toEqual([]);
    expect(store.dataset.loans.some((l) => l.id === loanId)).toBe(true);
    const shown = await fetch(`${BASE}${photoUrl}`);
    expect(shown.status).toBe(200);
    expect(new Uint8Array(await shown.arrayBuffer())).toEqual(BYTES);
  });

  it('le profil de démonstration choisi', async () => {
    const other = store.dataset.users.find((u) => u.displayName === 'J. Durand');
    if (!other) throw new Error('J. Durand');
    await send('PUT', ROUTES.demoProfile, { userId: other.id }, false);
    await settled();
    await reload();
    expect(store.me().displayName).toBe('J. Durand');
  });

  it('une lecture n’écrit rien', async () => {
    await fetch(`${BASE}${ROUTES.me}`);
    await persistence.save();
    expect(backend.writes).toBe(1);
    const before = backend.writes;
    await fetch(`${BASE}${ROUTES.me}`);
    expect(backend.writes).toBe(before);
  });

  it('seule la réinitialisation repart du jeu fictif', async () => {
    const { loanId } = await loanWithPhoto();
    await settled();
    const { status } = await send('POST', ROUTES.demoReset, {}, false);
    expect(status).toBe(204);
    await settled();
    await reload();
    expect(store.dataset.loans.some((l) => l.id === loanId)).toBe(false);
    expect(store.snapshot().storage).toEqual([]);
    expect(store.dataset.loans).toEqual(new MockStore(today).dataset.loans);
  });

  it('[HYPOTHÈSE H74] un autre jour : les saisies restent, les données ne bougent pas', async () => {
    const { loanId } = await loanWithPhoto();
    await settled();
    const later = isoDate('2026-12-20');
    const nextVisit = new MockStore(later, () => now);
    await new DemoPersistence(nextVisit, backend, later, (n) => notices.push(n)).restore();
    expect(notices).toEqual([]);
    expect(nextVisit.dataset.loans.some((l) => l.id === loanId)).toBe(true);
    // Le jeu reste celui du 02/12 ; les règles lisent le jour réel.
    expect(nextVisit.dataset.today).toBe(today);
    expect(nextVisit.dataset.equipment).toEqual(store.dataset.equipment);
  });
});

describe('Un état d’une autre version est remplacé, avec un avis', () => {
  it.each<[string, unknown]>([
    ['une version précédente', { version: SNAPSHOT_VERSION - 1, savedOn: today, snapshot: {} }],
    ['un état illisible', { version: SNAPSHOT_VERSION, savedOn: today, snapshot: { data: {} } }],
    ['autre chose', 'pas un état'],
  ])('%s : le jeu fictif du jour, l’avis « remplacée »', async (_case, saved) => {
    backend.saved = saved;
    await reload();
    expect(notices).toEqual(['replaced']);
    expect(store.dataset.loans).toEqual(new MockStore(today).dataset.loans);
    expect(backend.saved).toBeUndefined();
  });
});

describe('Stockage refusé ou plein : la démonstration continue en mémoire', () => {
  it('sans stockage dans le navigateur', async () => {
    await reload(null);
    expect(notices).toEqual(['memory']);
    const { loanId } = await loanWithPhoto();
    expect(store.dataset.loans.some((l) => l.id === loanId)).toBe(true);
  });

  it('lecture refusée : avis, puis plus aucune écriture', async () => {
    backend.failRead = true;
    await reload();
    expect(notices).toEqual(['memory']);
    await loanWithPhoto();
    await persistence.save();
    expect(backend.writes).toBe(0);
  });

  it('plein : l’avis une seule fois, l’ancien état effacé, la démonstration continue', async () => {
    await send('PUT', ROUTES.demoProfile, { userId: store.dataset.users[1]?.id }, false);
    await settled();
    backend.failWrite = true;
    const { loanId } = await loanWithPhoto();
    await vi.waitFor(() => {
      expect(notices).toEqual(['memory']);
    });
    const writes = backend.writes;
    await loanWithPhoto();
    await persistence.save();
    expect(notices).toEqual(['memory']);
    expect(backend.writes).toBe(writes);
    expect(backend.saved).toBeUndefined();
    expect(store.dataset.loans.some((l) => l.id === loanId)).toBe(true);
  });
});

/** FNV-1a sur 32 bits : assez pour reconnaître un changement du jeu fictif. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

describe('La version de l’état gardé', () => {
  it('change avec le jeu fictif', () => {
    // Le jeu fictif a changé : augmenter SNAPSHOT_VERSION dans persistence.ts, puis reporter
    // ici la nouvelle version et la nouvelle empreinte. Les testeurs repartiront du jeu fictif.
    const dataset = JSON.stringify(buildDemoDataset(isoDate('2026-01-01')));
    // Version 15 (décision du 12/12, « Panier ») : le jeu fictif ne change pas, mais l'état gardé
    // a les paniers de chaque utilisateur.
    expect({ version: SNAPSHOT_VERSION, dataset: fingerprint(dataset) }).toEqual({
      version: 15,
      dataset: '5729c54f',
    });
  });
});
