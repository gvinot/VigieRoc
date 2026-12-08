/**
 * Emails à l'emprunteur (phase B, section 8) : dans le prototype, ils ne partent pas. L'API
 * simulée les range dans une boîte d'envoi et renvoie un aperçu du message (phase B, section 9).
 *
 * Le même aperçu sert au prêt (le matériel emprunté), au retour (les manquants), à la
 * réservation d'une sortie (les quantités réservées, par type et par site), à la réservation perso
 * (acceptée, refusée ou expirée) et à l'invitation d'un adhérent (section 11).
 */
import { z } from 'zod';
import { InternalCodeSchema } from './common';

export const EmailPreviewSchema = z.object({
  to: z.email(),
  subject: z.string().min(1),
  text: z.string().min(1),
  /**
   * Le matériel du message : code et désignation, c'est-à-dire le type (glossaire) ; pour une
   * réservation, la quantité et sa désignation. Vide pour une invitation à créer son compte
   * (section 11), qui ne parle d'aucun matériel.
   */
  items: z.array(
    z.union([
      z.object({ code: InternalCodeSchema, designation: z.string().min(1) }),
      z.object({ quantity: z.number().int().positive(), designation: z.string().min(1) }),
    ]),
  ),
});
export type EmailPreview = z.infer<typeof EmailPreviewSchema>;
