/**
 * Lectures de l'API utilisées par les écrans, avec leur cache TanStack Query (phase D).
 */
import {
  BorrowerSearchResultSchema,
  InspectionPreviewSchema,
  InspectionRecordedSchema,
  InspectionTemplateSchema,
  InspectionsDueSchema,
  LoanCreatedSchema,
  MeSchema,
  NeighborsResponseSchema,
  ROUTES,
  ReturnPreviewSchema,
  ReturnRecordedSchema,
  ScanResponseSchema,
  SiteListSchema,
  route,
  type InspectionCreate,
  type InspectionPreviewRequest,
  type PersonalLoanCreate,
  type ReturnCreate,
} from '@app/contracts';
import type { LoanKind } from '@app/domain';
import { QueryClient, keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError, getJson, postForRead, postJson } from './client';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Un code inconnu ou une permission manquante ne se corrige pas en réessayant.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status < 500) && failures < 2,
        staleTime: 30_000,
      },
    },
  });
}

/**
 * Résoudre un code (OPS-01) : l'équipement, son verdict et les actions permises. Sert aussi aux
 * fiches voisines (OPS-02) : c'est la seule lecture qui rend les actions, et le mode d'accès
 * (scan ou glissement) reste porté par l'écran, qui le joindra aux opérations (R22).
 */
export const scanQuery = (code: string) =>
  queryOptions({
    queryKey: ['scan', code],
    queryFn: () => getJson(ScanResponseSchema, route(ROUTES.scan, { code })),
  });

/**
 * Un équipement scanné pour un prêt (OPS-03) : le verdict et les actions sont ceux
 * d'evaluateVerdict pour cette nature de prêt. Toujours relu : l'état d'un équipement change.
 */
export const loanScanQuery = (code: string, loanKind: LoanKind) =>
  queryOptions({
    queryKey: ['scan', code, loanKind],
    queryFn: () => getJson(ScanResponseSchema, route(ROUTES.scan, { code }), { loanKind }),
    staleTime: 0,
  });

/** OPS-03, étape 2 : les adhérents qui correspondent, avec leur participation de l'exercice. */
export const useBorrowerSearch = (q: string) =>
  useQuery({
    queryKey: ['borrowers', q],
    queryFn: () => getJson(BorrowerSearchResultSchema, ROUTES.borrowers, { q }),
    placeholderData: keepPreviousData,
  });

/** POST /loans, emprunt perso (P5). */
export const createPersonalLoan = (body: PersonalLoanCreate, idempotencyKey: string) =>
  postJson(LoanCreatedSchema, ROUTES.loans, body, idempotencyKey);

/**
 * P6, OPS-04 : les codes scannés rattachés à leurs emprunts, ce qui revient et ce qui manque.
 * Toujours relu : un autre bénévole peut avoir enregistré un retour entre-temps.
 */
export const returnPreviewQuery = (codes: readonly string[]) =>
  queryOptions({
    queryKey: ['returns', 'preview', codes],
    queryFn: () => postForRead(ReturnPreviewSchema, ROUTES.returnPreview, { codes }),
    staleTime: 0,
  });

/** POST /returns (P6). */
export const recordReturn = (body: ReturnCreate, idempotencyKey: string) =>
  postJson(ReturnRecordedSchema, ROUTES.returns, body, idempotencyKey);

/** L'utilisateur connecté, ses permissions et son habilitation EPI (D-11). */
export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => getJson(MeSchema, ROUTES.me) });

/** P7, OPS-11 : les contrôles à faire. Toujours relue : un contrôle enregistré en sort. */
export const inspectionsDueQuery = () =>
  queryOptions({
    queryKey: ['inspections', 'due'],
    queryFn: () => getJson(InspectionsDueSchema, ROUTES.inspectionsDue),
    staleTime: 0,
  });

/**
 * P7, OPS-07 : la liste de points d'un équipement, ou le refus du contrôle avec sa raison (Q22,
 * H6, H20). Toujours relue : le statut d'un équipement change.
 */
export const inspectionTemplateQuery = (equipmentId: string) =>
  queryOptions({
    queryKey: ['inspections', 'template', equipmentId],
    queryFn: () =>
      getJson(
        InspectionTemplateSchema,
        route(ROUTES.equipmentInspectionTemplate, { id: equipmentId }),
      ),
    staleTime: 0,
  });

/** P7, OPS-07 : le résultat d'un contrôle avant de l'enregistrer, calculé par l'API. */
export const inspectionPreviewQuery = (body: InspectionPreviewRequest) =>
  queryOptions({
    queryKey: ['inspections', 'preview', body],
    queryFn: () => postForRead(InspectionPreviewSchema, ROUTES.inspectionPreview, body),
    staleTime: 0,
  });

/** POST /inspections (P7). */
export const recordInspection = (body: InspectionCreate, idempotencyKey: string) =>
  postJson(InspectionRecordedSchema, ROUTES.inspections, body, idempotencyKey);

export const useScan = (code: string | undefined) =>
  useQuery({ ...scanQuery(code ?? ''), enabled: code !== undefined });

/** Options de la série (OPS-02) : elles valent jusqu'à la sortie de la série. */
export interface SeriesOptions {
  /** Site de l'équipement d'où part la série. */
  readonly originSiteId: string;
  readonly includeOtherSites: boolean;
  readonly showDisposed: boolean;
}

export const neighborsQuery = (equipmentId: string, options: SeriesOptions) =>
  queryOptions({
    queryKey: ['neighbors', equipmentId, options],
    queryFn: () =>
      getJson(NeighborsResponseSchema, route(ROUTES.equipmentNeighbors, { id: equipmentId }), {
        originSiteId: options.originSiteId,
        includeOtherSites: options.includeOtherSites,
        showDisposed: options.showDisposed,
      }),
  });

export const useNeighbors = (equipmentId: string | undefined, options: SeriesOptions) =>
  useQuery({ ...neighborsQuery(equipmentId ?? '', options), enabled: equipmentId !== undefined });

export const useSites = () =>
  useQuery({
    queryKey: ['sites'],
    queryFn: () => getJson(SiteListSchema, ROUTES.sites),
    staleTime: Infinity,
  });
