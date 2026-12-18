/**
 * Demande de Guillaume du 06/12 ([VALIDÉ le 06/12]) sur l'API simulée : le suivi des étiquettes
 * (H102 à H105) et les filtres de l'inventaire à plusieurs valeurs, Emplacement compris (H100,
 * H101). Tests par tables de cas.
 */
import {
  EquipmentPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  LabelMissingDeclaredSchema,
  LabelPrintedSchema,
  LabelScannedSchema,
  ProblemSchema,
  ROUTES,
  ScanResponseSchema,
  route,
} from '@app/contracts';
import { isoDate, labelStateOf, NO_LOCATION, type LabelState } from '@app/domain';
import type { EquipmentRow } from '@app/fixtures';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-06');
const now = new Date('2026-12-06T10:00:00.000Z');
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
  asUser('A. Roux');
});

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

let keyCounter = 0;
const newKey = () => `01938ddd-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function post(path: string, body: unknown, key: string = newKey()) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: key },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const get = async (path: string) => (await fetch(`${BASE}${path}`)).json() as Promise<unknown>;

const main = () => store.dataset.equipment.filter((e) => e.parentEquipmentId === undefined);
const stateOf = (eq: EquipmentRow): LabelState =>
  labelStateOf(
    store.dataset.physicalIdentifiers.find((p) => p.equipmentId === eq.id && !p.removedAt),
  );
/** Un équipement principal, non rebuté, dans l'état d'étiquette demandé. */
function inState(state: LabelState): EquipmentRow {
  const eq = main().find((e) => e.safetyStatus !== 'disposed' && stateOf(e) === state);
  if (!eq) throw new Error(state);
  return eq;
}
const byCode = (code: string) => {
  const eq = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!eq) throw new Error(code);
  return eq;
};

const list = async (query: string) =>
  EquipmentPageSchema.parse(await get(`${ROUTES.equipmentList}?limit=200&${query}`));

// --- Les trois états -----------------------------------------------------------------------------

describe('Le jeu fictif : sans étiquette, imprimée, confirmée (H105)', () => {
  it('chaque ligne de l’inventaire donne l’état de son étiquette', async () => {
    const page = await list('');
    const states = new Set(page.items.map((i) => i.labelState));
    expect([...states].sort()).toEqual(['confirmed', 'printed', 'unlabeled']);
  });
});

describe('Imprimer une planche (POST /labels/prints, H103)', () => {
  it.each<[string, () => EquipmentRow]>([
    ['sans étiquette', () => inState('unlabeled')],
    ['déjà imprimée', () => inState('printed')],
    ['confirmée : réimprimée, elle attend un nouveau scan', () => inState('confirmed')],
  ])('%s → imprimée', async (_case, pick) => {
    const eq = pick();
    const { status, json } = await post(ROUTES.labelPrints, { codes: [eq.internalCode] });
    expect(status, JSON.stringify(json)).toBe(200);
    expect(LabelPrintedSchema.parse(json).items).toEqual([
      { code: eq.internalCode, labelState: 'printed' },
    ]);
    expect(stateOf(eq)).toBe('printed');
    // RM-12 : un seul QR actif ; l'ancien est retiré, motif « réimprimée ».
    const rows = store.dataset.physicalIdentifiers.filter((p) => p.equipmentId === eq.id);
    expect(rows.filter((p) => !p.removedAt)).toHaveLength(1);
    expect(rows.filter((p) => p.removedAt).every((p) => p.removalReason === 'reprinted')).toBe(
      true,
    );
  });

  it('la même planche renvoyée avec la même clé ne s’imprime qu’une fois', async () => {
    const eq = inState('unlabeled');
    const key = newKey();
    await post(ROUTES.labelPrints, { codes: [eq.internalCode] }, key);
    await post(ROUTES.labelPrints, { codes: [eq.internalCode] }, key);
    expect(store.dataset.physicalIdentifiers.filter((p) => p.equipmentId === eq.id)).toHaveLength(
      1,
    );
  });

  it('Q93 (18/12) : un encadrant imprime, avec label.print', async () => {
    asUser('C. Martin');
    const eq = inState('confirmed');
    const { status, json } = await post(ROUTES.labelPrints, { codes: [eq.internalCode] });
    expect(status, JSON.stringify(json)).toBe(200);
    expect(stateOf(eq)).toBe('printed');
  });

  it.each([
    ['un lecteur', 'J. Durand', 403, 'auth.forbidden'],
    // Q93 : président et trésorier n'ont pas label.print.
    ['le président', 'M. Garnier', 403, 'auth.forbidden'],
  ])('refusée à %s', async (_case, user, status, code) => {
    asUser(user);
    const response = await post(ROUTES.labelPrints, {
      codes: [inState('unlabeled').internalCode],
    });
    expect(response.status).toBe(status);
    expect(ProblemSchema.parse(response.json).code).toBe(code);
  });
});

describe('Le scan par la caméra (POST /labels/scans, H103)', () => {
  it.each<[LabelState, boolean]>([
    ['printed', true],
    ['unlabeled', true],
    ['confirmed', false],
  ])('%s → confirmée (vient de l’être : %s)', async (state, confirmed) => {
    const eq = inState(state);
    const { status, json } = await post(ROUTES.labelScans, { value: eq.internalCode });
    expect(status, JSON.stringify(json)).toBe(200);
    expect(LabelScannedSchema.parse(json)).toEqual({
      code: eq.internalCode,
      labelState: 'confirmed',
      confirmed,
    });
    expect(stateOf(eq)).toBe('confirmed');
  });

  it('un lecteur scanne aussi : sa caméra confirme', async () => {
    asUser('J. Durand');
    const eq = inState('printed');
    expect((await post(ROUTES.labelScans, { value: eq.internalCode })).status).toBe(200);
    expect(stateOf(eq)).toBe('confirmed');
  });

  it.each([
    ['un QR qui n’est pas du club', 'https://exemple.org', 400, 'scan.invalid_code'],
    ['un code inconnu', 'BAU-99999', 404, 'scan.unknown_code'],
  ])('%s est refusé, sans rien écrire', async (_case, value, status, code) => {
    const before = store.dataset.physicalIdentifiers.length;
    const response = await post(ROUTES.labelScans, { value });
    expect(response.status).toBe(status);
    expect(ProblemSchema.parse(response.json).code).toBe(code);
    expect(store.dataset.physicalIdentifiers).toHaveLength(before);
  });

  it('« Saisir le code » ouvre la fiche sans confirmer l’étiquette', async () => {
    const eq = inState('printed');
    await get(route(ROUTES.scan, { code: eq.internalCode }));
    expect(stateOf(eq)).toBe('printed');
  });
});

describe('« Étiquette manquante » (POST /equipment/{id}/label-missing, H104)', () => {
  it.each<[LabelState]>([['printed'], ['confirmed']])(
    '%s → à étiqueter, noté au journal, le verdict ne change pas',
    async (state) => {
      const eq = inState(state);
      const before = ScanResponseSchema.parse(
        await get(route(ROUTES.scan, { code: eq.internalCode })),
      );
      expect(before.actions).toContain('declare_label_missing');
      const { status, json } = await post(route(ROUTES.equipmentLabelMissing, { id: eq.id }), {});
      expect(status, JSON.stringify(json)).toBe(200);
      const done = LabelMissingDeclaredSchema.parse(json);
      expect(done.equipment.labelState).toBe('unlabeled');
      expect(done.equipment.verdict).toEqual(before.equipment.verdict);
      expect(done.equipment.safetyStatus).toEqual(before.equipment.safetyStatus);
      // Phase C, révision 38 : son propre type d'événement, plus une « modification ».
      expect(done.events.map((e) => [e.eventType, e.payload])).toEqual([
        ['label_missing', { from: state, to: 'unlabeled' }],
      ]);
      expect(done.events[0]?.summary).toBe(
        `Étiquette ${state === 'printed' ? 'imprimée' : 'confirmée'} notée manquante : l'équipement revient dans « À étiqueter ».`,
      );
      expect(
        store.dataset.anomalies.filter((a) => a.equipmentId === eq.id && a.status === 'open'),
      ).toHaveLength(before.equipment.openAnomalies.length);
      const after = ScanResponseSchema.parse(
        await get(route(ROUTES.scan, { code: eq.internalCode })),
      );
      expect(after.actions).not.toContain('declare_label_missing');
    },
  );

  it.each([
    ['sans étiquette', 'A. Roux', () => inState('unlabeled'), 409, 'label.already_unlabeled'],
    ['par un lecteur', 'J. Durand', () => inState('confirmed'), 403, 'auth.forbidden'],
  ])('refusée %s', async (_case, user, pick, status, code) => {
    const eq = pick();
    asUser(user);
    const response = await post(route(ROUTES.equipmentLabelMissing, { id: eq.id }), {});
    expect(response.status).toBe(status);
    expect(ProblemSchema.parse(response.json).code).toBe(code);
  });

  it('Q93 (18/12) : un encadrant la déclare (label.print, H231)', async () => {
    asUser('C. Martin');
    const eq = inState('confirmed');
    const scan = ScanResponseSchema.parse(await get(route(ROUTES.scan, { code: eq.internalCode })));
    expect(scan.actions).toContain('declare_label_missing');
    const response = await post(route(ROUTES.equipmentLabelMissing, { id: eq.id }), {});
    expect(response.status).toBe(200);
    expect(stateOf(eq)).toBe('unlabeled');
  });

  it('sans label.print, la fiche ne la propose pas', async () => {
    asUser('J. Durand');
    const eq = inState('confirmed');
    const scan = ScanResponseSchema.parse(await get(route(ROUTES.scan, { code: eq.internalCode })));
    expect(scan.actions).not.toContain('declare_label_missing');
  });
});

