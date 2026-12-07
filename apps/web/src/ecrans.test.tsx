// @vitest-environment jsdom
/**
 * Parcours OPS-01 et OPS-02 sur l'API simulée : saisir un code, lire la fiche rapide, passer à
 * l'unité voisine, finir la série de l'emplacement puis du site, suivre la liste de l'inventaire
 * (décision du 04/12). Les gestes au doigt se vérifient sur téléphone ; ici, les boutons de la
 * barre Voisins, qui font la même chose.
 */
import { isoDate } from '@app/domain';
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
import { ligneInventaire } from './test/inventaire';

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

  it('passe à l’unité suivante du même emplacement, qui devient « Non scannée »', async () => {
    const user = userEvent.setup();
    renderAt('/fiche/BAU-00001', { access: 'scan' });

    const voisins = await screen.findByRole('button', { name: 'BAU-00002, unité suivante' });
    expect(
      screen.getByRole('button', { name: 'Premier, première unité de la série' }),
    ).toBeTruthy();
    await user.click(voisins);

    expect(await screen.findByRole('heading', { name: 'BAU-00002' })).toBeTruthy();
    expect(screen.getByText('Non scannée')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'BAU-00001, unité précédente' })).toBeTruthy();
    // Le rebuté BAU-00005 est sauté : après BAU-00002, BAU-00007, au Placard sortie aussi.
    expect(await screen.findByRole('button', { name: 'BAU-00007, unité suivante' })).toBeTruthy();
  });

  it('en fin d’emplacement, propose le reste du site', async () => {
    const user = userEvent.setup();
    renderAt('/fiche/BAU-00007', { access: 'scan' });

    expect(await screen.findByText('Dernière unité de Louis Blanc · Placard sortie')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Dernier, dernière unité de la série' }),
    ).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /Continuer sur Louis Blanc$/ }));

    expect(await screen.findByRole('heading', { name: 'BAU-00003' })).toBeTruthy();
    // L'option reste active : on peut revenir au Placard sortie.
    expect(await screen.findByRole('button', { name: 'BAU-00007, unité précédente' })).toBeTruthy();
  });

  it('en fin de site, propose de continuer sur l’autre site', async () => {
    const user = userEvent.setup();
    const placard = store.dataset.locations.find((l) => l.name === 'Placard sortie');
    renderAt('/fiche/BAU-00006', {
      access: 'scan',
      series: {
        originSiteId: placard?.siteId,
        originLocationId: placard?.id,
        includeOtherLocations: true,
        includeOtherSites: false,
        showDisposed: false,
      },
    });

    expect(await screen.findByText('Dernière unité du site Louis Blanc')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /Continuer sur Aplemont/ }));
    expect(await screen.findByRole('heading', { name: 'BAU-00008' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'BAU-00006, unité précédente' })).toBeTruthy();
  });

  it('les options du glissement s’ouvrent dans « Plus d’actions » ; les paliers s’ajoutent', async () => {
    const user = userEvent.setup();
    renderAt('/fiche/BAU-00007', { access: 'scan' });

    await user.click(await screen.findByRole('button', { name: "Plus d'actions" }));
    const sheet = screen.getByRole('dialog', { name: "Plus d'actions" });
    expect(within(sheet).getAllByRole('switch')).toHaveLength(3);
    const otherLocations = within(sheet).getByRole('switch', {
      name: 'Inclure les autres emplacements',
    });
    const otherSites = within(sheet).getByRole('switch', { name: 'Inclure les autres sites' });
    expect(
      within(sheet).getByText('Après Placard sortie, continuer sur le reste de Louis Blanc.'),
    ).toBeTruthy();
    expect(
      within(sheet).getByText(
        'Après Louis Blanc, continuer sur Aplemont, Descartes, Gonneville-la-Mallet, Saint Jo, Simone Veil.',
      ),
    ).toBeTruthy();
    expect(otherLocations.getAttribute('aria-checked')).toBe('false');

    // Les autres sites comprennent tout le site d'origine.
    await user.click(otherSites);
    expect(otherSites.getAttribute('aria-checked')).toBe('true');
    expect(otherLocations.getAttribute('aria-checked')).toBe('true');
    // Retirer les autres emplacements retire aussi les autres sites.
    await user.click(otherLocations);
    expect(otherSites.getAttribute('aria-checked')).toBe('false');
    await user.click(otherLocations);

    await user.click(within(sheet).getByRole('button', { name: 'Fermer' }));
    expect(await screen.findByRole('button', { name: 'BAU-00003, unité suivante' })).toBeTruthy();
    expect(screen.queryByText('Dernière unité de Louis Blanc · Placard sortie')).toBeNull();
  });
});

