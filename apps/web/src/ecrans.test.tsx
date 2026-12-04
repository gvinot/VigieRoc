// @vitest-environment jsdom
/**
 * Parcours OPS-01 et OPS-02 sur l'API simulée : saisir un code, lire la fiche rapide, passer à
 * l'unité voisine, finir la série du site. Les gestes au doigt se vérifient sur téléphone ; ici,
 * les boutons de la barre Voisins, qui font la même chose.
 */
import { isoDate, parseInternalCode } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createQueryClient } from './api/queries';
import { createHandlers } from './mock/handlers';
import { MockStore } from './mock/store';
import { appRoutes } from './routes';

const store = new MockStore(isoDate('2026-12-02'));
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  server.close();
});

function renderAt(path: string, state?: unknown) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider
        router={createMemoryRouter(appRoutes, { initialEntries: [{ pathname: path, state }] })}
      />
    </QueryClientProvider>,
  );
}

const verdictTitle = async () =>
  (await screen.findByRole('region', { name: 'Verdict' })).querySelector('.ep-verdict__titre')
    ?.textContent;

/** Les baudriers actifs d'un site, dans l'ordre des numéros. */
function harnessesOf(siteName: string): string[] {
  const site = store.dataset.sites.find((s) => s.name === siteName);
  return store.dataset.equipment
    .filter(
      (e) =>
        e.siteId === site?.id &&
        e.internalCode.startsWith('BAU-') &&
        e.safetyStatus !== 'disposed' &&
        e.parentEquipmentId === undefined,
    )
    .map((e) => e.internalCode)
    .sort((a, b) => (parseInternalCode(a)?.number ?? 0) - (parseInternalCode(b)?.number ?? 0));
}

