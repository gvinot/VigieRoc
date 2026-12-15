/**
 * Parcours P8, décider après une anomalie (OPS-11, OPS-09) : RM-04, RM-05, RM-06, RM-10, RM-15,
 * RM-29, section 4 de la phase B et Q39. Phase D : « /anomalies/{id}/decision pour décider » et
 * « /disposals/{id}/approval pour valider un rebut ». Chaque écriture porte une clé d'idempotence.
 *
 * L'API décide de tout : ce qui est permis, les statuts, la date limite recalculée et le verdict.
 * L'écran n'affiche que ce qu'elle renvoie.
 */
import {
  ACCESS_MODES,
  ANOMALY_DECISIONS,
  ANOMALY_NATURES,
  ANOMALY_SEVERITIES,
  DECISION_OUTCOMES,
  DISPOSAL_STATUSES,
  INSPECTION_RESULTS,
  PHYSICAL_CONDITIONS,
  SAFETY_STATUSES,
} from '@app/domain';
import { z } from 'zod';
import {
  DateTimeSchema,
  IdSchema,
  InternalCodeSchema,
  IsoDateSchema,
  PersonRefSchema,
} from './common';
import { PhotoSchema } from './documents';
import { EquipmentDetailSchema } from './equipment';
import { EventSchema } from './events';
import { ReturnAnomalySchema, ReturnProblemSchema } from './returns';

const OUTCOMES = Object.values(DECISION_OUTCOMES) as [
  (typeof DECISION_OUTCOMES)[keyof typeof DECISION_OUTCOMES],
  ...(typeof DECISION_OUTCOMES)[keyof typeof DECISION_OUTCOMES][],
];

/** Un motif saisi : obligatoire là où la règle le demande (RM-04, RM-06). */
const ReasonSchema = z.string().trim().min(1);

// --- File des anomalies (OPS-11) -------------------------------------------------------------------

/** Une anomalie ouverte dans la file : l'équipement, ce qui a été vu, par qui, et sa gravité. */
export const AnomalySummarySchema = z.object({
  id: IdSchema,
  equipmentId: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string(),
  modelName: z.string(),
  description: z.string(),
  /** Q39 ; absente pour une anomalie signalée avant les gravités. */
  severity: z.enum(ANOMALY_SEVERITIES).optional(),
  reportedOn: IsoDateSchema,
  reportedBy: PersonRefSchema,
  /** L'équipement est-il immobilisé aujourd'hui ? Sinon, il reste utilisable (Q39, mineure). */
  immobilized: z.boolean(),
  /** L'ensemble d'un composant rattaché : la dégaine d'un mousqueton. */
  setCode: InternalCodeSchema.optional(),
  /** [HYPOTHÈSE H69] Aucune décision ne passe : un rebut proposé attend l'administrateur (H65). */
  awaitingDisposal: z.boolean(),
});
export type AnomalySummary = z.infer<typeof AnomalySummarySchema>;

/** GET /anomalies : les anomalies ouvertes, les plus graves d'abord, puis les plus anciennes (Q39). */
export const AnomaliesSchema = z.object({ items: z.array(AnomalySummarySchema) });
export type Anomalies = z.infer<typeof AnomaliesSchema>;

// --- Une anomalie (OPS-09) -------------------------------------------------------------------------

/** Un contrôle lié à l'anomalie, pour la remise en service (RM-05, [HYPOTHÈSE H43]). */
export const AnomalyInspectionSchema = z.object({
  id: IdSchema,
  result: z.enum(INSPECTION_RESULTS),
  inspectedOn: IsoDateSchema,
  recordedAt: DateTimeSchema,
  inspector: PersonRefSchema,
});

/** Un composant libre qui peut entrer dans l'ensemble (RM-15, [HYPOTHÈSE H44]). */
export const ReplacementCandidateSchema = z.object({
  code: InternalCodeSchema,
  modelName: z.string(),
  siteName: z.string(),
});

/** Un composant rattaché à l'ensemble, et ceux qui peuvent le remplacer. */
export const SetComponentSchema = z.object({
  code: InternalCodeSchema,
  typeName: z.string(),
  modelName: z.string(),
  safetyStatus: z.enum(SAFETY_STATUSES),
  /** L'anomalie porte sur ce composant. */
  inCause: z.boolean(),
  candidates: z.array(ReplacementCandidateSchema),
});

