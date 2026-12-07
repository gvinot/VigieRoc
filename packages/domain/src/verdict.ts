/**
 * Les deux verdicts calculés, Utilisable et Prêtable, et le titre du bandeau.
 *
 * Phase C : Utilisable = statut effectif « autorisé », date limite connue et non dépassée, aucun
 * composant non utilisable. Prêtable = Utilisable, disponible, interrupteur d'emprunt actif,
 * modalité compatible, pas rattaché à un ensemble. Calculés, jamais saisis (RM-02, RM-03).
 *
 * L'écran n'en calcule aucun : il affiche celui que donne cette fonction (design system, Verdict).
 */
import { compareDates, daysBetween, type IsoDate } from './dates';
import { effectiveStatus, type SafetyState, type ToInspectCause } from './inspection';
import type { EndOfLife, MissingData } from './lifespan';
import {
  isLoanModeCompatible,
  type Availability,
  type LoanKind,
  type LoanMode,
  type SafetyStatus,
} from './statuses';

/** Paramètres du club qui changent un verdict (club_settings, PAR-09). */
export interface ClubSettings {
  /** RM-33 : délai « fin de vie proche », en jours. */
  readonly nearEndOfLifeDays: number;
}

export const DEFAULT_CLUB_SETTINGS: ClubSettings = { nearEndOfLifeDays: 15 };

/** L'état courant d'un équipement, tel qu'il est en base. */
export interface EquipmentState {
  /** Identifiant interne, par exemple BAU-00042 (D-24). */
  readonly code: string;
  readonly safety: SafetyState;
  /** Date limite en cache (end_of_life_on), calculée par computeEndOfLife ou combineEndOfLife. */
  readonly endOfLife: EndOfLife;
  readonly availability: Availability;
  /** Interrupteur d'emprunt de l'unité (is_loanable). */
  readonly loanEnabled: boolean;
  /** Modalité d'emprunt effective, celle du modèle si elle est ajustée (RM-28). */
  readonly loanMode: LoanMode;
  /** Code de l'ensemble auquel l'équipement est rattaché (D-08). */
  readonly parentCode?: string;
  /** Composants, pour un ensemble (un seul niveau, D-08). */
  readonly components?: readonly EquipmentState[];
  /**
   * Décision du club du 06/12 (RM-03 restreint) : le site de l'équipement prête-t-il du matériel ?
   * Absent, il prête.
   */
  readonly siteLends?: boolean;
  /**
   * [PROPOSITION de Guillaume du 06/12] Le type est un EPI sans liste de contrôle
   * (`ppeChecklistMissing`) : l'équipement est à compléter tant que le type n'en a pas.
   */
  readonly checklistMissing?: boolean;
}

/**
 * Titres du bandeau, du plus grave au plus favorable. Les six premiers sont aussi l'ordre de
 * priorité quand plusieurs raisons s'appliquent (validé le 27/11).
 */
export const VERDICT_TITLES = [
  'disposed', // Rebuté
  'immobilized', // Immobilisé
  'end_of_life', // Fin de vie
  'not_usable', // Non utilisable
  'to_inspect', // À contrôler
  'to_complete', // À compléter
  'usable', // Utilisable
  'end_of_life_near', // Fin de vie proche
  'loanable', // Prêtable
] as const;
export type VerdictTitle = (typeof VERDICT_TITLES)[number];

/** Une raison qui rend l'équipement non utilisable. */
export type Restriction =
  | { readonly kind: 'disposed' }
  | { readonly kind: 'immobilized' }
  | { readonly kind: 'end_of_life_passed'; readonly endOfLifeOn: IsoDate }
  | {
      readonly kind: 'component_not_usable';
      readonly components: readonly { readonly code: string; readonly title: VerdictTitle }[];
    }
  | { readonly kind: 'to_inspect'; readonly cause: ToInspectCause; readonly dueOn?: IsoDate }
  | { readonly kind: 'end_of_life_undetermined'; readonly missing: readonly MissingData[] }
  /** [PROPOSITION du 06/12, H118] Un type EPI sans liste de contrôle : rien ne peut le contrôler. */
  | { readonly kind: 'checklist_missing' };

const TITLE_OF_RESTRICTION: Readonly<Record<Restriction['kind'], VerdictTitle>> = {
  disposed: 'disposed',
  immobilized: 'immobilized',
  end_of_life_passed: 'end_of_life',
  component_not_usable: 'not_usable',
  to_inspect: 'to_inspect',
  end_of_life_undetermined: 'to_complete',
  checklist_missing: 'to_complete',
};

/** Une condition de prêt qui manque à un équipement utilisable. */
export type LoanBlocker =
  | { readonly kind: 'availability'; readonly availability: Exclude<Availability, 'available'> }
  | { readonly kind: 'loan_disabled' }
  | { readonly kind: 'loan_mode'; readonly mode: LoanMode; readonly requested?: LoanKind }
  | { readonly kind: 'attached_to_set'; readonly parentCode: string }
  /** Décision du club du 06/12 : « Ce site ne prête pas », pour tout prêt (H119). */
  | { readonly kind: 'site_not_lending' };

