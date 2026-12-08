/**
 * Décisions du 08/12 (phase B, révision 135, fin de la section 11) : l'adhérent non majeur sans
 * entrée Réserver (H169), la sortie perso créée par « Nouvelle sortie » et listée dans l'onglet
 * Sorties (H174, H175), l'onglet Contrôles masqué sans habilitation EPI (H170). L'acceptation
 * depuis le filtre « À accepter » est dans le parcours P11.
 */
import { expect, test } from '@playwright/test';
import { demarrer, jourIso } from './outils';

test('Un adhérent non majeur n’a pas Réserver (H169)', async ({ page }) => {
  await demarrer(page, 'L. Henry', '/inventaire');
  const barre = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(barre.getByRole('link')).toHaveText(['Inventaire', 'Mon compte']);
  await expect(barre.getByRole('button', { name: 'Scanner' })).toBeVisible();
  await expect(barre.getByRole('link', { name: 'Réserver' })).toHaveCount(0);
});

test('Une sortie perso créée par « Nouvelle sortie » apparaît, acceptée, dans Sorties (H175)', async ({
  page,
}) => {
  await demarrer(page, 'C. Martin', '/operations/sorties');
  await expect(page.getByRole('button', { name: 'Réserver pour une sortie perso' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Nouvelle sortie' }).click();
  const officielle = page.getByRole('checkbox', { name: /Sortie officielle/ });
  await expect(officielle).toBeChecked();
  await officielle.uncheck();

  // Décochée : une sortie perso, pour un adhérent choisi, acceptée d'office (reservation.write).
  await page.getByLabel('Pour').selectOption({ label: 'Nina Girard' });
  await page.getByLabel('Du').fill(jourIso(20));
  await page.getByLabel('Au').fill(jourIso(21));
  await page.getByRole('button', { name: 'Louis Blanc' }).click();
  await page.getByLabel('Lieu de la sortie').fill('Falaise de Saint-Jouin');
  const quantites = page.getByRole('list', { name: 'Quantités à réserver' });
  await quantites.getByRole('button', { name: /^Casques\s: ajouter$/ }).click();
  await page.getByRole('button', { name: 'Réserver 1 équipement' }).click();
  await expect(page.getByRole('heading', { name: 'Réservation acceptée', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Terminer' }).click();

  const perso = page
    .getByRole('list', { name: 'Sorties' })
    .getByRole('listitem')
    .filter({ hasText: 'Falaise de Saint-Jouin' });
  await expect(perso).toContainText('Perso');
  await expect(perso).toContainText('Nina Girard');
  await expect(perso).toContainText('Acceptée');
  await expect(perso).toContainText(/Matériel réservé\s: 1 casque/);
  await expect(
    page.getByRole('list', { name: 'Sorties' }).getByText('Officielle').first(),
  ).toBeVisible();
});

test('Un encadrant sans habilitation EPI ne voit pas l’onglet Contrôles (H170)', async ({
  page,
}) => {
  // Opérations s'ouvre par la barre du bas : sans habilitation, l'écran passe aussitôt aux
  // Anomalies, et l'adresse /operations ne reste pas.
  await demarrer(page, 'B. Morel', '/plus');
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Opérations' })
    .click();
  await page.waitForURL((url) => url.pathname === '/operations/anomalies');
  const onglets = page.getByRole('tablist', { name: 'Files de travail' });
  await expect(onglets.getByRole('tab', { name: /^Anomalies/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(onglets.getByRole('tab', { name: /^Contrôles/ })).toHaveCount(0);
  await expect(onglets.getByRole('tab', { name: /^Sorties/ })).toBeVisible();
});