export const AnomalyDetailSchema = z.object({
  id: IdSchema,
  status: z.enum(['open', 'decided']),
  description: z.string(),
  severity: z.enum(ANOMALY_SEVERITIES).optional(),
  /** [VALIDÉ le 07/12] La nature ; absente pour une anomalie signalée avant les natures. */
  nature: z.enum(ANOMALY_NATURES).optional(),
  /**
   * L'état physique déclaré au signalement (dégât constaté) ou noté par le contrôle non conforme
   * qui a ouvert l'anomalie, et qui l'a déclaré ([HYPOTHÈSE H147]).
   */
  declaredCondition: z
    .object({ condition: z.enum(PHYSICAL_CONDITIONS), declaredBy: PersonRefSchema })
    .optional(),
  /**
   * P8 ([VALIDÉ le 07/12]) : l'état physique proposé à la décision, que la personne habilitée
   * confirme ou corrige : l'état déclaré, sinon l'état actuel (`decisionConditionPrefill`).
   */
  decisionCondition: z.enum(PHYSICAL_CONDITIONS),
  /** L'état retenu par la décision. */
  decidedCondition: z.enum(PHYSICAL_CONDITIONS).optional(),
  reportedOn: IsoDateSchema,
  reportedBy: PersonRefSchema,
  /** Signalée pendant un retour (P6). */
  duringReturn: z.boolean(),
  /** P8, étape 1 : les photos du signalement. */
  photos: z.array(PhotoSchema),
  decision: z.enum(OUTCOMES).optional(),
  decidedBy: PersonRefSchema.optional(),
  decidedOn: IsoDateSchema.optional(),
  note: z.string().optional(),
  /** L'équipement de l'anomalie, avec le verdict d'evaluateVerdict. */
  equipment: EquipmentDetailSchema,
  /**
   * Ce qui se contrôle pour la remise en service, et ce qui part en maintenance : l'équipement, ou
   * l'ensemble d'un composant rattaché (P7, RM-29).
   */
  target: z.object({ id: IdSchema, code: InternalCodeSchema, modelName: z.string() }),
  /**
   * Les suites possibles selon l'état (`possibleDecisions`, audit du club du 12/12) : remettre en
   * service seulement un équipement immobilisé (RM-05), remplacer un composant seulement dans un
   * ensemble (RM-15), proposer le rebut sauf pour un composant rattaché (H47). Les permissions de
   * l'utilisateur ne sont pas appliquées ici.
   */
  possibleDecisions: z.array(z.enum(ANOMALY_DECISIONS)),
  /** Les contrôles liés à l'anomalie, le plus récent d'abord. */
  inspections: z.array(AnomalyInspectionSchema),
  /** RM-15 : présent pour un ensemble ou un composant rattaché ; « sans objet » sinon. */
  set: z
    .object({
      code: InternalCodeSchema,
      modelName: z.string(),
      typeName: z.string(),
      components: z.array(SetComponentSchema),
    })
    .optional(),
  /** Le rebut en cours, proposé ou validé (RM-06). */
  disposal: z.object({ id: IdSchema, status: z.enum(DISPOSAL_STATUSES) }).optional(),
  /**
   * [HYPOTHÈSE H55] Une anomalie ouverte dont aucune décision ne passe : le rebut de l'équipement,
   * ou de son ensemble, est proposé et attend l'administrateur (`anomaly.disposal_proposed`,
   * RM-06). L'écran le dit avant tout choix.
   */
  awaitingDisposal: z
    .object({
      id: IdSchema,
      code: InternalCodeSchema,
      proposedBy: PersonRefSchema,
      proposedOn: IsoDateSchema,
      reason: z.string(),
    })
    .optional(),
});
export type AnomalyDetail = z.infer<typeof AnomalyDetailSchema>;

// --- Décider (POST /anomalies/{id}/decision) -------------------------------------------------------

/**
 * Les décisions de P8. RM-04 : la levée d'une restriction est motivée ; RM-05 : la remise
 * en service cite le contrôle conforme lié à l'anomalie. [VALIDÉ le 07/12] Chacune porte
 * l'état physique de l'équipement de l'anomalie, confirmé ou corrigé (obligatoire).
 */
const DecidedCondition = { physicalCondition: z.enum(PHYSICAL_CONDITIONS) };
export const AnomalyDecisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('return_to_service'),
    inspectionId: IdSchema,
    reason: ReasonSchema,
    ...DecidedCondition,
  }),
  z.object({
    decision: z.literal('replace_component'),
    removedCode: InternalCodeSchema,
    addedCode: InternalCodeSchema,
    /** RM-15 : le composant retiré est rebuté (rebut proposé, RM-06) ou réaffecté. */
    removedOutcome: z.enum(['disposal', 'reassigned']),
    ...DecidedCondition,
  }),
  z.object({
    decision: z.literal('send_to_maintenance'),
    reason: ReasonSchema,
    ...DecidedCondition,
  }),
  z.object({ decision: z.literal('propose_disposal'), reason: ReasonSchema, ...DecidedCondition }),
  /**
   * [PROPOSITION du 15/12] Q80 : clore l'anomalie, l'équipement reste en service. Seulement un
   * équipement non immobilisé ; le statut de sécurité ne change pas (RM-04), le motif est
   * obligatoire.
   */
  z.object({ decision: z.literal('close_in_service'), reason: ReasonSchema, ...DecidedCondition }),
]);
export type AnomalyDecisionRequest = z.infer<typeof AnomalyDecisionSchema>;

/** → 200 : l'anomalie après la décision, l'équipement concerné et le journal écrit. */
export const AnomalyDecidedSchema = z.object({
  anomaly: AnomalyDetailSchema,
  /** L'équipement dont le verdict a changé : celui de l'anomalie, ou son ensemble. */
  equipment: EquipmentDetailSchema,
  events: z.array(EventSchema).min(1),
});
export type AnomalyDecided = z.infer<typeof AnomalyDecidedSchema>;