// --- Filtres à plusieurs valeurs ------------------------------------------------------------------

describe('Les filtres de l’inventaire à plusieurs valeurs (H100, H101, H105)', () => {
  const site = (name: string) => store.dataset.sites.find((s) => s.name === name)?.id ?? '';
  const location = (name: string) => store.dataset.locations.find((l) => l.name === name)?.id ?? '';

  it('Site : Descartes ou Gonneville-la-Mallet, l’un et l’autre additionnés', async () => {
    const descartes = await list(`siteId=${site('Descartes')}`);
    const gonneville = await list(`siteId=${site('Gonneville-la-Mallet')}`);
    const both = await list(`siteId=${site('Descartes')},${site('Gonneville-la-Mallet')}`);
    expect(descartes.total).toBeGreaterThan(0);
    expect(gonneville.total).toBeGreaterThan(0);
    expect(both.total).toBe(descartes.total + gonneville.total);
  });

  it('entre filtres, les valeurs se cumulent', async () => {
    const sites = `siteId=${site('Aplemont')},${site('Louis Blanc')}`;
    const all = await list(sites);
    const unlabeled = await list(`${sites}&label=unlabeled`);
    expect(unlabeled.total).toBeLessThan(all.total);
    expect(unlabeled.items.every((i) => i.labelState === 'unlabeled')).toBe(true);
  });

  it('Emplacement : un emplacement, « Sans emplacement », et combiné avec Site', async () => {
    const malle = await list(`locationId=${location('Malle ouverture')}`);
    expect(malle.total).toBeGreaterThan(0);
    expect(malle.items.every((i) => i.locationName === 'Malle ouverture')).toBe(true);
    const none = await list(`locationId=${NO_LOCATION}`);
    expect(none.items.every((i) => i.locationId === undefined)).toBe(true);
    const all = await list('');
    const located = all.items.filter((i) => i.locationId !== undefined).length;
    expect(none.total + located).toBe(all.total);
    // Malle ouverture est à Descartes : avec le site Aplemont, rien.
    expect(
      (await list(`siteId=${site('Aplemont')}&locationId=${location('Malle ouverture')}`)).total,
    ).toBe(0);
  });

  it('Étiquette : les trois valeurs ensemble donnent tout l’inventaire', async () => {
    const all = await list('');
    const each = await Promise.all(
      (['unlabeled', 'printed', 'confirmed'] as const).map((l) => list(`label=${l}`)),
    );
    expect(each.reduce((n, p) => n + p.total, 0)).toBe(all.total);
    expect((await list('label=unlabeled,printed,confirmed')).total).toBe(all.total);
  });

  it('le glissement depuis l’inventaire suit la même liste', async () => {
    const query = `siteId=${site('Descartes')},${site('Gonneville-la-Mallet')}`;
    const page = await list(query);
    const first = page.items[0];
    if (!first) throw new Error('liste vide');
    const neighbors = (await get(
      `${route(ROUTES.equipmentNeighbors, { id: first.id })}?series=list&${query}`,
    )) as { list?: { position?: number; total: number } };
    expect(neighbors.list).toEqual({ position: 1, total: page.total });
  });

  it('une étiquette imprimée sort de « À étiqueter »', async () => {
    const before = await list('label=unlabeled');
    const code = before.items[0]?.code ?? '';
    await post(ROUTES.labelPrints, { codes: [code] });
    const after = await list('label=unlabeled');
    expect(after.total).toBe(before.total - 1);
    expect(stateOf(byCode(code))).toBe('printed');
  });
});
