/**
 * Lectures de l'API utilisées par les écrans, avec leur cache TanStack Query (phase D).
 */
import {
  NeighborsResponseSchema,
  ROUTES,
  ScanResponseSchema,
  SiteListSchema,
  route,
} from '@app/contracts';
import { QueryClient, queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError, getJson } from './client';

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
