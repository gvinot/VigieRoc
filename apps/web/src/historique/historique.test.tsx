// @vitest-environment jsdom
/**
 * L'historique d'un équipement (P2, étape 3 ; INV-02, onglet Historique ; OPS-12 ; H106), le
 * contrôle consulté (H107) et l'historique sous l'anomalie (P8, étape 1), sur l'API simulée.
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';
import { JOURNAL_AJOUT_SEUL, famillesPresentes } from './texte';

const today = isoDate('2026-12-02');
const store = new MockStore(today);
const server = setupServer(...createHandlers(store));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  store.reset(today);
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  server.close();
});

function renderAt(entries: readonly string[]) {
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [...entries],
    initialIndex: entries.length - 1,
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const code = (id: keyof typeof store.dataset.scenarios, index = 0) => {
  const c = store.dataset.scenarios[id].equipmentCodes[index];
  if (!c) throw new Error(id);
  return c;
};

/** Les lignes de l'historique, dans l'ordre de l'écran. */
const lignes = async () =>
  within(await screen.findByRole('list', { name: 'Historique' })).getAllByRole('listitem');

describe('Historique d’un équipement (OPS-12, H106)', () => {
  it('« Voir l’historique » ouvre l’écran titré avec le code ; Retour mène à la fiche', async () => {
    const user = userEvent.setup();
    const c = code('S4');
    const router = renderAt([`/fiche/${c}`]);
    await user.click(await screen.findByRole('link', { name: "Voir l'historique" }));
    expect(router.state.location.pathname).toBe(`/equipement/${c}/historique`);
    expect(await screen.findByRole('heading', { level: 1, name: c })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe(`/fiche/${c}`);
  });

  it('ouvert directement, Retour mène à la fiche', async () => {
    const user = userEvent.setup();
    const c = code('S4');
    const router = renderAt([`/equipement/${c}/historique`]);
    await lignes();
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe(`/fiche/${c}`);
  });

  it('une ligne par événement, du plus récent au plus ancien : type, auteur ou « Automatique », phrase', async () => {
    renderAt([`/equipement/${code('S4')}/historique`]);
    const items = await lignes();
    const eq = store.scan(code('S4')).equipment;
    const total = store.dataset.events.filter((e) => e.equipmentId === eq.id).length;
    expect(items).toHaveLength(total);
    // Le plus récent d'abord : la remise en service suit le contrôle conforme (RM-05).
    expect(items[0]?.textContent).toMatch(/Remise en service · C\. Martin/);
    expect(items[0]?.textContent).toContain('Immobilisé → Autorisé. Motif : Contrôle conforme.');
    expect(items.at(-1)?.textContent).toMatch(/Mise en service/);
    const recalcul = items.find((li) => li.textContent.includes('Date limite recalculée'));
    expect(recalcul?.textContent).toMatch(/Date limite recalculée · Automatique/);
    expect(recalcul?.textContent).toMatch(/Date limite : .+ → .+\./);
    const remplacement = items.find((li) => li.textContent.includes('Composant remplacé'));
    expect(remplacement?.textContent).toContain(`${code('S4', 1)} remplacé par ${code('S4', 2)}.`);
  });

  it('demande du 06/12 (H110) : la règle du journal est derrière le bouton i du titre', async () => {
    const user = userEvent.setup();
    renderAt([`/equipement/${code('S4')}/historique`]);
    await lignes();
    const regle = screen.getByText(JOURNAL_AJOUT_SEUL);
    expect(regle.hidden).toBe(true);
    const info = screen.getByRole('button', {
      name: 'Afficher la règle du journal : il ne s’efface jamais',
    });
    expect(info.getAttribute('aria-expanded')).toBe('false');
    await user.click(info);
    expect(regle.hidden).toBe(false);
    expect(info.getAttribute('aria-expanded')).toBe('true');
    expect(info.getAttribute('aria-label')).toBe(
      'Masquer la règle du journal : il ne s’efface jamais',
    );
    await user.click(info);
    expect(regle.hidden).toBe(true);
  });

  it.each<[string, string, number]>([
    ['S4, une dégaine réparée', 'S4', 0],
    ['S1, un mouvement corrigé', 'S1', 1],
    ['S13, un casque neuf', 'S13', 0],
  ])(
    'demande du 06/12 (H110) : « Tous », puis une puce par famille présente (%s)',
    async (_, scenario, index) => {
      const c = code(scenario as keyof typeof store.dataset.scenarios, index);
      renderAt([`/equipement/${c}/historique`]);
      await lignes();
      const eq = store.scan(c).equipment;
      const presents = store.dataset.events
        .filter((e) => e.equipmentId === eq.id)
        .map((e) => e.eventType);
      const groupe = screen.getByRole('group', { name: 'Filtrer le journal' });
      const puces = within(groupe)
        .getAllByRole('button')
        .map((b) => b.textContent);
      expect(puces).toEqual(['Tous', ...famillesPresentes(presents).map((f) => f.label)]);
    },
  );

  it('S1 a sa puce Corrections ; S4, sans correction, ne l’a pas', async () => {
    renderAt([`/equipement/${code('S4')}/historique`]);
    await lignes();
    expect(screen.queryByRole('button', { name: 'Corrections' })).toBeNull();
    cleanup();
    renderAt([`/equipement/${code('S1', 1)}/historique`]);
    expect(await screen.findByRole('button', { name: 'Corrections' })).toBeTruthy();
  });

  it('les puces filtrent, une à la fois', async () => {
    const user = userEvent.setup();
    renderAt([`/equipement/${code('S4')}/historique`]);
    const tous = await screen.findByRole('button', { name: 'Tous' });
    expect(tous.getAttribute('aria-pressed')).toBe('true');
    await lignes();

    await user.click(screen.getByRole('button', { name: 'Contrôles' }));
    expect(screen.getByRole('button', { name: 'Contrôles' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(tous.getAttribute('aria-pressed')).toBe('false');
    await screen.findAllByText(/^Contrôle$/);
    for (const li of await lignes()) {
      // H110 : « Contrôle · auteur · résultat », sans le nombre de points conformes.
      expect(li.textContent).toMatch(/Contrôle · [^·]+ · (Conforme|Non conforme)/);
      expect(li.textContent).not.toMatch(/points? conformes?/);
    }

    await user.click(screen.getByRole('button', { name: 'Anomalies et décisions' }));
    for (const li of await lignes()) expect(li.textContent).not.toMatch(/Contrôle ·/);
    await user.click(tous);
    expect(tous.getAttribute('aria-pressed')).toBe('true');
  });

  it('H110 : un contrôle conforme montre « (Prochain : …) » après sa date, et son résultat après l’auteur', async () => {
    const user = userEvent.setup();
    renderAt([`/equipement/${code('S4')}/historique`]);
    await user.click(await screen.findByRole('button', { name: 'Contrôles' }));
    const items = await lignes();
    const conforme = items.find((li) => li.textContent.includes('· Conforme'));
    expect(conforme?.textContent).toMatch(
      /^\d\d\/\d\d\/\d{4}.* \(Prochain\s: \d\d\/\d\d\/\d{4}\)Contrôle · [^·]+ · Conforme/,
    );
    const nonConforme = items.find((li) => li.textContent.includes('· Non conforme'));
    if (nonConforme) expect(nonConforme.textContent).not.toContain('Prochain');
  });

  it('RM-07 : la correction dit ce qu’elle annule ; le mouvement annulé reste, marqué, « Non scannée » (S1)', async () => {
    renderAt([`/equipement/${code('S1', 1)}/historique`]);
    const items = await lignes();
    const correction = items.find((li) => li.textContent.includes('Correction · L. Petit'));
    expect(correction?.textContent).toMatch(
      /Annule « Mouvement » du \d\d\/\d\d\/\d{4}\. Motif : Saisi sur le mauvais équipement/,
    );
    const mouvement = items.find((li) => li.textContent.includes('Mouvement · L. Petit'));
    expect(mouvement?.textContent).toContain('Annulé');
    expect(mouvement?.textContent).toContain(
      'Aplemont · Local matériel → Aplemont · Coffre. Non scannée.',
    );
  });

  it('une ligne de contrôle mène au contrôle, qui revient à l’historique', async () => {
    const user = userEvent.setup();
    const c = code('S5');
    const router = renderAt([`/fiche/${c}`, `/equipement/${c}/historique`]);
    await user.click(await screen.findByRole('button', { name: 'Contrôles' }));
    const [dernier] = await screen.findAllByRole('link', { name: 'Voir le contrôle' });
    if (!dernier) throw new Error('aucun contrôle');
    await user.click(dernier);
    expect(router.state.location.pathname).toMatch(new RegExp(`^/equipement/${c}/controles/`));
    expect(await screen.findByText('Contrôle périodique · Non conforme')).toBeTruthy();
    expect(screen.getByText(/11 points/)).toBeTruthy();
    // L'observation, puis le commentaire du point non conforme.
    expect(screen.getAllByText('Mousqueton côté corde : le doigt ne se referme plus')).toHaveLength(
      2,
    );
    expect(screen.getByRole('link', { name: "Voir l'anomalie" })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(router.state.location.pathname).toBe(`/equipement/${c}/historique`);
  });

  it('l’emprunt d’une sortie officielle mène à la sortie ; sans borrower.read, pas de nom (S9)', async () => {
    renderAt([`/equipement/${code('S9')}/historique`]);
    const items = await lignes();
    const emprunt = items.find((li) => li.textContent.includes('Emprunt · '));
    expect(emprunt?.textContent).toMatch(/sortie « .+ », retour prévu le/);
    expect(
      within(emprunt ?? document.body).getByRole('link', { name: 'Voir la sortie' }),
    ).toBeTruthy();
  });

  it('« Étiquette manquante » sur la fiche s’écrit au journal sous son propre type (H104)', async () => {
    const user = userEvent.setup();
    const eq = store.dataset.equipment.find(
      (e) =>
        e.parentEquipmentId === undefined &&
        e.safetyStatus !== 'disposed' &&
        store.scan(e.internalCode).equipment.labelState === 'confirmed',
    );
    if (!eq) throw new Error('aucune étiquette confirmée');
    const c = eq.internalCode;
    renderAt([`/fiche/${c}`]);
    await user.click(await screen.findByRole('button', { name: 'Étiquette manquante' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Marquer manquante' }),
    );
    await screen.findByText(/revient dans « À étiqueter »/);
    await user.click(screen.getByRole('link', { name: "Voir l'historique" }));
    const [premiere] = await lignes();
    expect(premiere?.textContent).toMatch(/Étiquette manquante · A\. Roux/);
    expect(premiere?.textContent).toMatch(
      /notée manquante : l'équipement revient dans « À étiqueter »\./,
    );
  });
});

describe('P8, étape 1 : l’anomalie montre l’historique de l’équipement', () => {
  it('les trois derniers événements, puis le lien vers l’historique complet (S12)', async () => {
    const user = userEvent.setup();
    const c = code('S12');
    const anomaly = store.dataset.anomalies.find(
      (a) => a.equipmentId === store.scan(c).equipment.id && a.status === 'decided',
    );
    if (!anomaly) throw new Error('anomalie');
    const router = renderAt([`/anomalies/${anomaly.id}`]);
    const liste = await screen.findByRole('list', { name: 'Derniers événements' });
    const items = within(liste).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toMatch(/Rebut proposé · C\. Martin/);
    await user.click(screen.getByRole('link', { name: "Voir tout l'historique" }));
    expect(router.state.location.pathname).toBe(`/equipement/${c}/historique`);
  });
});