export interface Verdict {
  readonly title: VerdictTitle;
  readonly usable: boolean;
  readonly loanable: boolean;
  readonly effectiveStatus: SafetyStatus;
  /** Raisons de non-utilisation, la plus grave en premier ; vide si utilisable. */
  readonly restrictions: readonly Restriction[];
  /** Conditions de prêt manquantes ; seulement pour un équipement utilisable. */
  readonly loanBlockers: readonly LoanBlocker[];
  /** RM-33 : date limite dans le délai du club, pour un équipement utilisable. */
  readonly endOfLifeNear?: { readonly date: IsoDate; readonly daysLeft: number };
  /** Jusqu'à quand le verdict tient : la plus proche des échéances, pour un équipement utilisable. */
  readonly validUntil?: {
    readonly date: IsoDate;
    readonly by: 'inspection' | 'end_of_life';
    /** Composant qui fixe la date, pour un ensemble. */
    readonly componentCode?: string;
  };
}

export interface VerdictOptions {
  /** Nature du prêt envisagé ; sans elle, toute modalité empruntable convient (RM-17). */
  readonly loanKind?: LoanKind;
  readonly settings?: ClubSettings;
}

function severity(title: VerdictTitle): number {
  return VERDICT_TITLES.indexOf(title);
}

function restrictionsOf(
  eq: EquipmentState,
  today: IsoDate,
  settings: ClubSettings,
): { restrictions: Restriction[]; status: SafetyStatus } {
  const restrictions: Restriction[] = [];

  const effective = effectiveStatus(eq.safety, today);
  if (effective.status === 'disposed') restrictions.push({ kind: 'disposed' });
  if (effective.status === 'immobilized') restrictions.push({ kind: 'immobilized' });
  // [PROPOSITION du 06/12, H118] Sans liste, aucun contrôle n'est possible : la raison à lever
  // d'abord est la liste du type, qui remplace « à contrôler ». Le statut effectif ne change pas.
  if (eq.checklistMissing === true) restrictions.push({ kind: 'checklist_missing' });
  else if (effective.status === 'to_inspect') {
    restrictions.push(
      effective.dueOn === undefined
        ? { kind: 'to_inspect', cause: effective.cause }
        : { kind: 'to_inspect', cause: effective.cause, dueOn: effective.dueOn },
    );
  }

  const eol = eq.endOfLife;
  if (eol.kind === 'known' && compareDates(today, eol.date) > 0) {
    restrictions.push({ kind: 'end_of_life_passed', endOfLifeOn: eol.date });
  }
  if (eol.kind === 'undetermined') {
    restrictions.push({ kind: 'end_of_life_undetermined', missing: eol.missing });
  }

  // RM-10 : un composant non utilisable rend l'ensemble non utilisable.
  const blocked = (eq.components ?? [])
    .map((c) => ({ code: c.code, verdict: evaluateVerdict(c, today, { settings }) }))
    .filter((c) => !c.verdict.usable)
    .map((c) => ({ code: c.code, title: c.verdict.title }));
  if (blocked.length > 0) restrictions.push({ kind: 'component_not_usable', components: blocked });

  restrictions.sort(
    (a, b) => severity(TITLE_OF_RESTRICTION[a.kind]) - severity(TITLE_OF_RESTRICTION[b.kind]),
  );
  return { restrictions, status: effective.status };
}

function loanBlockersOf(eq: EquipmentState, loanKind: LoanKind | undefined): LoanBlocker[] {
  const blockers: LoanBlocker[] = [];
  if (eq.availability !== 'available') {
    blockers.push({ kind: 'availability', availability: eq.availability });
  }
  if (!eq.loanEnabled) blockers.push({ kind: 'loan_disabled' });
  if (!isLoanModeCompatible(eq.loanMode, loanKind)) {
    blockers.push(
      loanKind === undefined
        ? { kind: 'loan_mode', mode: eq.loanMode }
        : { kind: 'loan_mode', mode: eq.loanMode, requested: loanKind },
    );
  }
  // RM-29 : un composant ne s'emprunte pas seul tant qu'il est rattaché.
  if (eq.parentCode !== undefined)
    blockers.push({ kind: 'attached_to_set', parentCode: eq.parentCode });
  // Décision du club du 06/12 (RM-03 restreint) : ni en perso, ni en sortie officielle (07/12).
  if (eq.siteLends === false) blockers.push({ kind: 'site_not_lending' });
  return blockers;
}

type ValidUntil = NonNullable<Verdict['validUntil']>;

function validUntilOf(
  eq: EquipmentState,
  today: IsoDate,
  settings: ClubSettings,
): ValidUntil | undefined {
  const candidates: ValidUntil[] = [];
  const due = eq.safety.nextInspectionDueOn;
  if (eq.safety.inspectionRequired && due !== undefined)
    candidates.push({ date: due, by: 'inspection' });
  if (eq.endOfLife.kind === 'known')
    candidates.push({ date: eq.endOfLife.date, by: 'end_of_life' });
  for (const c of eq.components ?? []) {
    const v = evaluateVerdict(c, today, { settings }).validUntil;
    if (v) candidates.push({ date: v.date, by: v.by, componentCode: v.componentCode ?? c.code });
  }
  let best: ValidUntil | undefined;
  for (const c of candidates) if (!best || compareDates(c.date, best.date) < 0) best = c;
  return best;
}

