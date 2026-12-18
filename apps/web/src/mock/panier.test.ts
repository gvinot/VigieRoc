/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Scan en rafale vers la
 * sélection » et « Panier ») et décisions de Guillaume du 15/12 (Q86, Q89) : le panier de chaque
 * utilisateur, gardé par l'API ; les actions groupées qui en retirent ce qu'elles traitent ; le
 * mouvement groupé (OPS-10) ; la pastille des rebuts à valider ; « Mes sorties ».
 *
 * Jeu fictif au 02/12 : RAQ-00213 emprunté par Hugo Lambert (S6) ; MOU-00061, composant de
 * DEG-00059 (S5) ; CAS-00024, rebut proposé (S12) ; BAU-00230, réservé aux sorties officielles
 * (S10) ; BAU-00008, baudrier d'Aplemont sans emplacement, prêtable en perso.
 */
import {
  BasketAddedSchema,
  BasketSchema,
  EventPageSchema,
  IDEMPOTENCY_KEY_HEADER,
  InspectionRecordedSchema,
  LoanCreatedSchema,
  MeSchema,
  MovementRecordedSchema,
  MyAccountSchema,
  ProblemSchema,
  ROUTES,
  ReturnRecordedSchema,
  TaskCountsSchema,
  route,
} from '@app/contracts';
import { isoDate } from '@app/domain';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandlers } from './handlers';
import { MockStore } from './store';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T10:15:00.000Z');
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
const newKey = () => `01938eee-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function get(path: string) {
  const response = await fetch(`${BASE}${path}`);
  return { status: response.status, json: (await response.json()) as unknown };
}
async function send(method: 'POST' | 'DELETE', path: string, body?: unknown) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: newKey() },
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const code = (json: unknown) => ProblemSchema.parse(json).code;

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}
const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s.id;
};
const location = (name: string) => {
  const l = store.dataset.locations.find((x) => x.name === name);
  if (!l) throw new Error(name);
  return l.id;
};
const equipment = (c: string) => {
  const eq = store.dataset.equipment.find((e) => e.internalCode === c);
  if (!eq) throw new Error(c);
  return eq;
};

async function basketCodes() {
  const { json } = await get(ROUTES.myBasket);
  return BasketSchema.parse(json).items.map((i) => i.code);
}
async function fill(codes: readonly string[]) {
  const { status, json } = await send('POST', ROUTES.myBasketItems, { codes });
  expect(status).toBe(200);
  return BasketAddedSchema.parse(json);
}

describe('Décision du 12/12 : qui a un sac', () => {
  it.each([
    // profil, actions groupées
    ['A. Roux', ['loan', 'return', 'hand_over', 'move', 'print_labels', 'inspect']],
    // Q93 (18/12) : l'encadrant imprime les étiquettes (label.print).
    ['C. Martin', ['loan', 'return', 'hand_over', 'move', 'print_labels', 'inspect']],
    // L'administrateur n'a pas d'habilitation EPI : pas de « Contrôler ».
    ['A. Leroy', ['loan', 'return', 'hand_over', 'move', 'print_labels']],
    // S15 : B. Morel prête, déplace et imprime (encadrant), mais ne contrôle pas.
    ['B. Morel', ['loan', 'return', 'hand_over', 'move', 'print_labels']],
    // H197 : sans action groupée, pas de panier.
    ['M. Garnier', []],
    ['J. Durand', []],
    ['N. Girard', []],
  ])('%s : %j', async (profil, actions) => {
    asUser(profil);
    const me = MeSchema.parse((await get(ROUTES.me)).json);
    expect(me.basketActions).toEqual(actions);
    const basket = await get(ROUTES.myBasket);
    expect(basket.status).toBe(actions.length > 0 ? 200 : 403);
  });

  it('la fiche propose « Ajouter au sac » à qui a un sac', () => {
    asUser('A. Roux');
    expect(store.scan('BAU-00008').actions).toContain('add_to_basket');
    asUser('J. Durand');
    expect(store.scan('BAU-00008').actions).not.toContain('add_to_basket');
  });

  it('sans sac, l’ajout est refusé', async () => {
    asUser('M. Garnier');
    const { status, json } = await send('POST', ROUTES.myBasketItems, { codes: ['BAU-00008'] });
    expect(status).toBe(403);
    expect(code(json)).toBe('auth.forbidden');
  });
});

describe('Décision du 12/12 : le sac, propre à chaque utilisateur', () => {
  it('vide au départ ; un ajout garde l’ordre, sans doublon, avec le verdict de chacun', async () => {
    asUser('A. Roux');
    expect(await basketCodes()).toEqual([]);
    const first = await fill(['RAQ-00213', 'BAU-00008']);
    expect(first.added).toEqual(['RAQ-00213', 'BAU-00008']);
    const again = await fill(['BAU-00008', 'CAS-00024', 'CAS-00024']);
    expect(again.added).toEqual(['CAS-00024']);
    expect(again.alreadyIn).toEqual(['BAU-00008', 'CAS-00024']);
    expect(again.basket.items.map((i) => [i.code, i.verdict.title])).toEqual([
      ['RAQ-00213', 'usable'],
      ['BAU-00008', 'loanable'],
      ['CAS-00024', expect.any(String)],
    ]);
  });

  it('un code inconnu est refusé, et rien n’entre', async () => {
    asUser('A. Roux');
    const { status, json } = await send('POST', ROUTES.myBasketItems, {
      codes: ['BAU-00008', 'BAU-09999'],
    });
    expect(status).toBe(404);
    expect(code(json)).toBe('equipment.not_found');
    expect(await basketCodes()).toEqual([]);
  });

  it('retirer un équipement, puis tout vider', async () => {
    asUser('A. Roux');
    await fill(['RAQ-00213', 'BAU-00008', 'CAS-00024']);
    const removed = await send('DELETE', route(ROUTES.myBasketItem, { code: 'BAU-00008' }));
    expect(BasketSchema.parse(removed.json).items.map((i) => i.code)).toEqual([
      'RAQ-00213',
      'CAS-00024',
    ]);
    const cleared = await send('DELETE', ROUTES.myBasket);
    expect(BasketSchema.parse(cleared.json).items).toEqual([]);
  });

  it('chacun le sien : le sac de C. Martin ne voit pas celui d’A. Roux', async () => {
    asUser('A. Roux');
    await fill(['BAU-00008']);
    asUser('C. Martin');
    expect(await basketCodes()).toEqual([]);
    await fill(['RAQ-00213']);
    await send('DELETE', ROUTES.myBasket);
    asUser('A. Roux');
    expect(await basketCodes()).toEqual(['BAU-00008']);
  });

  it('gardé par l’API : il se retrouve sur un autre téléphone', async () => {
    asUser('A. Roux');
    await fill(['RAQ-00213', 'BAU-00008']);
    const other = new MockStore(today, () => now);
    other.restore(structuredClone(store.snapshot()));
    expect(other.basket().items.map((i) => i.code)).toEqual(['RAQ-00213', 'BAU-00008']);
  });
});

describe('OPS-10 : le mouvement groupé depuis le sac', () => {
  it('chacun est déplacé ou refusé avec sa raison ; les refusés restent dans le sac', async () => {
    asUser('A. Roux');
    await fill(['BAU-00008', 'RAQ-00213', 'MOU-00061', 'BAU-00009']);
    const { status, json } = await send('POST', ROUTES.movements, {
      codes: ['BAU-00008', 'RAQ-00213', 'MOU-00061', 'BAU-00009'],
      to: { siteId: site('Aplemont'), locationId: location('Coffre') },
      fromBasket: true,
    });
    expect(status).toBe(200);
    const result = MovementRecordedSchema.parse(json);
    expect(result.to).toMatchObject({ siteName: 'Aplemont', locationName: 'Coffre' });
    expect(result.moved.map((m) => [m.code, m.from.siteName, m.from.locationName])).toEqual([
      ['BAU-00008', 'Aplemont', undefined],
      ['BAU-00009', 'Aplemont', undefined],
    ]);
    expect(result.refused).toEqual([
      { code: 'RAQ-00213', reason: 'on_loan' },
      { code: 'MOU-00061', reason: 'attached_component', setCode: 'DEG-00059' },
    ]);
    expect(equipment('BAU-00008')).toMatchObject({
      siteId: site('Aplemont'),
      locationId: location('Coffre'),
    });
    expect(await basketCodes()).toEqual(['RAQ-00213', 'MOU-00061']);
  });

  it('le journal note chaque mouvement', async () => {
    asUser('A. Roux');
    await send('POST', ROUTES.movements, {
      codes: ['BAU-00008'],
      to: { siteId: site('Louis Blanc') },
    });
    const { json } = await get(route(ROUTES.equipmentEvents, { id: equipment('BAU-00008').id }));
    const [last] = EventPageSchema.parse(json).items;
    expect(last).toMatchObject({ eventType: 'moved', summary: 'Aplemont → Louis Blanc.' });
  });

  it('H202 : un ensemble déplacé emmène ses composants rattachés', async () => {
    asUser('A. Roux');
    const { json } = await send('POST', ROUTES.movements, {
      codes: ['DEG-00059'],
      to: { siteId: site('Louis Blanc') },
    });
    expect(MovementRecordedSchema.parse(json).moved.map((m) => m.code)).toEqual(['DEG-00059']);
    expect(equipment('MOU-00061').siteId).toBe(site('Louis Blanc'));
    expect(equipment('MOU-00061').locationId).toBeUndefined();
    const events = await get(route(ROUTES.equipmentEvents, { id: equipment('MOU-00061').id }));
    expect(EventPageSchema.parse(events.json).items[0]).toMatchObject({ eventType: 'moved' });
  });

  it('H198 : déjà à ce lieu, refusé ; hors du sac, le sac ne change pas', async () => {
    asUser('A. Roux');
    await fill(['BAU-00008']);
    const { json } = await send('POST', ROUTES.movements, {
      codes: ['BAU-00008'],
      to: { siteId: site('Aplemont') },
    });
    expect(MovementRecordedSchema.parse(json).refused).toEqual([
      { code: 'BAU-00008', reason: 'same_place' },
    ]);
    await send('POST', ROUTES.movements, {
      codes: ['BAU-00008'],
      to: { siteId: site('Louis Blanc') },
    });
    expect(await basketCodes()).toEqual(['BAU-00008']);
  });

  it('un emplacement d’un autre site est refusé, et rien ne bouge', async () => {
    asUser('A. Roux');
    const { status, json } = await send('POST', ROUTES.movements, {
      codes: ['BAU-00008'],
      to: { siteId: site('Louis Blanc'), locationId: location('Coffre') },
    });
    expect(status).toBe(422);
    expect(code(json)).toBe('place.location_not_in_site');
    expect(equipment('BAU-00008').siteId).toBe(site('Aplemont'));
  });

  it('sans movement.write, refusé', async () => {
    asUser('J. Durand');
    const { status } = await send('POST', ROUTES.movements, {
      codes: ['BAU-00008'],
      to: { siteId: site('Louis Blanc') },
    });
    expect(status).toBe(403);
  });
});

describe('Décision du 12/12 : une action lancée depuis le sac en retire ce qu’elle traite', () => {
  const borrowerId = () => {
    const b = store.dataset.borrowers.find((x) => x.lastName === 'Lambert');
    if (!b) throw new Error('Lambert');
    return b.id;
  };

  it('le prêt : les prêtés sortent, le refusé (non envoyé) reste', async () => {
    asUser('A. Roux');
    await fill(['BAU-00008', 'BAU-00230', 'BAU-00009']);
    const { status, json } = await send('POST', ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrowerId() },
      lines: ['BAU-00008', 'BAU-00009'].map((c) => ({
        equipmentId: equipment(c).id,
        accessMode: 'search',
      })),
      dueOn: '2026-12-09',
      fromBasket: true,
    });
    expect(status).toBe(201);
    LoanCreatedSchema.parse(json);
    expect(await basketCodes()).toEqual(['BAU-00230']);
  });

  it('le retour : le sac perd ce qui est rendu', async () => {
    asUser('A. Roux');
    await fill(['RAQ-00213', 'BAU-00008']);
    const { status, json } = await send('POST', ROUTES.returns, {
      lines: [{ code: 'RAQ-00213' }],
      fromBasket: true,
    });
    expect(status).toBe(201);
    ReturnRecordedSchema.parse(json);
    expect(await basketCodes()).toEqual(['BAU-00008']);
  });

  it('les étiquettes : les imprimées sortent', async () => {
    asUser('A. Roux');
    await fill(['BAU-00008', 'BAU-00009']);
    await send('POST', ROUTES.labelPrints, { codes: ['BAU-00009'], fromBasket: true });
    expect(await basketCodes()).toEqual(['BAU-00008']);
  });

  it('le contrôle : l’équipement contrôlé sort, les autres restent à contrôler', async () => {
    asUser('A. Roux');
    await fill(['BAU-00011', 'BAU-00012']);
    const eq = equipment('BAU-00011');
    const template = store.inspectionTemplateFor(eq);
    const { status, json } = await send('POST', ROUTES.inspections, {
      equipmentId: eq.id,
      templateId: template.id,
      answers: template.items.map((i) => ({ order: i.order, result: 'compliant' })),
      accessMode: 'search',
      physicalCondition: 'good',
      fromBasket: true,
    });
    expect(status).toBe(201);
    InspectionRecordedSchema.parse(json);
    expect(await basketCodes()).toEqual(['BAU-00012']);
  });
});

describe('Q86, décision du 15/12 : les rebuts à valider dans les pastilles', () => {
  it.each([
    // profil, rebuts, sans rien d'autre que les rebuts dans le total ?
    ['A. Leroy', 1],
    // Le responsable du matériel voit l'onglet Rebuts, mais ne valide pas.
    ['A. Roux', 0],
    ['C. Martin', 0],
  ])('%s : %i', async (profil, disposals) => {
    asUser(profil);
    const tasks = TaskCountsSchema.parse((await get(ROUTES.myTasks)).json);
    expect(tasks.disposals).toBe(disposals);
    expect(tasks.total).toBe(tasks.outings + tasks.anomalies + tasks.inspections + disposals);
  });
});

describe('Q89, décision du 15/12 : « Mes sorties » montre les sorties créées par un prêt', () => {
  it('la sortie perso de son prêt sans réservation, avec son état', async () => {
    const user = store.dataset.users.find((u) => u.displayName === 'N. Girard');
    if (!user) throw new Error('N. Girard');
    const borrower = store.dataset.borrowers.find((b) => b.userId === user.id);
    if (!borrower) throw new Error('fiche');
    asUser('A. Roux');
    await send('POST', ROUTES.loans, {
      kind: 'personal',
      borrower: { mode: 'existing', id: borrower.id },
      lines: [{ equipmentId: equipment('BAU-00008').id, accessMode: 'search' }],
      dueOn: '2026-12-09',
    });
    asUser('N. Girard');
    const account = MyAccountSchema.parse((await get(ROUTES.myAccount)).json);
    expect(account.reservations.map((r) => [r.title, r.createdByLoan, r.state])).toContainEqual([
      'Sortie perso de N. Girard',
      true,
      'in_progress',
    ]);
  });
});
