// @vitest-environment jsdom
/**
 * INV-07 · Étiquettes QR (section 9 : « planche imprimable »), avec equipment.write : depuis la
 * sélection de l'inventaire, une planche A4 selon la taille du QR (10, 15 ou 24 mm, 05/12), un
 * QR, le code lisible dessous et le nom du club (Q58), imprimée par le navigateur. Le QR lui-même est vérifié dans qr.test.ts ; ici, il est simulé.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import app from '../styles/app.css?raw';
import { etiquettesHref, readCodes } from './EtiquettesScreen';
import { labelsPerSheet } from './gabarits';

/** Le gabarit par défaut : QR de 10 mm (demande du club du 05/12). */
const LABELS_PER_SHEET = labelsPerSheet(10);

vi.mock('./qr', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./qr')>()),
  // Un QR de 21 modules dont seul le premier est sombre : assez pour le tracé.
  qrMatrix: (code: string) =>
    Promise.resolve({ size: 21, dark: Array.from({ length: 441 }, (_, i) => i === 0), code }),
}));

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

const codes = (n: number) =>
  store.dataset.equipment
    .map((e) => e.internalCode)
    .sort()
    .slice(0, n);

describe('L’adresse de la planche', () => {
  it('garde les codes dans l’ordre, sans doublon ni code invalide', () => {
    const href = etiquettesHref(['BAU-00011', 'BAU-00002']);
    expect(href).toBe('/etiquettes?codes=BAU-00011%2CBAU-00002');
    expect(
      readCodes(new URLSearchParams('codes=BAU-00011,x,BAU-00002,BAU-00011,<script>')),
    ).toEqual(['BAU-00011', 'BAU-00002']);
  });
});

