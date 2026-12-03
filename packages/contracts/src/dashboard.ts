/**
 * Tableau de bord (TDB-01, P1) : indicateurs et alertes de la phase B, section 5.
 * Chaque indicateur ouvre la liste filtrée des équipements concernés.
 */
import { ALERT_SEVERITIES } from '@app/domain';
import { z } from 'zod';
import { CentsSchema, IdSchema, IsoDateSchema } from './common';
import { AlertTypeSchema } from './equipment';

export const DashboardQuerySchema = z.object({
  siteId: IdSchema.optional(),
  categoryId: IdSchema.optional(),
});

const Count = z.number().int().nonnegative();

export const DashboardSummarySchema = z.object({
  asOf: IsoDateSchema,
  /** Équipements non rebutés. */
  inService: Count,
  usable: Count,
  /** Non rebutés et non utilisables, ventilés par raison principale. */
  notUsable: z.object({
    total: Count,
    immobilized: Count,
    toInspect: Count,
    inspectionOverdue: Count,
    endOfLifePassed: Count,
    endOfLifeUndetermined: Count,
    componentNotUsable: Count,
  }),
  /** Verdict Prêtable, moins les quantités réservées aujourd'hui. */
  loanable: Count,
  onLoan: z.object({ total: Count, overdue: Count, long: Count }),
  /** Quantités réservées sur les 30 prochains jours. */
  reservedNext30Days: Count,
  /** Échéance dans l'horizon du club ; les échus sont comptés dans notUsable. */
  inspectionsSoon: Count,
  /** L'horizon de « Contrôles à venir », en jours : paramètre du club (30 par défaut, PAR-09). */
  inspectionSoonDays: z.number().int().positive(),
  /** Le total est celui de l'API : l'écran n'additionne rien (TDB-01). */
  obsolescence: z.object({ n1: Count, n2: Count, passed: Count, total: Count }),
  missing: Count,
  openAnomalies: Count,
  /** Phase B, section 5 : les anomalies ouvertes, ventilées par gravité (Q39). */
  openAnomaliesBySeverity: z.object({ critical: Count, major: Count, minor: Count }),
  recordsIncomplete: Count,
  /** Valeur d'achat du parc : visible avec finance.read seulement. */
  purchaseValueCents: CentsSchema.optional(),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const AlertGroupSchema = z.object({
  type: AlertTypeSchema,
  severity: z.enum(ALERT_SEVERITIES),
  count: z.number().int().positive(),
});

/** Les alertes présentes, triées par gravité, la sécurité d'abord. */
export const AlertsResponseSchema = z.object({ items: z.array(AlertGroupSchema) });
export type AlertsResponse = z.infer<typeof AlertsResponseSchema>;
