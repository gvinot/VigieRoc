/**
 * Décisions du 08/12 (phase B, révision 135, fin de la section 11) : l'adhérent non majeur sans
 * entrée Réserver (H169), la sortie perso créée par « Nouvelle sortie » et listée dans l'onglet
 * Sorties (H174, H175), l'onglet Contrôles masqué sans habilitation EPI (H170). L'acceptation
 * depuis le filtre « À accepter » est dans le parcours P11. Corrections du 08/12 : un mineur
 * n'emprunte pas en sortie perso (Q76) ; la fiche d'une sortie perso et « Prêter » (Q78, H176).
 */
import { expect, test } from '@playwright/test';
import { demarrer, jourAffiche, jourIso, saisirCode } from './outils';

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
  await expect(perso).toContainText('À remettre');
  await expect(perso).toContainText(/Matériel réservé\s: 1 casque/);
  await expect(
    page.getByRole('list', { name: 'Sorties' }).getByText('Officielle').first(),
  ).toBeVisible();

  // Q78 : la ligne ouvre la fiche de la sortie perso ; « Prêter » ouvre le prêt perso (P5).
  await perso.getByRole('button').click();
  await expect(
    page.getByRole('heading', { name: 'Falaise de Saint-Jouin', level: 2 }),
  ).toBeVisible();
  await expect(page.getByText('À remettre', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Matériel réservé' })).toHaveText('1 casque');
  await page.getByRole('button', { name: 'Prêter' }).click();
  await saisirCode(page, 'CAS-00030', 'Ajouter au prêt');
  await page.getByRole('button', { name: 'Voir le prêt (1)' }).click();
  await page.getByRole('button', { name: 'Continuer avec 1 équipement' }).click();

  // L'adhérent et la réservation sont déjà choisis.
  await expect(page.getByText('Étape 2 sur 3 · Emprunteur')).toBeVisible();
  await expect(page.getByRole('radio', { name: /Nina Girard/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Retirer la réservation/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Date de retour').fill(jourIso(21));
  await page.getByRole('button', { name: "Valider l'emprunt" }).click();
  await expect(page.getByText('1 équipement prêté à Nina Girard')).toBeVisible();
  await expect(page.getByText(`Retour prévu le ${jourAffiche(21)}`)).toBeVisible();

  // La sortie perso est retirée : l'emprunt s'y rattache (H166) ; son matériel est en cours de
  // prêt.
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(
    page.getByRole('heading', { name: 'Falaise de Saint-Jouin', level: 2 }),
  ).toBeVisible();
  await expect(page.getByText('En cours', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prêter' })).toHaveCount(0);
});

test('Un mineur n’emprunte pas pour une sortie perso (Q76)', async ({ page }) => {
  await demarrer(page, 'A. Roux', '/scanner');
  await saisirCode(page, 'BAU-00004', 'Ouvrir la fiche');
  await page.getByRole('button', { name: 'Prêter' }).click();
  await page.getByRole('button', { name: 'Continuer avec 1 équipement' }).click();

  await expect(page.getByText('Étape 2 sur 3 · Emprunteur')).toBeVisible();
  await page.getByLabel('Adhérent').fill('Henry');
  await page.getByRole('radio', { name: /Louise Henry/ }).click();
  const arret = page.getByRole('alert');
  await expect(arret).toContainText('Prêt impossible');
  await expect(arret).toContainText('La majorité de Louise Henry n’est pas confirmée');
  await expect(page.getByRole('button', { name: 'Continuer', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Enregistrer la participation' })).toHaveCount(0);
});

test('Un encadrant sans habilitation EPI ne voit pas l’onglet Contrôles (H170)', async ({
  page,
}) => {
  // Opérations s'ouvre par la barre du bas : sans habilitation, l'écran passe aussitôt aux
  // Anomalies, et l'adresse /operations ne reste pas.
  await demarrer(page, 'B. Morel', '/plus');
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: /^Opérations/ })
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
