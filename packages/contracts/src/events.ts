/**
 * Journal : la fiche de vie d'un équipement (OPS-12, onglet Historique). Ajout seul (RM-07).
 */
import { ACCESS_MODES, EVENT_TYPES } from '@app/domain';
import { z } from 'zod';
import { DateTimeSchema, IdSchema, PageQuerySchema, PersonRefSchema, pageSchema } from './common';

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
});
export type EventDto = z.infer<typeof EventSchema>;

export const EventPageSchema = pageSchema(EventSchema);
export const EventListQuerySchema = PageQuerySchema;
