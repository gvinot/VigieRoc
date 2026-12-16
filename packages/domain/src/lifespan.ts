/**
 * Date limite d'un équipement : RM-08, RM-09, RM-10, RM-32 et RM-34.
 *
 * La date limite est la date au-delà de laquelle l'équipement ne doit plus servir : il reste
 * utilisable ce jour-là, et ne l'est plus le lendemain (H1, VALIDÉ le 02/12). Elle est calculée
 * ici, une seule fois, puis gardée en cache en base (D-22).
 */
import {
  addMonths,
  compareDates,
  earliestPossibleDate,
  type DatePrecision,
  type IsoDate,
} from './dates';
import type { FirstUseStatus, SafetyStatus } from './statuses';

/** Portée d'une règle de durée de vie, de la plus spécifique à la plus générale (RM-09). */
export type LifespanScope =
  | { readonly level: 'model'; readonly modelId: string }
  | {
      readonly level: 'manufacturer_type';
      readonly manufacturerId: string;
      readonly typeId: string;
    }
  | { readonly level: 'type'; readonly typeId: string }
  | { readonly level: 'category'; readonly categoryId: string };

export const SCOPE_LEVELS = ['model', 'manufacturer_type', 'type', 'category'] as const;

/** Durées maximales en mois (phase C, lifespan_rules). Au moins une est renseignée. */
export interface LifespanDurations {
  /** Depuis la date de fabrication. */
  readonly fromManufactureMonths?: number;
  /** Stockage avant la première utilisation, compté depuis la fabrication. */
  readonly storageMonths?: number;
  /** Depuis la première utilisation. */
  readonly fromFirstUseMonths?: number;
}

/** Q43 [VALIDÉ le 02/12] : chaque règle dit d'où elle vient, une norme ou un fabricant. */
export const LIFESPAN_SOURCES = ['standard', 'manufacturer'] as const;
export type LifespanSource = (typeof LIFESPAN_SOURCES)[number];

export interface LifespanRule {
  readonly id: string;
  readonly source: LifespanSource;
  readonly scope: LifespanScope;
  /**
   * Durées de la règle, ou « unlimited » quand la notice annonce une durée de vie illimitée
   * (Q42, VALIDÉ le 02/12).
   */
  readonly durations: LifespanDurations | 'unlimited';
  /** Premier jour de validité de cette version. */
  readonly validFrom: IsoDate;
  /** Dernier jour de validité, inclus ; absent pour la version en cours. */
  readonly validUntil?: IsoDate;
}

/** Ce qu'il faut savoir d'un équipement pour choisir sa règle. */
export interface LifespanSubject {
  readonly modelId: string;
  readonly manufacturerId: string;
  readonly typeId: string;
  readonly categoryId: string;
}

function matches(scope: LifespanScope, s: LifespanSubject): boolean {
  switch (scope.level) {
    case 'model':
      return scope.modelId === s.modelId;
    case 'manufacturer_type':
      return scope.manufacturerId === s.manufacturerId && scope.typeId === s.typeId;
    case 'type':
      return scope.typeId === s.typeId;
    case 'category':
      return scope.categoryId === s.categoryId;
  }
}

function isValidOn(rule: LifespanRule, date: IsoDate): boolean {
  if (compareDates(date, rule.validFrom) < 0) return false;
  return rule.validUntil === undefined || compareDates(date, rule.validUntil) <= 0;
}

/**
 * RM-09 : la règle la plus spécifique s'applique (modèle, puis fabricant et type, puis type,
 * puis catégorie) ; entre norme et fabricant, la plus contraignante.
 *
 * Q43 [VALIDÉ le 02/12] : on retient la plus spécifique de chaque source, norme et fabricant.
 * computeEndOfLife garde ensuite la date la plus proche des deux.
 *
 * H3 [VALIDÉ le 02/12] : seules comptent les versions valides à la date du calcul.
 *
 * Deux règles de même source et de même portée valides le même jour sont une erreur de données
 * (contrainte d'exclusion en base) : elle est signalée comme telle.
 */
