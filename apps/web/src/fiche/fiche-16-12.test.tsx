// @vitest-environment jsdom
/**
 * Décisions du 16/12, sur l'API simulée : « Modifier l'équipement » depuis la fiche (RM-34 : une
 * date qui lève une fin de vie met l'équipement « À contrôler »), la durée de vie d'un type EPI
 * créé sur téléphone ([HYPOTHÈSE H217]), « Déplacer » depuis la fiche (OPS-10) et
 * « Enregistrer le retour » depuis la fiche d'une sortie (Q94, [HYPOTHÈSE H219]).
 */
import { isoDate } from '@app/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queries';
import { createHandlers } from '../mock/handlers';
import { MockStore } from '../mock/store';
import { appRoutes } from '../routes';

const today = isoDate('2026-12-16');
const now = new Date('2026-12-16T10:15:00.000Z');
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

function asUser(displayName: string) {
  const user = store.dataset.users.find((u) => u.displayName === displayName);
  if (!user) throw new Error(displayName);
  store.setUser(user.id);
}

const row = (code: string) => {
  const found = store.dataset.equipment.find((e) => e.internalCode === code);
  if (!found) throw new Error(code);
  return found;
};

describe('Modifier l’équipement, depuis la fiche (equipment.write)', () => {
  it('RM-34 (V7) : la fabrication corrigée lève la fin de vie ; l’équipement passe « À contrôler »', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/inventaire', '/fiche/BAU-00002']);
    await user.click(await screen.findByRole('button', { name: "Modifier l'équipement" }));
    expect(router.state.location.pathname).toBe('/equipement/BAU-00002/modifier');
    const group = await screen.findByRole('group', { name: 'Date de fabrication' });
    await user.click(within(group).getByRole('button', { name: 'Mois' }));
    fireEvent.change(within(group).getByLabelText('Le mois'), { target: { value: '2024-03' } });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('heading', { name: 'BAU-00002 est modifié' })).toBeTruthy();
    expect(screen.getByText('Fin de vie levée par une modification de date')).toBeTruthy();
    expect(row('BAU-00002')).toMatchObject({
      manufacturedOn: '2024-03-01',
      manufacturedOnPrecision: 'month',
      safetyStatus: 'to_inspect',
    });
    // Le verdict vient de l'API ; jamais « Autorisé » directement.
    const verdict = screen.getByRole('region', { name: 'Verdict' });
    expect(within(verdict).queryByText('Autorisé')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe('/fiche/BAU-00002');
    expect((await screen.findAllByText('À contrôler')).length).toBeGreaterThan(0);
  });

  it('nom interne et n° de série : la fiche prend le nom interne pour titre', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/fiche/BAU-00001', '/equipement/BAU-00001/modifier']);
    await user.type(await screen.findByLabelText('Nom interne (facultatif)'), 'Baudrier rouge');
    const serial = screen.getByLabelText<HTMLInputElement>('N° de série');
    await user.clear(serial);
    await user.type(serial, 'ZZ-0001');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('heading', { name: 'BAU-00001 est modifié' });
    expect(row('BAU-00001')).toMatchObject({
      internalName: 'Baudrier rouge',
      serialNumber: 'ZZ-0001',
    });
    await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe('/fiche/BAU-00001');
    expect(await screen.findByRole('heading', { name: 'Baudrier rouge' })).toBeTruthy();
  });

  it('RM-11 : un n° de série déjà porté est refusé sous le champ ; rien n’est écrit', async () => {
    const other = store.dataset.equipment.find(
      (e) =>
        e.internalCode !== 'BAU-00001' &&
        e.manufacturerId === row('BAU-00001').manufacturerId &&
        e.serialNumber !== undefined,
    );
    if (!other?.serialNumber) throw new Error('n° de série');
    const user = userEvent.setup();
    renderAt(['/equipement/BAU-00001/modifier']);
    const serial = await screen.findByLabelText<HTMLInputElement>('N° de série');
    await user.clear(serial);
    await user.type(serial, other.serialNumber);
    const events = store.dataset.events.length;
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(new RegExp(other.internalCode))).toBeTruthy();
    expect(store.dataset.events).toHaveLength(events);
  });

  it('rien de changé : rien ne part', async () => {
    const user = userEvent.setup();
    renderAt(['/equipement/BAU-00001/modifier']);
    await screen.findByLabelText('N° de série');
    const events = store.dataset.events.length;
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText("Rien n'a changé.")).toBeTruthy();
    expect(store.dataset.events).toHaveLength(events);
  });

  it('sans equipment.write : ni bouton sur la fiche, ni formulaire', async () => {
    asUser('J. Durand');
    renderAt(['/fiche/BAU-00001']);
    await screen.findByRole('region', { name: 'Verdict' });
    expect(screen.queryByRole('button', { name: "Modifier l'équipement" })).toBeNull();
    cleanup();
    renderAt(['/equipement/BAU-00001/modifier']);
    expect(await screen.findByText('Modification impossible')).toBeTruthy();
    expect(screen.queryByLabelText('N° de série')).toBeNull();
  });
});

