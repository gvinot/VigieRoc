/**
 * Le verdict tel qu'il voyage : la forme exacte de celui que calcule packages/domain.
 * L'écran l'affiche, il ne le recalcule jamais.
 */
import {
  AVAILABILITIES,
  EVENT_TYPES,
  LOAN_KINDS,
  LOAN_MODES,
  NOT_AUTHORIZED_REASONS,
  SAFETY_STATUSES,
  VERDICT_TITLES,
  type EffectiveSafetyStatus,
  type EndOfLife,
  type Verdict,
} from '@app/domain';
import { z } from 'zod';
import { DateTimeSchema, IdSchema, IsoDateSchema, PersonRefSchema } from './common';

const MissingDataSchema = z.enum(['manufacture_date', 'first_use_date', 'lifespan_rule']);

export const EndOfLifeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('known'),
    date: IsoDateSchema,
    boundBy: z.enum(['manufacture', 'storage', 'first_use', 'component']),
    earliestAssumed: z.enum(['month', 'year']).optional(),
    ruleId: z.string().optional(),
    componentCode: z.string().optional(),
  }),
  z.object({
    kind: z.literal('undetermined'),
    missing: z.array(MissingDataSchema).readonly(),
    ruleId: z.string().optional(),
  }),
  z.object({
    kind: z.literal('none'),
    reason: z.enum(['unlimited', 'not_ppe', 'not_in_service']),
    ruleId: z.string().optional(),
  }),
]);

export const VerdictTitleSchema = z.enum(VERDICT_TITLES);

const RestrictionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('disposed') }),
  z.object({ kind: z.literal('immobilized') }),
  z.object({ kind: z.literal('end_of_life_passed'), endOfLifeOn: IsoDateSchema }),
  z.object({
    kind: z.literal('component_not_usable'),
    components: z.array(z.object({ code: z.string(), title: VerdictTitleSchema })).readonly(),
  }),
  z.object({
    kind: z.literal('to_inspect'),
    cause: z.enum(['recorded', 'inspection_missing', 'inspection_overdue']),
    dueOn: IsoDateSchema.optional(),
  }),
  z.object({
    kind: z.literal('end_of_life_undetermined'),
    missing: z.array(MissingDataSchema).readonly(),
  }),
  /** [PROPOSITION du 06/12, H118] Le type est un EPI sans liste de contrôle. */
  z.object({ kind: z.literal('checklist_missing') }),
]);

const LoanBlockerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('availability'),
    availability: z.enum(AVAILABILITIES).exclude(['available']),
  }),
  z.object({ kind: z.literal('loan_disabled') }),
  z.object({
    kind: z.literal('loan_mode'),
    mode: z.enum(LOAN_MODES),
    requested: z.enum(LOAN_KINDS).optional(),
  }),
  z.object({ kind: z.literal('attached_to_set'), parentCode: z.string() }),
  /** Décision du club du 06/12 : « Ce site ne prête pas » (H119). */
  z.object({ kind: z.literal('site_not_lending') }),
]);

export const VerdictSchema = z.object({
  title: VerdictTitleSchema,
  usable: z.boolean(),
  loanable: z.boolean(),
  restrictions: z.array(RestrictionSchema).readonly(),
  loanBlockers: z.array(LoanBlockerSchema).readonly(),
  endOfLifeNear: z.object({ date: IsoDateSchema, daysLeft: z.number().int() }).optional(),
  validUntil: z
    .object({
      date: IsoDateSchema,
      by: z.enum(['inspection', 'end_of_life']),
      componentCode: z.string().optional(),
    })
    .optional(),
});
export type VerdictDto = z.infer<typeof VerdictSchema>;

/**
 * [VALIDÉ le 07/12] Le statut de sécurité effectif (`effectiveSafetyStatus`) : un des quatre
 * statuts enregistrés, ou « non autorisé », calculé, avec sa raison. L'API le donne ; l'écran
 * l'affiche sans le déduire.
 */
export const EffectiveSafetyStatusSchema = z.union([
  z.object({ status: z.enum(SAFETY_STATUSES) }),
  z.object({ status: z.literal('not_authorized'), reason: z.enum(NOT_AUTHORIZED_REASONS) }),
]);
export type EffectiveSafetyStatusDto = z.infer<typeof EffectiveSafetyStatusSchema>;

/** Le verdict réduit d'une ligne de liste : une Pastille, pas une carte. */
export const VerdictBriefSchema = VerdictSchema.pick({ title: true, usable: true, loanable: true });

/**
 * Une décision humaine qui explique le verdict : « C. Martin · contrôle conforme le 12/10/2026 ».
 * Les causes automatiques se lisent dans le verdict lui-même (restrictions, validUntil).
 */
export const TraceDecisionSchema = z.object({
  eventId: IdSchema,
  eventType: z.enum(EVENT_TYPES),
  actor: PersonRefSchema,
  occurredAt: DateTimeSchema,
  /** Précision utile, par exemple la description d'une anomalie ou le motif d'un rebut annulé. */
  note: z.string().optional(),
  /**
   * [HYPOTHÈSE H47] La nature d'un « rebut annulé » : refusé avant d'être validé, ou annulé
   * après. Le journal n'a qu'un type d'événement pour les deux.
   */
  outcome: z.enum(['refused', 'cancelled']).optional(),
});

// Le domaine et le contrat ne doivent pas diverger : ces deux lignes cessent de compiler sinon.
export type DomainVerdictFitsContract = Verdict extends VerdictDto ? true : never;
export type DomainEndOfLifeFitsContract =
  EndOfLife extends z.infer<typeof EndOfLifeSchema> ? true : never;
export type DomainSafetyStatusFitsContract = EffectiveSafetyStatus extends EffectiveSafetyStatusDto
  ? true
  : never;
export const DOMAIN_FITS_CONTRACT: [
  DomainVerdictFitsContract,
  DomainEndOfLifeFitsContract,
  DomainSafetyStatusFitsContract,
] = [true, true, true];