/**
 * Calcule le verdict d'un équipement à la date du jour, qui est toujours passée en paramètre.
 *
 * RM-04 : ce calcul ne peut que restreindre. Il ne rend jamais utilisable un équipement dont le
 * statut enregistré n'est pas « autorisé ».
 */
export function evaluateVerdict(
  eq: EquipmentState,
  today: IsoDate,
  options: VerdictOptions = {},
): Verdict {
  const settings = options.settings ?? DEFAULT_CLUB_SETTINGS;
  if (!Number.isInteger(settings.nearEndOfLifeDays) || settings.nearEndOfLifeDays < 0) {
    throw new RangeError(
      `Délai « fin de vie proche » invalide : ${String(settings.nearEndOfLifeDays)}`,
    );
  }

  const { restrictions, status } = restrictionsOf(eq, today, settings);
  const first = restrictions[0];
  if (first) {
    return {
      title: TITLE_OF_RESTRICTION[first.kind],
      usable: false,
      loanable: false,
      effectiveStatus: status,
      restrictions,
      loanBlockers: [],
    };
  }

  const loanBlockers = loanBlockersOf(eq, options.loanKind);
  const loanable = loanBlockers.length === 0;

  // RM-33 : information, jamais restriction. Utilisable implique une date limite non dépassée.
  const eol = eq.endOfLife;
  const daysLeft = eol.kind === 'known' ? daysBetween(today, eol.date) : undefined;
  const endOfLifeNear =
    eol.kind === 'known' && daysLeft !== undefined && daysLeft <= settings.nearEndOfLifeDays
      ? { date: eol.date, daysLeft }
      : undefined;

  const title: VerdictTitle = !loanable
    ? 'usable'
    : endOfLifeNear
      ? 'end_of_life_near'
      : 'loanable';
  const validUntil = validUntilOf(eq, today, settings);

  return {
    title,
    usable: true,
    loanable,
    effectiveStatus: status,
    restrictions,
    loanBlockers,
    ...(endOfLifeNear ? { endOfLifeNear } : {}),
    ...(validUntil ? { validUntil } : {}),
  };
}

/** Les raisons qu'un calcul pose, sans décision de personne (RM-04). */
const AUTOMATIC_RESTRICTIONS: ReadonlySet<Restriction['kind']> = new Set([
  'end_of_life_passed',
  'component_not_usable',
  'end_of_life_undetermined',
  'checklist_missing',
]);

/** Le titre du verdict qui répond à un statut enregistré, pour comparer leur gravité. */
const TITLE_OF_STATUS: Readonly<Record<SafetyStatus, VerdictTitle>> = {
  disposed: 'disposed',
  immobilized: 'immobilized',
  to_inspect: 'to_inspect',
  authorized: 'usable',
};

/** Ce que la ligne Sécurité de la fiche affiche. */
export type SafetyDisplay =
  /** Le statut enregistré : rien d'automatique ne le dépasse. */
  | { readonly kind: 'recorded'; readonly status: SafetyStatus }
  /**
   * Une raison automatique restreint plus que le statut enregistré : sa pastille, « automatique »,
   * puis le statut enregistré en petit.
   */
  | {
      readonly kind: 'automatic';
      readonly title: Extract<
        VerdictTitle,
        'end_of_life' | 'not_usable' | 'to_inspect' | 'to_complete'
      >;
      readonly recordedStatus: SafetyStatus;
    };

/**
 * [PROPOSITION du 07/12, H125] La ligne Sécurité de la fiche n'affiche jamais plus permissif que
 * le verdict (design system, Verdict). Quand la raison la plus grave du verdict est automatique
 * (Fin de vie, Non utilisable par un composant, À contrôler par l'échéance, À compléter) et plus
 * grave que le statut enregistré, la ligne montre cette raison ; sinon, le statut enregistré.
 */
export function safetyDisplay(recordedStatus: SafetyStatus, verdict: Verdict): SafetyDisplay {
  const first = verdict.restrictions[0];
  const automatic =
    first !== undefined &&
    (AUTOMATIC_RESTRICTIONS.has(first.kind) ||
      (first.kind === 'to_inspect' && first.cause !== 'recorded'));
  if (!first || !automatic) return { kind: 'recorded', status: recordedStatus };
  const title = TITLE_OF_RESTRICTION[first.kind];
  if (severity(title) >= severity(TITLE_OF_STATUS[recordedStatus])) {
    return { kind: 'recorded', status: recordedStatus };
  }
  return {
    kind: 'automatic',
    title: title as Extract<SafetyDisplay, { kind: 'automatic' }>['title'],
    recordedStatus,
  };
}