export function selectLifespanRules(
  rules: readonly LifespanRule[],
  subject: LifespanSubject,
  onDate: IsoDate,
): LifespanRule[] {
  const selected: LifespanRule[] = [];
  for (const source of LIFESPAN_SOURCES) {
    for (const level of SCOPE_LEVELS) {
      const found = rules.filter(
        (r) =>
          r.source === source &&
          r.scope.level === level &&
          matches(r.scope, subject) &&
          isValidOn(r, onDate),
      );
      if (found.length > 1) {
        throw new Error(
          `Règles de durée de vie en double (${source}, ${level}) : ${found.map((r) => r.id).join(', ')}`,
        );
      }
      if (found[0]) {
        selected.push(found[0]);
        break;
      }
    }
  }
  return selected;
}

/** Les dates de l'équipement qui entrent dans le calcul. */
export interface LifespanDates {
  readonly manufacturedOn?: IsoDate;
  /** Précision de la date de fabrication ; « day » si elle n'est pas précisée. */
  readonly manufacturedOnPrecision?: DatePrecision;
  readonly firstUseStatus: FirstUseStatus;
  /** Vide pour un équipement en service signifie : date de mise en service inconnue. */
  readonly firstUsedOn?: IsoDate;
  /** Précision de la mise en service (au mois depuis le 05/12) ; « day » si elle n'est pas précisée. */
  readonly firstUsedOnPrecision?: DatePrecision;
}

/** Donnée qui manque pour connaître la date limite (alerte « fiche à compléter », RM-08). */
export type MissingData = 'manufacture_date' | 'first_use_date' | 'lifespan_rule';

/** Durée qui fixe la date limite. */
export type EndOfLifeBound = 'manufacture' | 'storage' | 'first_use' | 'component';

/** Pourquoi un équipement n'a pas de date limite. */
export type NoEndOfLifeReason = 'unlimited' | 'not_ppe' | 'not_in_service';

export type EndOfLife =
  | {
      readonly kind: 'known';
      readonly date: IsoDate;
      /** Durée qui a donné la date la plus proche. */
      readonly boundBy: EndOfLifeBound;
      /**
       * RM-32 : précision de la date de départ, fabrication ou mise en service, quand elle a été
       * ramenée au plus tôt.
       */
      readonly earliestAssumed?: 'month' | 'year';
      /** Version de règle qui a produit la date (end_of_life_rule_id). */
      readonly ruleId?: string;
      /** Composant qui fixe la date d'un ensemble (RM-10). */
      readonly componentCode?: string;
    }
  | {
      readonly kind: 'undetermined';
      readonly missing: readonly MissingData[];
      readonly ruleId?: string;
    }
  | { readonly kind: 'none'; readonly reason: NoEndOfLifeReason; readonly ruleId?: string };

export interface ComputeEndOfLifeOptions {
  /** Le type de l'équipement est-il un EPI ? (equipment_types, « EPI ou non ») */
  readonly isPpe: boolean;
}

/**
 * RM-08 : la date limite est la plus proche des dates issues des règles ; une donnée manquante
 * la rend indéterminée. RM-32 : une date de fabrication imprécise est ramenée au plus tôt.
 *
 * - Les règles sont celles de selectLifespanRules : au plus une norme et un fabricant (Q43).
 * - Une règle à la date indéterminée rend la date limite indéterminée : on ne peut pas savoir
 *   laquelle est la plus proche.
 * - Sans règle applicable : indéterminée pour un EPI ; aucune date limite pour un équipement
 *   qui n'est pas un EPI (Q42, VALIDÉ le 02/12).
 */
export function computeEndOfLife(
  dates: LifespanDates,
  rules: readonly LifespanRule[],
  options: ComputeEndOfLifeOptions,
): EndOfLife {
  if (rules.length === 0) {
    return options.isPpe
      ? { kind: 'undetermined', missing: ['lifespan_rule'] }
      : { kind: 'none', reason: 'not_ppe' };
  }
  const results = rules.map((rule) => endOfLifeForRule(dates, rule));

  const undetermined = results.filter((r) => r.kind === 'undetermined');
  const first = undetermined[0];
  if (first) {
    const missing = [...new Set(undetermined.flatMap((r) => r.missing))];
    return first.ruleId === undefined
      ? { kind: 'undetermined', missing }
      : { kind: 'undetermined', missing, ruleId: first.ruleId };
  }

  let best: Extract<EndOfLife, { kind: 'known' }> | undefined;
  for (const r of results) {
    if (r.kind === 'known' && (!best || compareDates(r.date, best.date) < 0)) best = r;
  }
  if (best) return best;
  // Plus que des « sans date limite » : results compte au moins un élément.
  return results[0] ?? { kind: 'undetermined', missing: ['lifespan_rule'] };
}

