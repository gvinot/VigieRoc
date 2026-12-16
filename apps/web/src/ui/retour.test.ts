// @vitest-environment jsdom
/**
 * Le bouton Retour de l'en-tête (demande du 06/12, [VALIDÉ le 06/12], H99) : sur un écran ouvert
 * directement, il mène à l'écran parent.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { isFirstEntry, parentOf, ROOT_PATHS } from './retour';

describe('parentOf : l’écran parent d’un écran ouvert directement', () => {
  it.each([
    // Une fiche mène à l'Inventaire.
    ['/fiche/BAU-00001', '/inventaire'],
    // Ce qui part d'une fiche revient à la fiche : la première étape d'une saisie.
    ['/equipement/BAU-00001/pret', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/retour', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/controle', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/signalement', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/retour-maintenance', '/fiche/BAU-00001'],
    ['/equipement/BAU-00001/historique', '/fiche/BAU-00001'],
    // Un contrôle ouvert depuis l'historique y revient (H107).
    ['/equipement/BAU-00001/controles/c1', '/equipement/BAU-00001/historique'],
    ['/inventaire/nouveau', '/inventaire'],
    ['/etiquettes', '/inventaire'],
    ['/scanner', '/accueil'],
    ['/pret', '/scanner'],
    // Décision du 12/12 : le retour part de l'onglet Sorties ([HYPOTHÈSE H210]).
    ['/retour', '/operations/sorties'],
    // Q95 : le sac est à /sac.
    ['/sac/deplacer', '/sac'],
    ['/controle', '/operations'],
    ['/anomalies/a1', '/operations/anomalies'],
    ['/anomalies/a1/remise', '/anomalies/a1'],
    ['/anomalies/a1/composant', '/anomalies/a1'],
    ['/anomalies/a1/maintenance', '/anomalies/a1'],
    ['/anomalies/a1/rebut', '/anomalies/a1'],
    ['/rebuts/r1', '/operations/rebuts'],
    ['/sorties/nouvelle', '/operations/sorties'],
    ['/sorties/o1', '/operations/sorties'],
    ['/sorties/o1/remise', '/sorties/o1'],
    ['/sorties-perso/r1', '/operations/sorties'],
    ['/demonstration', '/plus'],
    // Décision du 08/12 : une demande s'ouvre depuis le filtre « À accepter » de l'onglet Sorties.
    ['/reservations/r1', '/operations/sorties?a-accepter'],
    ['/adherents', '/plus'],
    ['/adherents/b1', '/adherents'],
    // « Écran à venir ».
    ['/ailleurs', '/accueil'],
  ])('%s → %s', (path, parent) => {
    expect(parentOf(path)).toBe(parent);
  });

  it('les racines de la barre du bas n’ont pas de parent à suivre : elles n’ont pas Retour', () => {
    expect(ROOT_PATHS).toEqual([
      '/accueil',
      '/inventaire',
      '/operations',
      '/operations/anomalies',
      '/operations/rebuts',
      '/operations/sorties',
      '/plus',
      '/compte',
    ]);
  });
});

describe('isFirstEntry : aucun écran de l’application avant celui-ci', () => {
  afterEach(() => {
    window.history.replaceState(null, '');
  });

  it('la première entrée lue par le routeur', () => {
    expect(isFirstEntry('default')).toBe(true);
  });

  it('dans le navigateur, l’entrée numéro 0 de l’onglet, même après une redirection', () => {
    window.history.replaceState({ key: 'k1', idx: 0 }, '');
    expect(isFirstEntry('k1')).toBe(true);
    window.history.replaceState({ key: 'k2', idx: 3 }, '');
    expect(isFirstEntry('k2')).toBe(false);
  });

  it('sinon, un écran précédent existe', () => {
    expect(isFirstEntry('k3')).toBe(false);
  });
});