describe('Fiche ouverte depuis l’inventaire filtré (OPS-02, décision du 04/12)', () => {
  it('le glissement suit la liste, tous types confondus ; la place et le filtre sont affichés', async () => {
    const user = userEvent.setup();
    const lb = store.dataset.sites.find((s) => s.name === 'Louis Blanc')?.id ?? '';
    const page = store.listEquipment({ siteId: [lb], limit: 200 });
    const codes = page.items.map((i) => i.code);
    const last = codes.filter((c) => c.startsWith('BAU-')).at(-1) ?? '';
    const at = codes.indexOf(last);
    const after = codes[at + 1] ?? '';
    const total = String(page.total);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider
          router={createMemoryRouter(appRoutes, { initialEntries: [`/inventaire?siteId=${lb}`] })}
        />
      </QueryClientProvider>,
    );
    const row = await ligneInventaire(last);
    await user.click(row);

    expect(await screen.findByRole('heading', { name: last })).toBeTruthy();
    expect(screen.getByText('Non scannée')).toBeTruthy();
    expect(
      await screen.findByText(`${String(at + 1)} sur ${total} · Filtre : Louis Blanc`),
    ).toBeTruthy();
    // Depuis l'inventaire, les options de la série n'ont pas d'objet.
    expect(screen.queryByRole('button', { name: "Plus d'actions" })).toBeNull();

    // L'unité suivante de la liste est d'un autre type.
    expect(after.startsWith('BAU-')).toBe(false);
    await user.click(await screen.findByRole('button', { name: `${after}, unité suivante` }));
    expect(await screen.findByRole('heading', { name: after })).toBeTruthy();
    expect(screen.getByText('Non scannée')).toBeTruthy();
    expect(
      await screen.findByText(`${String(at + 2)} sur ${total} · Filtre : Louis Blanc`),
    ).toBeTruthy();
    expect(await screen.findByRole('button', { name: `${last}, unité précédente` })).toBeTruthy();
  });
});