/**
 * La date limite selon une seule règle.
 *
 * - Durée depuis la fabrication : toujours.
 * - Durée de stockage : seulement tant que l'équipement n'a jamais servi (H2, VALIDÉ le 02/12).
 * - Durée depuis la première utilisation : seulement une fois en service.
 * - Date de fabrication inconnue : date limite indéterminée (phase C, valeurs inconnues), sauf
 *   pour une règle comptée seulement depuis la première utilisation (Q103, VALIDÉ le 16/12).
 * - Le résultat tombe le même quantième que la date de départ, ou le dernier jour du mois
 *   s'il n'existe pas (H1, VALIDÉ le 02/12).
 */
function endOfLifeForRule(dates: LifespanDates, rule: LifespanRule): EndOfLife {
  const ruleId = rule.id;
  if (rule.durations === 'unlimited') return { kind: 'none', reason: 'unlimited', ruleId };

  const { fromManufactureMonths, storageMonths, fromFirstUseMonths } = rule.durations;
  const neverUsed = dates.firstUseStatus === 'never_used';

  // Q103 [VALIDÉ le 16/12, décision de Guillaume] : une règle comptée seulement depuis la première
  // utilisation n'a pas besoin de la date de fabrication. Toute autre règle la demande toujours
  // (phase C, valeurs inconnues ; Q102 et RM-08 inchangées).
  const usesManufacture = fromManufactureMonths !== undefined || storageMonths !== undefined;
  const missing: MissingData[] = [];
  if (usesManufacture && dates.manufacturedOn === undefined) missing.push('manufacture_date');
  if (!neverUsed && fromFirstUseMonths !== undefined && dates.firstUsedOn === undefined) {
    missing.push('first_use_date');
  }
  if (missing.length > 0) return { kind: 'undetermined', missing, ruleId };

  const precision = dates.manufacturedOnPrecision ?? 'day';
  const manufactured =
    dates.manufacturedOn === undefined
      ? undefined
      : earliestPossibleDate(dates.manufacturedOn, precision);
  const earliestAssumed = precision === 'day' ? undefined : precision;

  const candidates: { date: IsoDate; boundBy: EndOfLifeBound }[] = [];
  if (manufactured !== undefined && fromManufactureMonths !== undefined) {
    candidates.push({
      date: addMonths(manufactured, fromManufactureMonths),
      boundBy: 'manufacture',
    });
  }
  if (manufactured !== undefined && neverUsed && storageMonths !== undefined) {
    candidates.push({ date: addMonths(manufactured, storageMonths), boundBy: 'storage' });
  }
  // RM-32 vaut aussi pour la mise en service, saisie au mois depuis le 05/12.
  const firstUsePrecision = dates.firstUsedOnPrecision ?? 'day';
  if (!neverUsed && fromFirstUseMonths !== undefined && dates.firstUsedOn !== undefined) {
    candidates.push({
      date: addMonths(
        earliestPossibleDate(dates.firstUsedOn, firstUsePrecision),
        fromFirstUseMonths,
      ),
      boundBy: 'first_use',
    });
  }

  let best: { date: IsoDate; boundBy: EndOfLifeBound } | undefined;
  for (const c of candidates) if (!best || compareDates(c.date, best.date) < 0) best = c;

  // Une règle qui ne compte que depuis la première utilisation, sur un équipement jamais utilisé.
  if (!best) return { kind: 'none', reason: 'not_in_service', ruleId };

  const fromManufacture = best.boundBy === 'manufacture' || best.boundBy === 'storage';
  const assumed = fromManufacture
    ? earliestAssumed
    : firstUsePrecision === 'day'
      ? undefined
      : firstUsePrecision;
  return {
    kind: 'known',
    date: best.date,
    boundBy: best.boundBy,
    ruleId,
    ...(assumed ? { earliestAssumed: assumed } : {}),
  };
}

