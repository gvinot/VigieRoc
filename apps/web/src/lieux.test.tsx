// @vitest-environment jsdom
/**
 * Lieux du registre du club (Q48), sur l'API simulée : le carré du composant Lieu, de la couleur
 * du lieu (H39), devant le nom du lieu dans les lignes de l'inventaire, la fiche, la feuille
 * Filtres, les puces des filtres en cours et le choix du site à la création.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './api/queries';
import { createHandlers } from './mock/handlers';
import { MockStore } from './mock/store';
import { appRoutes } from './routes';

const today = isoDate('2026-12-02');
const now = new Date('2026-12-02T17:10:00.000Z');
const store = new MockStore(today, () => now);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.useFakeTimers({ toFake: ['Date'], now });
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  vi.useRealTimers();
  server.close();
});

function renderAt(path: string) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
}

const siteId = (name: string) => store.dataset.sites.find((s) => s.name === name)?.id ?? '';

/** Le repère de lieu d'un élément : sa couleur, et le texte qui suit le carré. */
function lieu(element: HTMLElement) {
  const mark = element.classList.contains('ep-lieu')
    ? element
    : element.querySelector<HTMLElement>('.ep-lieu');
  if (!mark) throw new Error('Pas de repère de lieu');
  const square = mark.querySelector('.ep-lieu__carre');
  return {
    color: mark.style.getPropertyValue('--lieu-couleur'),
    // Le carré vient avant le nom, et la couleur seule ne dit rien : il est caché.
    squareFirst: mark.firstElementChild === square,
    squareHidden: (square?.closest('[aria-hidden="true"]') ?? null) !== null,
    text: mark.textContent,
  };
}

describe('Le carré Lieu, de la couleur du lieu (H39)', () => {
  it.each([
    // équipement, ligne de l'inventaire, couleur
    ['BAU-00001', 'Louis Blanc · Placard sortie', 'vieux-rose'],
    ['BAU-00003', 'Louis Blanc', 'sarcelle'],
    ['BAU-00011', 'Aplemont · Local matériel', 'ardoise'],
    ['CAS-00027', 'Descartes · Malle ouverture', 'prune'],
    ['BAU-00021', 'Gonneville-la-Mallet', 'lavande'],
  ])('ligne de l’inventaire, %s : %s en %s', async (code, place, color) => {
    renderAt(`/inventaire?q=${code}`);
    const row = await screen.findByRole('link', { name: new RegExp(`^${code}`) });
    expect(lieu(row)).toEqual({
      color: `var(--lieu-${color})`,
      squareFirst: true,
      squareHidden: true,
      text: place,
    });
  });

  it('la fiche : le carré devant le site et l’emplacement', async () => {
    renderAt('/fiche/BAU-00001');
    const heading = await screen.findByRole('heading', { name: 'Baudrier réglable, taille M' });
    const place = within(heading.parentElement ?? document.body).getByText(
      'Louis Blanc · Placard sortie',
    );
    expect(lieu(place)).toMatchObject({ color: 'var(--lieu-vieux-rose)', squareFirst: true });
  });

  it('la feuille Filtres : chaque site avec sa couleur', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire');
    await user.click(await screen.findByRole('button', { name: 'Filtres' }));
    const sheet = screen.getByRole('dialog', { name: 'Filtres' });
    const group = within(sheet).getByRole('group', { name: 'Site' });
    const chips = within(group).getAllByRole('button');
    expect(chips.map((c) => [c.textContent, lieu(c).color])).toEqual([
      ['Aplemont', 'var(--lieu-indigo)'],
      ['Descartes', 'var(--lieu-moutarde)'],
      ['Gonneville-la-Mallet', 'var(--lieu-lavande)'],
      ['Louis Blanc', 'var(--lieu-sarcelle)'],
      ['Saint Jo', 'var(--lieu-mousse)'],
      ['Simone Veil', 'var(--lieu-framboise)'],
    ]);
  });

  it('la puce du filtre en cours : le site avec sa couleur, comme la planche', async () => {
    renderAt(`/inventaire?siteId=${siteId('Gonneville-la-Mallet')}`);
    const chip = await screen.findByRole('button', {
      name: 'Retirer le filtre Gonneville-la-Mallet',
    });
    expect(lieu(chip)).toMatchObject({ color: 'var(--lieu-lavande)', squareFirst: true });
    // Les autres puces n'ont pas de carré : il est réservé aux lieux.
    cleanup();
    renderAt('/inventaire?safetyStatus=immobilized');
    const other = await screen.findByRole('button', { name: 'Retirer le filtre Immobilisé' });
    expect(other.querySelector('.ep-lieu')).toBeNull();
  });

  it('la création : le carré du site choisi devant le menu', async () => {
    const user = userEvent.setup();
    renderAt('/inventaire/nouveau');
    await screen.findByRole('option', { name: 'Saint Jo' });
    const select = screen.getByLabelText('Site');
    const box = select.parentElement;
    if (!box) throw new Error('Pas de boîte');
    // Aucun site choisi : pas de carré.
    expect(box.querySelector('.ep-lieu')).toBeNull();
    await user.selectOptions(select, 'Saint Jo');
    expect(lieu(box)).toMatchObject({ color: 'var(--lieu-mousse)', squareHidden: true });
    expect(box.querySelector('.ep-lieu')?.nextElementSibling).toBe(select);
    await user.selectOptions(select, 'Simone Veil');
    expect(lieu(box).color).toBe('var(--lieu-framboise)');
  });
});