describe('L’écran d’ouverture (demande du club du 07/12)', () => {
  it('l’application s’ouvre sur l’Accueil ; le scanner reste au centre de la barre du bas', async () => {
    const user = userEvent.setup();
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Accueil' })).toBeTruthy();
    const barre = screen.getByRole('navigation', { name: 'Navigation principale' });
    await user.click(within(barre).getByRole('button', { name: 'Scanner' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Scanner' })).toBeTruthy();
  });
});

describe('Le bouton Retour de l’en-tête (demande du 06/12, H99)', () => {
  const header = () => screen.getByRole('banner');

  it.each([
    ['/accueil', 'Accueil'],
    ['/inventaire', 'Inventaire'],
    ['/operations', 'Files de travail'],
    ['/plus', 'Plus'],
  ])(
    '%s, une racine de la barre du bas : pas de Retour, le logo PeakMat (décision du 06/12)',
    async (path, title) => {
      renderAt(path);
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
      expect(within(header()).queryByRole('button', { name: 'Retour' })).toBeNull();
      expect(within(header()).getByRole('img', { name: 'PeakMat' })).toBeTruthy();
    },
  );

  it.each([
    ['/scanner', 'Accueil'],
    ['/fiche/BAU-00001', 'Inventaire'],
    ['/etiquettes', 'Inventaire'],
    ['/demonstration', 'Plus'],
  ])('%s, ouvert directement : Retour mène à l’écran parent (%s)', async (path, parent) => {
    const user = userEvent.setup();
    renderAt(path);
    await user.click(await within(header()).findByRole('button', { name: 'Retour' }));
    expect(await screen.findByRole('heading', { level: 1, name: parent })).toBeTruthy();
  });

  it('depuis l’inventaire, Retour revient à l’inventaire et à ses filtres', async () => {
    const user = userEvent.setup();
    const lb = store.dataset.sites.find((s) => s.name === 'Louis Blanc')?.id ?? '';
    const router = createMemoryRouter(appRoutes, { initialEntries: [`/inventaire?siteId=${lb}`] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const code = store.listEquipment({ siteId: [lb], limit: 1 }).items[0]?.code ?? '';
    await user.click(await ligneInventaire(code));
    expect(await screen.findByRole('heading', { name: code })).toBeTruthy();
    await user.click(within(header()).getByRole('button', { name: 'Retour' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Inventaire' })).toBeTruthy();
    expect(router.state.location.search).toBe(`?siteId=${lb}`);
  });
});

describe('« Étiquette manquante » sur la fiche (demandes du 06/12, H104, H110)', () => {
  const confirmedCode = () => {
    const eq = store.dataset.equipment.find(
      (e) =>
        e.parentEquipmentId === undefined &&
        e.safetyStatus !== 'disposed' &&
        store.scan(e.internalCode).equipment.labelState === 'confirmed',
    );
    if (!eq) throw new Error('aucune étiquette confirmée');
    return eq.internalCode;
  };

  it('avec equipment.write : l’équipement revient « à étiqueter », le verdict ne change pas', async () => {
    const user = userEvent.setup();
    const code = confirmedCode();
    renderAt(`/fiche/${code}`);
    const before = await verdictTitle();
    await user.click(await screen.findByRole('button', { name: 'Étiquette manquante' }));
    // Demande du 06/12 (H110) : une feuille demande confirmation.
    const feuille = screen.getByRole('dialog', {
      name: `Marquer l’étiquette de ${code} comme manquante ?`,
    });
    expect(within(feuille).getByText('Elle repassera « à étiqueter ».')).toBeTruthy();
    await user.click(within(feuille).getByRole('button', { name: 'Marquer manquante' }));
    expect(
      await screen.findByText(`Étiquette notée manquante : ${code} revient dans « À étiqueter ».`),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Étiquette manquante' })).toBeNull();
    expect(await verdictTitle()).toBe(before);
    expect(store.scan(code).equipment.labelState).toBe('unlabeled');
  });

  it('demande du 06/12 (H110) : « Annuler » ne fait rien', async () => {
    const user = userEvent.setup();
    const code = confirmedCode();
    renderAt(`/fiche/${code}`);
    await user.click(await screen.findByRole('button', { name: 'Étiquette manquante' }));
    const feuille = screen.getByRole('dialog');
    await user.click(within(feuille).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Étiquette manquante' })).toBeTruthy();
    expect(store.scan(code).equipment.labelState).toBe('confirmed');
    const eq = store.scan(code).equipment;
    expect(
      store.dataset.events.some((e) => e.equipmentId === eq.id && e.eventType === 'label_missing'),
    ).toBe(false);
  });

  it('un lecteur ne la voit pas', async () => {
    const code = confirmedCode();
    const reader = store.dataset.users.find((u) => u.displayName === 'J. Durand');
    const editor = store.dataset.users.find((u) => u.displayName === 'A. Roux');
    if (!reader || !editor) throw new Error('profils');
    store.setUser(reader.id);
    try {
      renderAt(`/fiche/${code}`);
      expect(await screen.findByRole('heading', { name: code })).toBeTruthy();
      await verdictTitle();
      expect(screen.queryByRole('button', { name: 'Étiquette manquante' })).toBeNull();
    } finally {
      store.setUser(editor.id);
    }
  });
});