/** Un composant d'ensemble et sa date limite. */
export interface ComponentEndOfLife {
  readonly code: string;
  readonly endOfLife: EndOfLife;
}

/**
 * RM-10 : la date limite d'un ensemble est la plus proche de celles de ses composants (et de la
 * sienne, s'il en a une). H5 [VALIDÉ le 02/12] : un composant à la date indéterminée rend celle
 * de l'ensemble indéterminée, car on ne peut pas savoir quelle date est la plus proche.
 */
export function combineEndOfLife(
  own: EndOfLife | undefined,
  components: readonly ComponentEndOfLife[],
): EndOfLife {
  const all: { code?: string; endOfLife: EndOfLife }[] = [
    ...(own ? [{ endOfLife: own }] : []),
    ...components,
  ];

  const missing = new Set<MissingData>();
  for (const { endOfLife } of all) {
    if (endOfLife.kind === 'undetermined') for (const m of endOfLife.missing) missing.add(m);
  }
  if (all.some((x) => x.endOfLife.kind === 'undetermined')) {
    return { kind: 'undetermined', missing: [...missing] };
  }

  let best: { code?: string; endOfLife: Extract<EndOfLife, { kind: 'known' }> } | undefined;
  for (const x of all) {
    const e = x.endOfLife;
    if (e.kind !== 'known') continue;
    if (!best || compareDates(e.date, best.endOfLife.date) < 0) {
      best = x.code === undefined ? { endOfLife: e } : { code: x.code, endOfLife: e };
    }
  }
  if (!best) {
    // Plus que des « sans date limite », ou rien du tout : on ne déduit pas une absence de limite.
    const none = all.find((x) => x.endOfLife.kind === 'none');
    return none?.endOfLife ?? { kind: 'undetermined', missing: ['lifespan_rule'] };
  }
  if (best.code === undefined) return best.endOfLife;
  const { date, earliestAssumed } = best.endOfLife;
  return {
    kind: 'known',
    date,
    boundBy: 'component',
    componentCode: best.code,
    ...(earliestAssumed ? { earliestAssumed } : {}),
  };
}

/** Une fin de vie : une date limite connue et dépassée à la date du jour. */
export function isEndOfLifePassed(endOfLife: EndOfLife, today: IsoDate): boolean {
  return endOfLife.kind === 'known' && compareDates(today, endOfLife.date) > 0;
}

/** RM-34 : le motif écrit au journal quand une fin de vie est levée. */
export const END_OF_LIFE_LIFTED_REASON = 'Fin de vie levée par une modification de date';

/**
 * [VALIDÉ le 07/12] RM-34 : une modification de date (une date de l'équipement, de son modèle ou
 * d'une règle de durée de vie) fait-elle disparaître une fin de vie ? Avant, la date limite était
 * dépassée ; après, elle ne l'est plus. [HYPOTHÈSE H129] Une date limite devenue indéterminée ou
 * « sans date limite » lève aussi la fin de vie. Compléter une fiche « à compléter » part d'une
 * date limite indéterminée : ce n'est jamais une fin de vie levée.
 */
export function endOfLifeLifted(before: EndOfLife, after: EndOfLife, today: IsoDate): boolean {
  return isEndOfLifePassed(before, today) && !isEndOfLifePassed(after, today);
}

/**
 * [VALIDÉ le 07/12] RM-34 : le statut enregistré après une modification de date. Si une fin de
 * vie disparaît, un équipement autorisé passe « à contrôler » ; il ne redevient jamais autorisé
 * sans une personne (RM-04). [HYPOTHÈSE H129] À contrôler, immobilisé ou rebuté, il le reste : ces
 * statuts restreignent déjà autant ou plus.
 */
export function safetyStatusAfterDateChange(
  recorded: SafetyStatus,
  before: EndOfLife,
  after: EndOfLife,
  today: IsoDate,
): SafetyStatus {
  return recorded === 'authorized' && endOfLifeLifted(before, after, today)
    ? 'to_inspect'
    : recorded;
}
