/**
 * Emails à l'emprunteur (phase B, section 8) : dans le prototype, ils ne partent pas. L'API
 * simulée les range dans une boîte d'envoi et renvoie un aperçu du message (phase B, section 9).
 *
 * Le même aperçu sert au prêt (le matériel emprunté) et servira au retour (les manquants).
 */
import { z } from 'zod';
import { InternalCodeSchema } from './common';

export const EmailPreviewSchema = z.object({
  to: z.email(),
  subject: z.string().min(1),
  text: z.string().min(1),
  /** Le matériel du message : code et désignation, c'est-à-dire le type (glossaire). */
  items: z.array(z.object({ code: InternalCodeSchema, designation: z.string().min(1) })).min(1),
});
export type EmailPreview = z.infer<typeof EmailPreviewSchema>;
