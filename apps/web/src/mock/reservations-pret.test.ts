/**
 * P5 et les réservations ([PROPOSITION de Guillaume du 06/12], H112, H113, à faire confirmer par
 * le club : Q61, Q62) : POST /loans/preview dit, sans rien écrire, quelles sorties le prêt perso
 * entamerait. Un avertissement, jamais un refus. Les cas partent de la sortie initiation du jeu
 * fictif (H114), du 09/12 au 10/12, qui réserve tous les baudriers prêtables d'Aplemont.
 */
import { IDEMPOTENCY_KEY_HEADER, LoanPreviewSchema, ProblemSchema, ROUTES } from '@app/contracts';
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
const newKey = () => `01938ccc-0000-7000-8000-${String(++keyCounter).padStart(12, '0')}`;

const site = (name: string) => {
  const s = store.dataset.sites.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s.id;
};
const type = (code: string) => {
  const t = store.dataset.types.find((x) => x.code === code);
  if (!t) throw new Error(code);
  return t.id;
};

/** Les baudriers d'un site prêtables en perso, dans l'ordre des codes. */
function baudriers(siteName: string): string[] {
  const d = store.dataset;
  return d.equipment
    .filter((eq) => eq.parentEquipmentId === undefined && eq.siteId === site(siteName))
    .filter((eq) => d.models.find((m) => m.id === eq.modelId)?.typeId === type('BAU'))
    .filter((eq) => store.verdictOf(eq, 'personal').loanable)
    .map((eq) => eq.id);
}

/**
 * La sortie initiation du jeu fictif (H114) : du 09/12 au 10/12, elle réserve tous les baudriers
 * d'Aplemont qu'une sortie officielle peut emprunter aujourd'hui.
 */
function initiation() {
  const outing = store.dataset.outings.find((o) => o.title === 'Sortie initiation');
  const quantity = store.dataset.reservations.find((r) => r.outingId === outing?.id)?.lines[0]
    ?.quantity;
  if (!outing || !quantity) throw new Error('Sortie initiation');
  return { outing, quantity };
}

async function preview(equipmentIds: readonly string[], dueOn: string) {
  const response = await fetch(`${BASE}${ROUTES.loanPreview}`, {
    method: 'POST',
    body: JSON.stringify({ equipmentIds, dueOn }),
    headers: { 'Content-Type': 'application/json' },
  });
  const json: unknown = await response.json();
  return { status: response.status, json };
}
async function warnings(equipmentIds: readonly string[], dueOn: string) {
  const { status, json } = await preview(equipmentIds, dueOn);
  expect(status).toBe(200);
  return LoanPreviewSchema.parse(json);
}

/** La marge du club, changée pour un cas ; `store.reset` la remet à 0. */
function marge(days: number) {
  Object.assign(store.dataset, { settings: { ...store.dataset.settings, outingMarginDays: days } });
}

describe('POST /loans/preview : une sortie réservée pendant le prêt perso (H112)', () => {
  it('H114 : la sortie initiation réserve tous les baudriers prêtables d’Aplemont', () => {
    const item = store
      .availability({ startOn: isoDate('2026-12-09'), endOn: isoDate('2026-12-10') })
      .items.find((i) => i.siteId === site('Aplemont') && i.typeId === type('BAU'));
    expect(item?.loanable).toBe(initiation().quantity);
    expect(item?.available).toBe(0);
  });

  it('le jeu fictif montre l’avertissement : un baudrier d’Aplemont rendu pendant la sortie initiation', async () => {
    const { outing, quantity } = initiation();
    const r = await warnings(baudriers('Aplemont').slice(0, 1), '2026-12-09');
    expect(r).toEqual({
      marginDays: 0,
      reservationWarnings: [
        {
          siteId: site('Aplemont'),
          siteName: 'Aplemont',
          typeId: type('BAU'),
          typeName: 'Baudrier',
          reserved: quantity,
          loanableAfter: quantity - 1,
          outings: [
            {
              outingId: outing.id,
              title: 'Sortie initiation',
              startOn: '2026-12-09',
              endOn: '2026-12-10',
            },
          ],
        },
      ],
    });
  });

  it.each<[string, number, string, boolean]>([
    // [cas, marge du club, retour prévu, avertissement]
    ['sans chevauchement : retour la veille de la sortie', 0, '2026-12-08', false],
    ['retour le premier jour de la sortie', 0, '2026-12-09', true],
    ['retour après la sortie', 0, '2026-12-20', true],
    ['une marge de 1 jour crée le chevauchement', 1, '2026-12-08', true],
    ['une marge de 1 jour ne suffit pas deux jours avant', 1, '2026-12-07', false],
  ])('%s', async (_, days, dueOn, warns) => {
    marge(days);
    const r = await warnings(baudriers('Aplemont').slice(0, 1), dueOn);
    expect(r.marginDays).toBe(days);
    expect(r.reservationWarnings.length > 0).toBe(warns);
  });

  it('un autre site : les baudriers de Louis Blanc ne touchent pas la réservation d’Aplemont', async () => {
    const r = await warnings(baudriers('Louis Blanc').slice(0, 2), '2026-12-12');
    expect(r.reservationWarnings).toEqual([]);
  });

  it('un autre type : un casque d’Aplemont ne touche pas la réservation des baudriers', async () => {
    const d = store.dataset;
    const helmet = d.equipment.find(
      (eq) =>
        eq.siteId === site('Aplemont') &&
        d.models.find((m) => m.id === eq.modelId)?.typeId === type('CAS') &&
        store.verdictOf(eq, 'personal').loanable,
    );
    if (!helmet) throw new Error('casque');
    expect((await warnings([helmet.id], '2026-12-12')).reservationWarnings).toEqual([]);
  });

  it('rien n’est écrit, et le prêt reste possible : POST /loans l’enregistre', async () => {
    const ids = baudriers('Aplemont').slice(0, 1);
    const before = { loans: store.dataset.loans.length, events: store.dataset.events.length };
    expect((await warnings(ids, '2026-12-12')).reservationWarnings).toHaveLength(1);
    expect({ loans: store.dataset.loans.length, events: store.dataset.events.length }).toEqual(
      before,
    );
    const borrower = store.dataset.borrowers[1];
    if (!borrower) throw new Error('emprunteur');
    const response = await fetch(`${BASE}${ROUTES.loans}`, {
      method: 'POST',
      body: JSON.stringify({
        kind: 'personal',
        borrower: { mode: 'existing', id: borrower.id },
        lines: ids.map((equipmentId) => ({ equipmentId, accessMode: 'scan' })),
        dueOn: '2026-12-12',
      }),
      headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: newKey() },
    });
    expect(response.status).toBe(201);
  });

  it('une date de retour déjà refusée par le prêt (H9) ne donne aucun avertissement', async () => {
    const r = await warnings(baudriers('Aplemont').slice(0, 2), '2026-12-01');
    expect(r.reservationWarnings).toEqual([]);
  });

  it('un lecteur n’a pas l’aperçu (loan.write)', async () => {
    const reader = store.dataset.users.find((u) => u.displayName === 'J. Durand');
    if (!reader) throw new Error('J. Durand');
    store.setUser(reader.id);
    const { status, json } = await preview(baudriers('Aplemont').slice(0, 1), '2026-12-12');
    expect(status).toBe(403);
    expect(ProblemSchema.parse(json).status).toBe(403);
  });
});