describe('[HYPOTHÈSE H217] La durée de vie d’un type EPI créé sur téléphone', () => {
  /** Un type EPI créé sur téléphone, sans durée de vie, son modèle et un équipement de 2025. */
  const phoneEquipment = () => {
    const checklist = store.dataset.inspectionTemplates[0];
    const category = store.dataset.categories[0];
    const site = store.dataset.sites.find((s) => s.name === 'Aplemont');
    if (!checklist || !category || !site) throw new Error('jeu');
    const { type } = store.createEquipmentType(
      {
        name: 'Piolet traction',
        categoryId: category.id,
        code: 'PTR',
        isPpe: true,
        loanMode: 'personal_allowed',
        inspectionTemplateId: checklist.id,
      },
      'type-ptr',
    );
    const { model } = store.createModel(
      {
        manufacturerName: 'Fabricant E',
        reference: 'PT-1',
        name: 'Piolet traction PT-1',
        typeId: type.id,
      },
      'modele-pt1',
    );
    return store.createEquipment(
      {
        modelId: model.id,
        serialMissingReason: 'not_provided',
        manufacturedOn: isoDate('2025-03-01'),
        manufacturedOnPrecision: 'month',
        siteId: site.id,
      },
      'equipement-pt1',
    ).equipment.code;
  };

  it('« Non autorisé » ; d’après la notice, 7 ans : la date limite est connue', async () => {
    const code = phoneEquipment();
    const user = userEvent.setup();
    renderAt([`/fiche/${code}`]);
    expect((await screen.findAllByText('Non autorisé')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Donner une durée de vie' }));
    const sheet = await screen.findByRole('dialog', {
      name: 'Durée de vie du type Piolet traction',
    });
    await user.click(within(sheet).getByRole('button', { name: "D'après la notice" }));
    await user.type(within(sheet).getByLabelText('Années depuis la fabrication'), '7');
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la durée de vie' }));
    // Le statut de départ (RM-26) : à contrôler jusqu'au contrôle de mise en service.
    expect((await screen.findAllByText('À contrôler')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Donner une durée de vie' })).toBeNull();
    expect(store.dataset.lifespanRules.at(-1)).toMatchObject({
      sourceLabel: 'Notice du fabricant, saisie sur téléphone',
      durations: { fromManufactureMonths: 84 },
    });
    expect(row(code).safetyStatus).toBe('to_inspect');
  });

  it('comme un type existant : la liste des types EPI du club qui ont une durée de vie', async () => {
    const code = phoneEquipment();
    const user = userEvent.setup();
    renderAt([`/fiche/${code}`]);
    await user.click(await screen.findByRole('button', { name: 'Donner une durée de vie' }));
    const sheet = await screen.findByRole('dialog', {
      name: 'Durée de vie du type Piolet traction',
    });
    const select = within(sheet).getByLabelText<HTMLSelectElement>('Type');
    const options = [...select.options].map((o) => o.text);
    expect(options[0]).toBe('Choisir un type');
    expect(options.some((o) => o.startsWith('Baudrier · '))).toBe(true);
    expect(options.some((o) => o.startsWith('Piolet traction'))).toBe(false);
    // Rien de choisi : rien ne part.
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la durée de vie' }));
    expect(within(sheet).getByText('Choisissez un type.')).toBeTruthy();
    const baudrier = options.find((o) => o.startsWith('Baudrier · ')) ?? '';
    await user.selectOptions(select, baudrier);
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer la durée de vie' }));
    await vi.waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(store.dataset.lifespanRules.at(-1)).toMatchObject({
      sourceLabel: 'Comme le type Baudrier',
    });
  });

  it('un type du jeu, qui a ses règles, ne la propose pas', async () => {
    renderAt(['/fiche/BAU-00001']);
    await screen.findByRole('region', { name: 'Verdict' });
    expect(screen.queryByRole('button', { name: 'Donner une durée de vie' })).toBeNull();
  });
});

describe('OPS-10 : déplacer depuis la fiche (movement.write)', () => {
  it('un ensemble emmène ses composants (H198)', async () => {
    const set = store.dataset.equipment.find(
      (e) =>
        e.internalCode.startsWith('DEG-') &&
        e.availability === 'available' &&
        e.safetyStatus !== 'disposed',
    );
    if (!set) throw new Error('dégaine');
    const components = store.dataset.equipment.filter((e) => e.parentEquipmentId === set.id);
    const to = store.dataset.sites.find((s) => s.id !== set.siteId);
    if (!to) throw new Error('site');
    const user = userEvent.setup();
    const router = renderAt(['/inventaire', `/fiche/${set.internalCode}`]);
    await user.click(await screen.findByRole('button', { name: 'Déplacer' }));
    expect(router.state.location.pathname).toBe(`/equipement/${set.internalCode}/deplacer`);
    expect(
      await screen.findByText(
        new RegExp(`Ses ${String(components.length)} composants le suivent\\.`),
      ),
    ).toBeTruthy();
    await user.selectOptions(await screen.findByLabelText('Site'), to.name);
    await user.click(screen.getByRole('button', { name: 'Déplacer' }));
    expect(await screen.findByText(`${set.internalCode} déplacé vers ${to.name}`)).toBeTruthy();
    expect(row(set.internalCode).siteId).toBe(to.id);
    expect(
      store.dataset.equipment
        .filter((e) => e.parentEquipmentId === set.id)
        .every((c) => c.siteId === to.id),
    ).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Voir la fiche' }));
    expect(router.state.location.pathname).toBe(`/fiche/${set.internalCode}`);
  });

  it('sans movement.write, pas de « Déplacer »', async () => {
    asUser('J. Durand');
    renderAt(['/fiche/BAU-00001']);
    await screen.findByRole('region', { name: 'Verdict' });
    expect(screen.queryByRole('button', { name: 'Déplacer' })).toBeNull();
  });
});

describe('Q94 : « Enregistrer le retour » depuis la fiche d’une sortie à récupérer', () => {
  const couenne = () => {
    const o = store.dataset.outings.find((x) => x.title === 'Sortie couenne');
    if (!o) throw new Error('couenne');
    return o;
  };

  it('le retour s’ouvre sur le scan de ses équipements : « 0 sur 14 scanné »', async () => {
    const user = userEvent.setup();
    const router = renderAt(['/operations/sorties', `/sorties/${couenne().id}`]);
    await user.click(await screen.findByRole('button', { name: 'Enregistrer le retour' }));
    expect(router.state.location.pathname).toBe('/retour');
    expect(await screen.findByRole('heading', { name: 'Retour · Sortie couenne' })).toBeTruthy();
    expect(screen.getByText('0 sur 14 scanné')).toBeTruthy();
  });

  it('sans loan.write, pas de bouton', async () => {
    asUser('J. Durand');
    renderAt([`/sorties/${couenne().id}`]);
    await screen.findByRole('heading', { name: 'Sortie couenne' });
    expect(screen.queryByRole('button', { name: 'Enregistrer le retour' })).toBeNull();
  });
});