describe('La planche d’étiquettes', () => {
  it('un QR par équipement et son code dessous, puis « Imprimer »', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderAt(etiquettesHref(['BAU-00011', 'BAU-00001']));
    expect(await screen.findByRole('heading', { name: 'Étiquettes QR' })).toBeTruthy();
    const sheet = await screen.findByRole('region', { name: 'Planche 1 sur 1' });
    expect(
      within(sheet)
        .getAllByRole('img')
        .map((i) => i.getAttribute('aria-label')),
    ).toEqual(['QR BAU-00011', 'QR BAU-00001']);
    expect(within(sheet).getByText('BAU-00011')).toBeTruthy();
    // Q58 : le nom du club des paramètres, sur chaque étiquette, sous le code.
    const labels = sheet.querySelectorAll('.etiquette-qr');
    expect([...labels].map((l) => [...l.children].map((c) => c.textContent))).toEqual([
      ['', 'BAU-00011', 'Club de démonstration'],
      ['', 'BAU-00001', 'Club de démonstration'],
    ]);
    expect(
      screen.getByText(
        '2 étiquettes sur 1 planche A4 de 160 étiquettes (10 × 16, 20 × 17,5 mm), QR de 10 mm.',
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Imprimer' }));
    expect(print).toHaveBeenCalledOnce();
    // Demande du 06/12 (H103) : les équipements de la planche passent à « étiquette imprimée ».
    expect(
      await screen.findByText(
        '2 équipements notés « étiquette imprimée ». Ils seront confirmés au premier scan par la caméra.',
      ),
    ).toBeTruthy();
    for (const code of ['BAU-00011', 'BAU-00001']) {
      expect(store.scan(code).equipment.labelState).toBe('printed');
    }
  });

  it(`au-delà de ${String(LABELS_PER_SHEET)}, une planche de plus`, async () => {
    const chosen = codes(LABELS_PER_SHEET + 1);
    renderAt(etiquettesHref(chosen));
    const first = await screen.findByRole('region', { name: 'Planche 1 sur 2' });
    const second = screen.getByRole('region', { name: 'Planche 2 sur 2' });
    expect(within(first).getAllByRole('img')).toHaveLength(LABELS_PER_SHEET);
    expect(
      within(second)
        .getAllByRole('img')
        .map((i) => i.getAttribute('aria-label')),
    ).toEqual([`QR ${chosen[LABELS_PER_SHEET] ?? ''}`]);
  });

  it('la taille du QR : 10 mm par défaut ; 24 mm, la planche passe à 24 étiquettes', async () => {
    const user = userEvent.setup();
    const router = renderAt(etiquettesHref(codes(30)));
    const sizes = await screen.findByRole('group', { name: 'Taille du QR' });
    expect(
      within(sizes)
        .getAllByRole('button')
        .map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
    ).toEqual([
      ['10 mm', 'true'],
      ['15 mm', 'false'],
      ['24 mm', 'false'],
    ]);
    expect(await screen.findByRole('region', { name: 'Planche 1 sur 1' })).toBeTruthy();
    const sheets = document.querySelector<HTMLElement>('.planches');
    expect(sheets?.style.getPropertyValue('--qr-cote')).toBe('10mm');

    await user.click(within(sizes).getByRole('button', { name: '24 mm' }));
    expect(router.state.location.search).toContain('taille=24');
    expect(await screen.findByRole('region', { name: 'Planche 2 sur 2' })).toBeTruthy();
    expect(
      screen.getByText(
        '30 étiquettes sur 2 planches A4 de 24 étiquettes (3 × 8, 70 × 37 mm), QR de 24 mm.',
      ),
    ).toBeTruthy();
    expect(
      document.querySelector<HTMLElement>('.planches')?.style.getPropertyValue('--qr-cote'),
    ).toBe('24mm');
    // Les codes restent dans l'adresse.
    expect(readCodes(new URLSearchParams(router.state.location.search))).toHaveLength(30);
  });

  it('sans equipment.write, rien à imprimer', async () => {
    asUser('J. Durand');
    renderAt(etiquettesHref(['BAU-00011']));
    expect(
      await screen.findByText("Votre profil ne permet pas d'imprimer les étiquettes."),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Imprimer' })).toBeNull();
    expect(screen.queryByRole('region', { name: /Planche/ })).toBeNull();
  });
});

describe('Le nom du club sur l’étiquette (Q58)', () => {
  it('un nom trop long se coupe sur une ligne, sans déborder de l’étiquette', () => {
    const style = document.createElement('style');
    style.textContent = app;
    document.head.append(style);
    document.body.innerHTML =
      '<div class="etiquette-qr"><span class="etiquette-qr__club">x</span></div>';
    const name = document.querySelector<HTMLElement>('.etiquette-qr__club');
    if (!name) throw new Error('nom absent');
    const css = getComputedStyle(name);
    expect([css.whiteSpace, css.overflow, css.textOverflow, css.maxWidth]).toEqual([
      'nowrap',
      'hidden',
      'ellipsis',
      '100%',
    ]);
    style.remove();
    document.body.innerHTML = '';
  });
});

describe('Depuis la sélection de l’inventaire', () => {
  it('« Imprimer les étiquettes » ouvre la planche des équipements cochés, dans l’ordre', async () => {
    // L'administrateur, sans habilitation EPI : « Imprimer les étiquettes » seul.
    asUser('A. Leroy');
    const user = userEvent.setup();
    const router = renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Sélectionner' }));
    const print = screen.getByRole('button', { name: 'Imprimer les étiquettes' });
    expect(print.hasAttribute('disabled')).toBe(true);
    const [a, b] = codes(2);
    for (const code of [b, a]) {
      await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${code ?? ''}`) }));
    }
    await user.click(print);
    expect(router.state.location.pathname).toBe('/etiquettes');
    // L'ordre est celui de la liste, comme pour « Contrôler ».
    expect(readCodes(new URLSearchParams(router.state.location.search))).toEqual([a, b]);
    expect(await screen.findByRole('region', { name: 'Planche 1 sur 1' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe('/inventaire');
  });
});
