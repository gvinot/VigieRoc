/**
 * Les mots du verdict, sur les situations des données fictives : un cas par titre du composant
 * Verdict, avec la consigne et la trace attendues. Le jeu est construit pour le 02/12/2026 ; le
 * même jour donne toujours le même jeu.
 */
import { isoDate, type VerdictTitle } from '@app/domain';
import { describe, expect, it } from 'vitest';
import { MockStore } from '../mock/store';
import {
  VERDICT_FAMILIES,
  loanRefusalReason,
  verdictInstruction,
  verdictTrace,
  type TraceLine,
} from './verdictText';

const store = new MockStore(isoDate('2026-12-02'));
const fiche = (code: string) => store.scan(code).equipment;

/** Une ligne de trace telle qu'elle se lit à l'écran. */
const read = (l: TraceLine) => `${l.also ? 'Aussi : ' : ''}${l.who ? `${l.who} · ` : ''}${l.text}`;

/** Remplace l'espace insécable par une espace ordinaire, pour écrire les attentes lisiblement. */
const plain = (s: string) => s.replaceAll(' ', ' ');

const CASES: readonly {
  code: string;
  scenario: string;
  title: VerdictTitle;
  instruction: string;
  trace: readonly string[];
}[] = [
  {
    code: 'CAS-00023',
    scenario: 'Prêtable (S2)',
    title: 'loanable',
    instruction: 'Peut être utilisé et prêté maintenant.',
    trace: [
      'A. Roux · contrôle conforme le 23/12/2025',
      "Valable jusqu'au 23/12/2026, date du prochain contrôle",
    ],
  },
  {
    code: 'BAU-00001',
    scenario: 'Fin de vie proche (V2)',
    title: 'end_of_life_near',
    instruction: 'Prêtable, mais la date limite tombe le 14/12/2026 : dans 12 jours.',
    trace: [
      'Automatique · date limite le 14/12/2026, dans 12 jours',
      'A. Roux · contrôle conforme le 07/06/2026',
    ],
  },
  {
    code: 'RAQ-00213',
    scenario: 'Utilisable, emprunté (S6)',
    title: 'usable',
    instruction: 'Pas prêtable : emprunté par Hugo Lambert, retour prévu le 26/11/2026.',
    trace: ['A. Roux · prêt enregistré le 12/11/2026'],
  },
  {
    code: 'DVA-00209',
    scenario: 'Utilisable, introuvable (S14)',
    title: 'usable',
    instruction: 'Pas prêtable : introuvable.',
    trace: [
      'A. Roux · déclaré introuvable le 12/11/2026 : Introuvable au local après la sortie raquettes',
    ],
  },
  {
    code: 'BAU-00011',
    scenario: 'À contrôler, échéance dépassée (S1)',
    title: 'to_inspect',
    instruction: 'Ne pas utiliser ni prêter avant le contrôle.',
    trace: [
      'Automatique · échéance de contrôle du 14/11/2026 dépassée',
      'C. Martin · dernier contrôle conforme le 14/11/2025',
    ],
  },
  {
    code: 'CAS-00232',
    scenario: 'À contrôler avant mise en service (S13)',
    title: 'to_inspect',
    instruction: 'Ne pas utiliser ni prêter avant le contrôle.',
    trace: ['A. Roux · fiche créée le 29/11/2026'],
  },
  {
    code: 'BAU-00003',
    scenario: 'À compléter, sans date de fabrication (S11)',
    title: 'to_complete',
    instruction: 'Date limite inconnue : ne pas utiliser ni prêter.',
    trace: [
      'Automatique · date de fabrication non renseignée',
      'A. Roux · fiche créée le 02/12/2024',
    ],
  },
  {
    code: 'DEG-00059',
    scenario: 'Immobilisé, et un composant aussi (S5)',
    title: 'immobilized',
    instruction: 'Ne pas utiliser ni prêter.',
    trace: [
      'C. Martin · immobilisé le 20/11/2026 : Mousqueton côté corde : le doigt ne se referme plus',
      // La même précision n'est pas répétée.
      'C. Martin · anomalie signalée le 20/11/2026',
      'Aussi : Automatique · mousqueton MOU-00061 immobilisé',
    ],
  },
  {
    code: 'BAU-00002',
    scenario: 'Fin de vie, seule l’année connue (V7)',
    title: 'end_of_life',
    instruction: 'Date limite dépassée : ne pas utiliser ni prêter.',
    trace: [
      'Automatique · date limite du 01/01/2026 dépassée',
      "Seule l'année de fabrication est connue : date calculée au plus prudent",
    ],
  },
  {
    code: 'DEG-00063',
    scenario: 'Non utilisable, mousqueton immobilisé (V8)',
    title: 'not_usable',
    instruction: "Composant immobilisé : ne pas utiliser ni prêter l'ensemble.",
    trace: ['Automatique · mousqueton MOU-00064 immobilisé'],
  },
  {
    code: 'BAU-00005',
    scenario: 'Rebuté',
    title: 'disposed',
    instruction: 'Retiré du service le 05/06/2026.',
    trace: ['A. Leroy · rebut approuvé le 05/06/2026'],
  },
];

describe('Consigne et trace du verdict (composant Verdict)', () => {
  it.each(CASES)('$code, $scenario', ({ code, title, instruction, trace }) => {
    const eq = fiche(code);
    expect(eq.verdict.title).toBe(title);
    expect(plain(verdictInstruction(eq))).toBe(instruction);
    expect(verdictTrace(eq).map((l) => plain(read(l)))).toEqual(trace);
  });

  it('couvre les neuf titres', () => {
    const titles = new Set(CASES.map((c) => c.title));
    expect([...titles].sort()).toEqual(Object.keys(VERDICT_FAMILIES).sort());
  });

  it('écrit une espace insécable avant les deux-points', () => {
    expect(verdictInstruction(fiche('BAU-00001'))).toContain('14/12/2026 : dans');
  });

  it('trois lignes de trace au plus (S12 : immobilisation, anomalie, rebut proposé)', () => {
    const trace = verdictTrace(fiche('CAS-00024'));
    expect(trace).toHaveLength(3);
    expect(trace.every((l) => l.kind === 'person')).toBe(true);
  });

  it('une décision automatique ne se présente jamais comme celle d’une personne', () => {
    for (const { code } of CASES) {
      for (const line of verdictTrace(fiche(code))) {
        if (line.kind === 'automatic') expect(line.who).toBe('Automatique');
        if (line.kind === 'person') expect(line.who).not.toBe('Automatique');
      }
    }
  });
});

describe('Raison d’un refus au prêt perso (OPS-03, étape 1)', () => {
  it.each([
    ['BAU-00230', 'réservé aux sorties officielles (S10, H4)', 'réservé aux sorties officielles'],
    ['RAQ-00213', 'déjà emprunté (S6)', 'emprunté par Hugo Lambert, retour prévu le 26/11/2026'],
    ['BAU-00011', 'contrôle échu (S1)', 'à contrôler'],
    ['CAS-00024', 'immobilisé (S12)', 'immobilisé'],
    ['BAU-00001', 'Fin de vie proche reste prêtable (V2)', undefined],
  ])('%s, %s', (code, _, reason) => {
    expect(loanRefusalReason(store.scan(code, 'personal').equipment)).toBe(reason);
  });
});