// --- Retour de maintenance (section 4) ------------------------------------------------------------

/**
 * POST /equipment/{id}/maintenance-return → 200 ([HYPOTHÈSE H46]) : l'équipement, redevenu
 * disponible, avec son verdict ; l'anomalie rouverte s'il est immobilisé, pour la décision de P8.
 */
export const MaintenanceReturnedSchema = z.object({
  equipment: EquipmentDetailSchema,
  reopenedAnomalyId: IdSchema.optional(),
  events: z.array(EventSchema).min(1),
});
export type MaintenanceReturned = z.infer<typeof MaintenanceReturnedSchema>;

// --- Signalement depuis la fiche (OPS-08) ---------------------------------------------------------

/**
 * POST /anomalies (phase D : « /anomalies : signaler ») : un problème signalé depuis la fiche, avec
 * les mêmes champs qu'au retour (description, gravité Q39, immobilisation, photos). Ouvert à
 * `anomaly.report`, lecteur compris (section 7) ; l'API refuse selon `reportRefusal` (H55).
 */
export const AnomalyReportSchema = z.object({
  equipmentId: IdSchema,
  /** R22 : comment la fiche a été ouverte. */
  accessMode: z.enum(ACCESS_MODES),
  problem: ReturnProblemSchema,
});
export type AnomalyReport = z.infer<typeof AnomalyReportSchema>;

/** POST /anomalies → 201 : l'anomalie ouverte, la fiche avec son nouveau verdict et le journal. */
export const AnomalyReportedSchema = z.object({
  /** Hors retour, l'anomalie n'a pas d'emprunt d'origine, même sur un équipement emprunté. */
  anomaly: ReturnAnomalySchema.omit({ loanId: true }),
  equipment: EquipmentDetailSchema,
  /** « Anomalie signalée », puis « immobilisation » si le statut change. */
  events: z.array(EventSchema).min(1),
});
export type AnomalyReported = z.infer<typeof AnomalyReportedSchema>;

// --- Rebuts (OPS-11, administrateur) ---------------------------------------------------------------

export const DisposalSchema = z.object({
  id: IdSchema,
  status: z.enum(DISPOSAL_STATUSES),
  equipmentId: IdSchema,
  code: InternalCodeSchema,
  typeName: z.string(),
  modelName: z.string(),
  proposedBy: PersonRefSchema,
  proposedOn: IsoDateSchema,
  reason: z.string(),
  /** L'anomalie d'où vient la proposition. */
  anomaly: z
    .object({
      id: IdSchema,
      severity: z.enum(ANOMALY_SEVERITIES).optional(),
      reportedOn: IsoDateSchema,
    })
    .optional(),
  approvedBy: PersonRefSchema.optional(),
  approvedOn: IsoDateSchema.optional(),
  refusedBy: PersonRefSchema.optional(),
  refusedOn: IsoDateSchema.optional(),
  refusalReason: z.string().optional(),
  cancelledBy: PersonRefSchema.optional(),
  cancelledOn: IsoDateSchema.optional(),
  cancellationReason: z.string().optional(),
});
export type Disposal = z.infer<typeof DisposalSchema>;

/** GET /disposals : les rebuts proposés, en attente d'un administrateur, les plus anciens d'abord. */
export const DisposalsSchema = z.object({ items: z.array(DisposalSchema) });
export type Disposals = z.infer<typeof DisposalsSchema>;

/** GET /disposals/{id} : le rebut et la fiche, avec son verdict. */
export const DisposalDetailSchema = DisposalSchema.extend({ equipment: EquipmentDetailSchema });
export type DisposalDetail = z.infer<typeof DisposalDetailSchema>;

/**
 * POST /disposals/{id}/approval : valider ou refuser (RM-06). [HYPOTHÈSE H47] Le refus a un motif ;
 * la validation reprend celui de la proposition, comme la maquette RebutValidation.
 */
export const DisposalApprovalSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve') }),
  z.object({ decision: z.literal('refuse'), reason: ReasonSchema }),
]);
export type DisposalApproval = z.infer<typeof DisposalApprovalSchema>;

/**
 * POST /disposals : proposer le rebut d'un équipement en Fin de vie, sans anomalie ([PROPOSITION
 * du 07/12, H126]), avec `disposal.propose` et un motif (P8, RM-06). Il attend un administrateur.
 */
export const DisposalProposalSchema = z.object({ equipmentId: IdSchema, reason: ReasonSchema });
export type DisposalProposal = z.infer<typeof DisposalProposalSchema>;

/** POST /disposals/{id}/cancellation : annuler un rebut validé, avec motif (RM-06). */
export const DisposalCancellationSchema = z.object({ reason: ReasonSchema });
export type DisposalCancellation = z.infer<typeof DisposalCancellationSchema>;

/** → 200 : le rebut après l'opération, la fiche et le journal. */
export const DisposalDecidedSchema = z.object({
  disposal: DisposalSchema,
  equipment: EquipmentDetailSchema,
  events: z.array(EventSchema).min(1),
});
export type DisposalDecided = z.infer<typeof DisposalDecidedSchema>;
