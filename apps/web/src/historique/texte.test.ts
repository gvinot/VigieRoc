/**
 * La phrase et le lien d'une ligne de l'historique (H106) : ce que l'écran ajoute à la phrase de
 * l'API, et l'objet vers lequel la ligne mène.
 */
import type { EventDto } from '@app/contracts';
import { EVENT_TYPES, isoDate, type Permission } from '@app/domain';
import { describe, expect, it } from 'vitest';
import {
  FAMILLES_EVENEMENTS,
  auteur,
  famillesPresentes,
  lienEvenement,
  phrase,
  prochainControle,
  resultatControle,
} from './texte';

const ID = '01938aaa-0000-7000-8000-000000000001';
const event = (extra: Partial<EventDto>): EventDto => ({
  id: ID,
  equipmentId: ID,
  eventType: 'moved',
  occurredAt: '2026-11-01T08:00:00.000Z',
  recordedAt: '2026-11-01T08:00:00.000Z',
  payload: {},
  ...extra,
});
const epi: Permission[] = ['equipment.read', 'inspection.record'];
const lecteur: Permission[] = ['equipment.read'];

describe('phrase : ce qui s’est passé, le motif (RM-04), « Non scannée » (R22)', () => {
  it.each<[string, Partial<EventDto>, string]>([
    ['la phrase seule', { summary: 'Aplemont → Louis Blanc.' }, 'Aplemont → Louis Blanc.'],
    [
      'le motif s’ajoute, avec son point',
      { summary: 'Immobilisé → Autorisé.', reason: 'Contrôle conforme' },
      'Immobilisé → Autorisé. Motif : Contrôle conforme.',
    ],
    ['un motif sans phrase', { reason: 'Fixation cassée' }, 'Motif : Fixation cassée.'],
    [
      'après un glissement',
      { summary: 'Conforme.', accessMode: 'swipe' },
      'Conforme. Non scannée.',
    ],
    ['depuis une liste, sans scan (H7)', { accessMode: 'search' }, 'Non scannée.'],
    ['après un scan, rien de plus', { summary: 'Conforme.', accessMode: 'scan' }, 'Conforme.'],
    ['rien à dire', {}, ''],
  ])('%s', (_, extra, attendu) => {
    expect(phrase(event(extra))).toBe(attendu);
  });

  it('sans auteur, « Automatique »', () => {
    expect(auteur(event({}))).toBe('Automatique');
    expect(auteur(event({ actor: { id: ID, displayName: 'C. Martin' } }))).toBe('C. Martin');
  });
});

describe('lienEvenement : la ligne mène à son objet, si son écran existe', () => {
  it.each<[string, Partial<EventDto>, readonly Permission[], string | undefined]>([
    [
      'un contrôle',
      { eventType: 'inspected', inspectionId: ID, anomalyId: ID },
      epi,
      'Voir le contrôle',
    ],
    [
      'une anomalie, avec inspection.record',
      { eventType: 'anomaly_reported', anomalyId: ID },
      epi,
      'Voir l’anomalie',
    ],
    [
      'une anomalie, pour un lecteur',
      { eventType: 'anomaly_reported', anomalyId: ID },
      lecteur,
      undefined,
    ],
    [
      'l’emprunt d’une sortie',
      { eventType: 'loaned', loanId: ID, outingId: ID },
      lecteur,
      'Voir la sortie',
    ],
    ['un emprunt perso', { eventType: 'loaned', loanId: ID }, epi, undefined],
    [
      'un retour avec problème, perso',
      { eventType: 'returned', loanId: ID, anomalyId: ID },
      epi,
      'Voir l’anomalie',
    ],
    [
      'une remise en service après contrôle',
      { eventType: 'returned_to_service', inspectionId: ID },
      lecteur,
      'Voir le contrôle',
    ],
    ['un mouvement', { eventType: 'moved' }, epi, undefined],
  ])('%s', (_, extra, permissions, attendu) => {
    expect(lienEvenement(event(extra), 'BAU-00012', permissions)?.label).toBe(attendu);
  });

  it('le contrôle s’ouvre sous l’équipement', () => {
    expect(
      lienEvenement(event({ eventType: 'inspected', inspectionId: ID }), 'BAU-00012', lecteur)
        ?.href,
    ).toBe(`/equipement/BAU-00012/controles/${ID}`);
  });
});

describe('familles d’événements : une puce par famille présente (demande du 06/12, H110)', () => {
  it('chacun des 25 types du journal est dans une famille, une seule', () => {
    // [HYPOTHÈSE H184] « Anomalie close » s'ajoute aux 24, avec les anomalies.
    expect(EVENT_TYPES).toHaveLength(25);
    const ranges = FAMILLES_EVENEMENTS.flatMap((f) => f.types as readonly string[]);
    expect([...ranges].sort()).toEqual([...EVENT_TYPES].sort());
  });

  it.each<[string, readonly (typeof EVENT_TYPES)[number][], readonly string[]]>([
    ['un journal vide', [], []],
    ['une création seule', ['created'], ['Fiches']],
    [
      'dans l’ordre des familles, pas dans celui du journal',
      ['corrected', 'moved', 'inspected', 'created'],
      ['Contrôles', 'Mouvements', 'Fiches', 'Corrections'],
    ],
    [
      'une famille de plusieurs types ne compte qu’une fois',
      ['disposal_proposed', 'immobilized', 'anomaly_reported'],
      ['Anomalies'],
    ],
    [
      'retrouvé et introuvable sont des mouvements, l’étiquette a sa famille',
      ['found', 'label_missing', 'component_replaced', 'returned'],
      ['Emprunts', 'Mouvements', 'Composants', 'Étiquettes'],
    ],
  ])('%s', (_, presents, attendu) => {
    expect(famillesPresentes(presents).map((f) => f.label)).toEqual(attendu);
  });
});

describe('la ligne d’un contrôle (demande du 06/12, H110)', () => {
  it.each<[string, Partial<EventDto>, string | undefined, string | undefined]>([
    [
      'conforme, avec sa prochaine échéance',
      {
        eventType: 'inspected',
        inspectionOutcome: { result: 'compliant', nextDueOn: isoDate('2026-10-12') },
      },
      '(Prochain : 12/10/2026)',
      'Conforme',
    ],
    [
      'non conforme : pas de prochaine échéance',
      { eventType: 'inspected', inspectionOutcome: { result: 'non_compliant' } },
      undefined,
      'Non conforme',
    ],
    ['un autre événement', { eventType: 'moved' }, undefined, undefined],
  ])('%s', (_, extra, prochain, resultat) => {
    expect(prochainControle(event(extra))).toBe(prochain);
    expect(resultatControle(event(extra))).toBe(resultat);
  });
});
