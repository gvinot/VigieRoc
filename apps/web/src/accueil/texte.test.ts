/**
 * Les mots de l'accueil (TDB-01), d'après les maquettes AccueilMobile et AccueilAlertesMobile. Les
 * nombres viennent de l'API ; ces fonctions ne font que les écrire.
 */
import type { AlertType } from '@app/domain';
import { describe, expect, it } from 'vitest';
import { alertLabel, anomaliesBySeverityText, formatCount } from './texte';

const NNBSP = String.fromCharCode(0x202f);

describe('formatCount : les milliers séparés comme dans la maquette (« 1 612 »)', () => {
  it.each([
    [0, '0'],
    [36, '36'],
    [1612, `1${NNBSP}612`],
    [1576, `1${NNBSP}576`],
  ])('%i → %s', (n, text) => {
    expect(formatCount(n)).toBe(text);
  });
});

describe('alertLabel : le libellé de la maquette, accordé au nombre', () => {
  it.each<[AlertType, number, string]>([
    ['loaned_not_usable', 1, 'Emprunté, devenu non utilisable'],
    ['loaned_not_usable', 2, 'Empruntés, devenus non utilisables'],
    ['end_of_life_passed', 1, 'Date limite dépassée'],
    ['end_of_life_passed', 2, 'Date limite dépassée'],
    ['inspection_overdue', 1, 'Contrôle échu'],
    ['inspection_overdue', 12, 'Contrôles échus'],
    ['open_anomaly', 3, 'Anomalies ouvertes'],
    ['open_anomaly', 1, 'Anomalie ouverte'],
    ['loan_overdue', 1, 'Emprunt en retard'],
    ['loan_overdue', 2, 'Emprunts en retard'],
    ['inspection_soon', 18, 'Contrôles à venir'],
    ['obsolescence_n1', 9, 'Obsolescence N-1'],
    ['long_loan', 2, 'Emprunts longs'],
    ['missing', 1, 'Introuvable'],
    ['missing', 2, 'Introuvables'],
    ['obsolescence_n2', 14, 'Obsolescence N-2'],
    ['record_incomplete', 5, 'Fiches à compléter'],
    ['record_incomplete', 1, 'Fiche à compléter'],
  ])('%s, %i → %s', (type, count, label) => {
    expect(alertLabel(type, count)).toBe(label);
  });
});

describe('anomaliesBySeverityText : la ventilation par gravité, la plus grave d’abord', () => {
  it.each([
    [{ critical: 1, major: 1, minor: 1 }, '1 critique, 1 majeure, 1 mineure'],
    [{ critical: 0, major: 2, minor: 1 }, '2 majeures, 1 mineure'],
    [{ critical: 2, major: 0, minor: 0 }, '2 critiques'],
    [{ critical: 0, major: 0, minor: 0 }, ''],
  ])('%o → « %s »', (counts, text) => {
    expect(anomaliesBySeverityText(counts)).toBe(text);
  });
});
