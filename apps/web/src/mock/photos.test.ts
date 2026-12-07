/**
 * Photos (phase B, section 9 : « prises et affichées, perdues à la réinitialisation ») au prêt
 * (P5), à la remise (P4) et au problème signalé pendant un retour (OPS-08). Phase D : l'API
 * autorise l'envoi, le téléphone envoie la photo au stockage, puis l'opération la joint ; une
 * photo est rattachée à un seul objet (D-23). Tests par tables de cas ([HYPOTHÈSE H54]).
 */
import {
  AnomalyDetailSchema,
  IDEMPOTENCY_KEY_HEADER,
  LoanCreatedSchema,
  OfficialLoanCreatedSchema,
  PHOTO_MAX_BYTES,
  PhotoUploadSchema,
  ProblemSchema,
  ROUTES,
  ReturnRecordedSchema,
  route,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T16:40:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));
const BASE = 'http://demo.invalid';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  store.reset(today);
});

let keyCounter = 0;
const newKey = () => `01938ccc-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(path: string, body: unknown, key: string | null = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(key === null ? {} : { [IDEMPOTENCY_KEY_HEADER]: key }),
    },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

/** Une « photo » de quelques octets, du type annoncé. */
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

/** Autoriser l'envoi, puis envoyer la photo au stockage : sa clé. */
async function upload(name = 'materiel.jpg', type = 'image/jpeg'): Promise<string> {
  const { status, json } = await post(
    ROUTES.photoUploads,
    { name, mimeType: type, size: BYTES.byteLength },
    null,
  );
  expect(status, JSON.stringify(json)).toBe(201);
  const { storageKey, uploadUrl } = PhotoUploadSchema.parse(json);
  const put = await fetch(`${BASE}${uploadUrl}`, {
    method: 'PUT',
    body: BYTES,
    headers: { 'Content-Type': type },
  });
  expect(put.status).toBe(200);
  return storageKey;
}

/** Un équipement prêtable pour une sortie perso, hors composant. */
function loanable(n = 1): string[] {
  return store.dataset.equipment
    .filter((e) => e.parentEquipmentId === undefined)
    .filter((e) => store.verdictOf(e, 'personal').loanable)
    .slice(0, n)
    .map((e) => e.id);
}
function borrowerId(name: string): string {
  const b = store.dataset.borrowers.find((x) => `${x.firstName} ${x.lastName}` === name);
  if (!b) throw new Error(name);
  return b.id;
}
const personalLoan = (photos: readonly string[], ids = loanable()) => ({
  kind: 'personal',
  borrower: { mode: 'existing', id: borrowerId('Léa Bernard') },
  lines: ids.map((equipmentId) => ({ equipmentId, accessMode: 'scan' })),
  dueOn: today,
  photos: photos.map((storageKey) => ({ storageKey })),
});

describe('Les photos jointes, puis affichées', () => {
  it.each([[1], [3]])('P5 : %s photo(s) du matériel remis, jointes à l’emprunt', async (n) => {
    const keys: string[] = [];
    for (let i = 0; i < n; i++) keys.push(await upload(`photo-${String(i + 1)}.jpg`));
    const { status, json } = await post(ROUTES.loans, personalLoan(keys));
    expect(status, JSON.stringify(json)).toBe(201);
    const { loan } = LoanCreatedSchema.parse(json);
    expect(loan.photos.map((p) => p.name)).toEqual(
      keys.map((_, i) => `photo-${String(i + 1)}.jpg`),
    );
    expect(loan.photos[0]).toMatchObject({
      mimeType: 'image/jpeg',
      size: BYTES.byteLength,
      createdAt: now.toISOString(),
      createdBy: { displayName: 'A. Roux' },
    });
    // Affichée : l'adresse rend la photo envoyée.
    const shown = await fetch(`${BASE}${loan.photos[0]?.url ?? ''}`);
    expect(shown.headers.get('Content-Type')).toBe('image/jpeg');
    expect(new Uint8Array(await shown.arrayBuffer())).toEqual(BYTES);
  });

  it('sans photo, l’emprunt n’en a pas', async () => {
    const { json } = await post(ROUTES.loans, personalLoan([]));
    expect(LoanCreatedSchema.parse(json).loan.photos).toEqual([]);
  });

  it('P4 : la photo de la remise, jointe à l’emprunt de la sortie', async () => {
    const outingId = store.dataset.scenarios.S8.outingIds?.[0] ?? '';
    const key = await upload('remise.jpg');
    const cord = store.dataset.equipment.find(
      (e) =>
        e.parentEquipmentId === undefined &&
        store.verdictOf(e, 'official_outing').loanable &&
        store.dataset.models.find((m) => m.id === e.modelId)?.typeId ===
          store.dataset.types.find((t) => t.code === 'COR')?.id,
    );
    const { status, json } = await post(ROUTES.loans, {
      kind: 'official_outing',
      outingId,
      lines: [{ equipmentId: cord?.id, accessMode: 'scan' }],
      photos: [{ storageKey: key }],
    });
    expect(status, JSON.stringify(json)).toBe(201);
    expect(OfficialLoanCreatedSchema.parse(json).loan.photos.map((p) => p.name)).toEqual([
      'remise.jpg',
    ]);
  });

  it('OPS-08 : la photo du problème signalé au retour, jointe à l’anomalie (P8, étape 1)', async () => {
    const lea = store.dataset.loans.find(
      (l) => l.borrowerId === borrowerId('Léa Bernard') && l.status === 'open',
    );
    const line = lea?.lines.find((l) => l.returnedOn === undefined);
    const code = store.dataset.equipment.find((e) => e.id === line?.equipmentId)?.internalCode;
    const key = await upload('fissure.png', 'image/png');
    const { status, json } = await post(ROUTES.returns, {
      lines: [
        {
          code,
          problem: {
            description: 'Fêlure sur la coque',
            nature: 'damage',
            severity: 'major',
            immobilize: true,
            physicalCondition: 'damaged',
            photos: [{ storageKey: key }],
          },
        },
      ],
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const [anomaly] = ReturnRecordedSchema.parse(json).anomalies;
    expect(anomaly?.photos.map((p) => [p.name, p.mimeType])).toEqual([
      ['fissure.png', 'image/png'],
    ]);
    const detail = AnomalyDetailSchema.parse(
      await (await fetch(`${BASE}${route(ROUTES.anomaly, { id: anomaly?.id ?? '' })}`)).json(),
    );
    expect(detail.photos.map((p) => p.name)).toEqual(['fissure.png']);
  });

  it('section 9 : perdues à la réinitialisation', async () => {
    const { json } = await post(ROUTES.loans, personalLoan([await upload()]));
    const url = LoanCreatedSchema.parse(json).loan.photos[0]?.url ?? '';
    store.reset(today);
    expect((await fetch(`${BASE}${url}`)).status).toBe(404);
  });
});

describe('Ce que l’API refuse', () => {
  it.each([
    [
      'un type qui n’est pas une photo',
      { name: 'notice.pdf', mimeType: 'application/pdf', size: 10 },
    ],
    ['une photo trop lourde', { name: 'a.jpg', mimeType: 'image/jpeg', size: PHOTO_MAX_BYTES + 1 }],
    ['une photo vide', { name: 'a.jpg', mimeType: 'image/jpeg', size: 0 }],
    ['sans nom', { name: ' ', mimeType: 'image/jpeg', size: 10 }],
  ])('autoriser l’envoi : %s → 400', async (_label, body) => {
    const { status, json } = await post(ROUTES.photoUploads, body, null);
    expect(status).toBe(400);
    expect(ProblemSchema.parse(json).code).toBe('request.invalid');
  });

  it.each([
    ['un autre type que celui annoncé', 'image/png', BYTES],
    ['une autre taille que celle annoncée', 'image/jpeg', new Uint8Array([1, 2])],
  ])('le stockage refuse %s', async (_label, type, body) => {
    const { json } = await post(
      ROUTES.photoUploads,
      { name: 'a.jpg', mimeType: 'image/jpeg', size: BYTES.byteLength },
      null,
    );
    const { uploadUrl } = PhotoUploadSchema.parse(json);
    const put = await fetch(`${BASE}${uploadUrl}`, {
      method: 'PUT',
      body,
      headers: { 'Content-Type': type },
    });
    expect(put.status).toBe(403);
  });

  it.each([
    [
      'une photo autorisée mais pas envoyée',
      async () => {
        const { json } = await post(
          ROUTES.photoUploads,
          { name: 'a.jpg', mimeType: 'image/jpeg', size: 8 },
          null,
        );
        return [PhotoUploadSchema.parse(json).storageKey];
      },
      422,
      'photo.not_uploaded',
    ],
    ['une clé inconnue', () => Promise.resolve(['photos/inconnue']), 422, 'photo.not_uploaded'],
    [
      'une photo déjà jointe à un autre emprunt',
      async () => {
        const key = await upload();
        await post(ROUTES.loans, personalLoan([key], loanable(2).slice(1)));
        return [key];
      },
      409,
      'photo.already_attached',
    ],
    [
      'une photo envoyée par quelqu’un d’autre',
      async () => {
        asUser('C. Martin');
        const key = await upload();
        asUser('A. Roux');
        return [key];
      },
      422,
      'photo.not_uploaded',
    ],
  ])('joindre %s : rien n’est enregistré', async (_label, prepare, status, code) => {
    const keys = await prepare();
    const loans = store.dataset.loans.length;
    const { status: got, json } = await post(ROUTES.loans, personalLoan(keys, loanable(1)));
    expect(got).toBe(status);
    expect(ProblemSchema.parse(json).code).toBe(code);
    expect(store.dataset.loans.length).toBe(loans);
  });

  it('la même photo deux fois dans une opération : 400', async () => {
    const key = await upload();
    const { status } = await post(ROUTES.loans, personalLoan([key, key]));
    expect(status).toBe(400);
  });
});
