/**
 * P5 et les réservations ([PROPOSITION de Guillaume du 06/12], H112, H113, à faire confirmer par
 * le club : Q61, Q62) : POST /loans/preview dit, sans rien écrire, quelles sorties le prêt perso
 * entamerait. Un avertissement, jamais un refus. Le jeu fictif ne réserve aucun type prêtable en
 * perso : chaque cas crée sa sortie, du 10/12 au 11/12, avec des baudriers d'Aplemont.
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

/** Les baudriers d'Aplemont qu'une sortie officielle peut emprunter aujourd'hui (RM-16). */
function prêtablesAplemont(): number {
  const item = store
    .availability({ startOn: isoDate('2026-12-10'), endOn: isoDate('2026-12-11') })
    .items.find((i) => i.siteId === site('Aplemont') && i.typeId === type('BAU'));
  return item?.loanable ?? 0;
}

/** Une sortie validée, du 10/12 au 11/12, qui réserve `quantity` baudriers à Aplemont. */
function sortie(quantity: number, title = 'Sortie grandes voies') {
  const leader = store.dataset.borrowers[0];
  if (!leader) throw new Error('responsable');
  const { outing } = store.createOuting(
    {
      title,
      startOn: isoDate('2026-12-10'),
      endOn: isoDate('2026-12-11'),
      place: 'Falaise (lieu de démonstration)',
      leaderBorrowerId: leader.id,
      approval: { approvedByName: 'M. Garnier', approvedOn: isoDate('2026-11-25') },
    },
    newKey(),
  );
  store.reserve(
    { outingId: outing.id, lines: [{ typeId: type('BAU'), siteId: site('Aplemont'), quantity }] },
    newKey(),
  );
  return outing;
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
  it('le jeu fictif n’a aucun avertissement : ses réservations sont des cordes et des dégaines', async () => {
    const r = await warnings(baudriers('Aplemont').slice(0, 3), '2026-12-20');
    expect(r).toEqual({ marginDays: 0, reservationWarnings: [] });
  });

  it.each<[string, () => void, number, string, boolean]>([
    // [cas, préparation, unités prêtées, retour prévu, avertissement]
    ['sans chevauchement : retour la veille de la sortie', () => undefined, 2, '2026-12-09', false],
    ['chevauchement, stock juste suffisant', () => undefined, 1, '2026-12-10', false],
    ['chevauchement, stock insuffisant', () => undefined, 2, '2026-12-10', true],
    [
      'une marge de 1 jour crée le chevauchement',
      () => {
        marge(1);
      },
      2,
      '2026-12-09',
      true,
    ],
    [
      'une marge de 1 jour ne suffit pas deux jours avant',
      () => {
        marge(1);
      },
      2,
      '2026-12-08',
      false,
    ],
  ])('%s', async (_, prepare, lent, dueOn, warns) => {
    // La sortie réserve tous les baudriers prêtables sauf un : un seul prêt reste couvert.
    const total = prêtablesAplemont();
    expect(total).toBeGreaterThan(2);
    const outing = sortie(total - 1);
    prepare();
    const r = await warnings(baudriers('Aplemont').slice(0, lent), dueOn);
    if (!warns) {
      expect(r.reservationWarnings).toEqual([]);
      return;
    }
    expect(r.reservationWarnings).toEqual([
      {
        siteId: site('Aplemont'),
        siteName: 'Aplemont',
        typeId: type('BAU'),
        typeName: 'Baudrier',
        reserved: total - 1,
        loanableAfter: total - lent,
        outings: [
          {
            outingId: outing.id,
            title: 'Sortie grandes voies',
            startOn: '2026-12-10',
            endOn: '2026-12-11',
          },
        ],
      },
    ]);
  });

  it('un autre site : les baudriers de Louis Blanc ne touchent pas la réservation d’Aplemont', async () => {
    sortie(prêtablesAplemont());
    const r = await warnings(baudriers('Louis Blanc').slice(0, 2), '2026-12-12');
    expect(r.reservationWarnings).toEqual([]);
  });

  it('rien n’est écrit, et le prêt reste possible : POST /loans l’enregistre', async () => {
    sortie(prêtablesAplemont());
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
    sortie(prêtablesAplemont());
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
