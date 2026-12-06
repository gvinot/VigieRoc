/**
 * Journal : la fiche de vie d'un équipement (OPS-12, onglet Historique). Ajout seul (RM-07).
 */
import { ACCESS_MODES, EVENT_TYPES } from '@app/domain';
import { z } from 'zod';
import {
  DateTimeSchema,
  IdSchema,
  PageQuerySchema,
  PersonRefSchema,
  listOf,
  pageSchema,
} from './common';

export const EventSchema = z.object({
  id: IdSchema,
  equipmentId: IdSchema,
  eventType: z.enum(EVENT_TYPES),
  /** Moment réel, qui peut précéder la saisie. */
  occurredAt: DateTimeSchema,
  recordedAt: DateTimeSchema,
  /** Absent pour le système (recalcul). */
  actor: PersonRefSchema.optional(),
  /** Obligatoire pour toute levée de restriction (RM-04). */
  reason: z.string().optional(),
  /** Mode d'accès à la fiche avant l'action (R22, OPS-02). */
  accessMode: z.enum(ACCESS_MODES).optional(),
  payload: z.record(z.string(), z.unknown()),
  loanId: IdSchema.optional(),
  inspectionId: IdSchema.optional(),
  anomalyId: IdSchema.optional(),
  disposalId: IdSchema.optional(),
  correctsEventId: IdSchema.optional(),
  /**
   * Ce qui s'est passé, en une phrase, pour l'historique ([HYPOTHÈSE H106]) : avant → après d'un
   * mouvement, prochaine échéance d'un contrôle, emprunteur et date de retour d'un emprunt… Le
   * motif (`reason`) et le mode d'accès s'y ajoutent à l'écran. Absente quand le libellé du type
   * suffit.
   */
  summary: z.string().optional(),
  /** RM-07 : l'événement est annulé par cette correction ; il reste au journal. */
  correctedByEventId: IdSchema.optional(),
  /** La sortie officielle de l'emprunt, pour mener à son écran (H106). */
  outingId: IdSchema.optional(),
});
export type EventDto = z.infer<typeof EventSchema>;

export const EventPageSchema = pageSchema(EventSchema);
export type EventPage = z.infer<typeof EventPageSchema>;

/**
 * Le journal d'un équipement, le plus récent d'abord ; `eventType` garde les types demandés,
 * séparés par des virgules (puces de l'historique, OPS-12, H106).
 */
export const EventListQuerySchema = PageQuerySchema.extend({
  eventType: listOf(z.enum(EVENT_TYPES)),
});
export type EventListQuery = z.input<typeof EventListQuerySchema>;