describe('Scanner (OPS-01)', () => {
  it('sans caméra, invite à saisir le code', async () => {
    renderAt('/scanner');
    expect(await screen.findByText(/Caméra indisponible/)).toBeTruthy();
  });

  it('une saisie approximative ouvre la fiche, marquée « Scannée »', async () => {
    const user = userEvent.setup();
    renderAt('/scanner');
    await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
    await user.type(screen.getByLabelText("Code de l'équipement"), 'bau 1');
    await user.click(screen.getByRole('button', { name: 'Ouvrir la fiche' }));

    expect(await screen.findByRole('heading', { name: 'BAU-00001' })).toBeTruthy();
    expect(screen.getByText('Scannée')).toBeTruthy();
    expect(await verdictTitle()).toBe('Fin de vie proche');
  });

  it('un code inconnu reste sur la saisie, avec la raison', async () => {
    const user = userEvent.setup();
    renderAt('/scanner');
    await user.click(screen.getByRole('button', { name: /Saisir le code/ }));
    await user.type(screen.getByLabelText("Code de l'équipement"), 'BAU-99999');
    await user.click(screen.getByRole('button', { name: 'Ouvrir la fiche' }));

    expect(
      await screen.findByText(/Aucun équipement BAU-99999 dans l'inventaire\. Vérifiez le code/),
    ).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Saisir le code' })).toBeTruthy();
  });
});

describe('Fiche rapide (OPS-02)', () => {
  it('dans l’ordre du design system : nom, verdict, trois pastilles, actions', async () => {
    renderAt('/fiche/BAU-00001', { access: 'scan' });
    expect(
      await screen.findByRole('heading', { name: 'Baudrier réglable, taille M' }),
    ).toBeTruthy();
    expect(screen.getByText('Louis Blanc · Placard sortie')).toBeTruthy();
    expect(screen.getByText('Autorisé')).toBeTruthy();
    expect(screen.getByText('Disponible')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Prêter' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Signaler une anomalie' })).toBeTruthy();
  });

  it('la consigne est repliée, le bouton i la déplie', async () => {
    const user = userEvent.setup();
    renderAt('/fiche/BAU-00011', { access: 'scan' });
    const info = await screen.findByRole('button', { name: 'Afficher la consigne' });
    const consigne = screen.getByText('Ne pas utiliser ni prêter avant le contrôle.');
    expect(consigne.hidden).toBe(true);
    await user.click(info);
    expect(consigne.hidden).toBe(false);
    expect(screen.getByRole('button', { name: 'Masquer la consigne' })).toBeTruthy();
  });

  it('le bouton principal suit le verdict : retour pour un équipement emprunté', async () => {
    renderAt('/fiche/RAQ-00213', { access: 'scan' });
    expect(await screen.findByRole('button', { name: 'Enregistrer le retour' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Prêter' })).toBeNull();
  });

  it('pas de bouton Prêter quand la réponse Prêter est Non (S1)', async () => {
    renderAt('/fiche/BAU-00011', { access: 'scan' });
    expect(await screen.findByRole('button', { name: 'Contrôler' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Prêter' })).toBeNull();
  });

  it('une fiche ouverte sans scan connu est « Non scannée » (R22)', async () => {
    renderAt('/fiche/BAU-00001');
    expect(await screen.findByText('Non scannée')).toBeTruthy();
  });

  it('passe à l’unité suivante du site, qui devient « Non scannée »', async () => {
    const user = userEvent.setup();
    const [first, second] = harnessesOf('Louis Blanc');
    if (!first || !second) throw new Error('Pas assez de baudriers');
    renderAt(`/fiche/${first}`, { access: 'scan' });

    const voisins = await screen.findByRole('button', { name: `Unité suivante, ${second}` });
    expect(screen.getByRole('button', { name: 'Première unité de la série' })).toBeTruthy();
    await user.click(voisins);

    expect(await screen.findByRole('heading', { name: second })).toBeTruthy();
    expect(screen.getByText('Non scannée')).toBeTruthy();
    expect(await screen.findByRole('button', { name: `Unité précédente, ${first}` })).toBeTruthy();
  });

  it('en fin de série du site, propose de continuer sur l’autre site', async () => {
    const user = userEvent.setup();
    const last = harnessesOf('Louis Blanc').at(-1);
    const firstElsewhere = harnessesOf('Aplemont')[0];
    if (!last || !firstElsewhere) throw new Error('Série vide');
    renderAt(`/fiche/${last}`, { access: 'scan' });

    expect(await screen.findByText('Dernière unité du site Louis Blanc')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dernière unité de la série' })).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /Continuer sur Aplemont/ }));

    expect(await screen.findByRole('heading', { name: firstElsewhere })).toBeTruthy();
    // L'option reste active : on peut revenir sur Louis Blanc.
    expect(await screen.findByRole('button', { name: `Unité précédente, ${last}` })).toBeTruthy();
  });

  it('les options du glissement s’ouvrent dans « Plus d’actions »', async () => {
    const user = userEvent.setup();
    const last = harnessesOf('Louis Blanc').at(-1);
    if (!last) throw new Error('Série vide');
    renderAt(`/fiche/${last}`, { access: 'scan' });

    await user.click(await screen.findByRole('button', { name: "Plus d'actions" }));
    const sheet = screen.getByRole('dialog', { name: "Plus d'actions" });
    const otherSites = within(sheet).getByRole('switch', { name: 'Inclure les autres sites' });
    expect(otherSites.getAttribute('aria-checked')).toBe('false');
    expect(
      within(sheet).getByText(
        'Après Louis Blanc, continuer sur Aplemont, Descartes, Gonneville-la-Mallet, Saint Jo, Simone Veil.',
      ),
    ).toBeTruthy();

    await user.click(otherSites);
    expect(otherSites.getAttribute('aria-checked')).toBe('true');
    await user.click(within(sheet).getByRole('button', { name: 'Fermer' }));
    expect(await screen.findByRole('button', { name: /^Unité suivante, BAU-/ })).toBeTruthy();
    expect(screen.queryByText('Dernière unité du site Louis Blanc')).toBeNull();
  });
});
