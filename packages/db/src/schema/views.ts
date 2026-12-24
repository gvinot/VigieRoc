/**
 * La vue `equipment_effective_status` (phase C, « Statut effectif et verdicts »). Son SQL est écrit
 * à la main dans la migration ; Drizzle n'en connaît que les colonnes, pour la lire.
 *
 * Elle donne les mêmes verdicts qu'`evaluateVerdict` (packages/domain) : le test de concordance le
 * vérifie (D-22). Changer l'une oblige à changer l'autre.
 */
import type {
  EffectiveSafetyStatusCode,
  LoanMode,
  NotAuthorizedReason,
  VerdictTitle,
} from '@app/domain';
import { boolean, date, pgView, text, uuid } from 'drizzle-orm/pg-core';

export const equipmentEffectiveStatus = pgView('equipment_effective_status', {
  equipmentId: uuid('equipment_id').notNull(),
  /** Le statut de sécurité affiché, « non autorisé » compris. */
  effectiveStatus: text('effective_status').$type<EffectiveSafetyStatusCode>().notNull(),
  notAuthorizedReason: text('not_authorized_reason').$type<NotAuthorizedReason>(),
  /** Le titre du bandeau (composant Verdict). */
  verdict: text('verdict').$type<VerdictTitle>().notNull(),
  isUsable: boolean('is_usable').notNull(),
  /** Prêtable en sortie officielle ; en perso, il faut aussi `loan_mode = 'personal_allowed'`. */
  isLoanable: boolean('is_loanable').notNull(),
  /** RM-28 : la modalité effective, la plus précise des trois niveaux. */
  loanMode: text('loan_mode').$type<LoanMode>().notNull(),
  /** RM-33 : utilisable, et date limite dans le délai du club. */
  isEndOfLifeNear: boolean('is_end_of_life_near').notNull(),
  /** La date du jour qui a servi au calcul (`app_today()`). */
  asOf: date('as_of').notNull(),
}).existing();
