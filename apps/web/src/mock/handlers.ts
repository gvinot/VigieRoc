/**
 * Routes de lecture du contrat v0, servies par MSW. Chaque réponse est validée contre le
 * contrat avant de partir (phase D) : une divergence lève une erreur au lieu de passer en silence.
 */
import {
  AlertsResponseSchema,
  DashboardQuerySchema,
  DashboardSummarySchema,
  DemoProfileChoiceSchema,
  DemoProfileListSchema,
  EquipmentDetailSchema,
  EquipmentListQuerySchema,
  EquipmentPageSchema,
  EquipmentTypeListSchema,
  EventListQuerySchema,
  EventPageSchema,
  MeSchema,
  NeighborsQuerySchema,
  NeighborsResponseSchema,
  ROUTES,
  ScanResponseSchema,
  SiteListSchema,
  type Problem,
} from '@app/contracts';
import type { Permission } from '@app/domain';
import { http, HttpResponse } from 'msw/http';
import type { z } from 'zod';
import { InvalidRequestError, NotFoundError, type MockStore } from './store';

/** Toute origine : le même jeu de routes sert dans le navigateur et dans les tests Node. */
const anyOrigin = (path: string) => `*${path}`;

function problem(status: number, code: string, title: string, detail?: string) {
  const body: Problem = { type: 'about:blank', title, status, code, ...(detail ? { detail } : {}) };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

function ok<S extends z.ZodType>(schema: S, data: z.input<S>) {
  return HttpResponse.json(schema.parse(data) as object);
}

function query(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}

function param(value: string | readonly string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

/** Erreurs métier → problem+json ; le reste est une erreur de programmation et remonte. */
function guarded(
  store: MockStore,
  permission: Permission | undefined,
  run: () => Response,
): Response {
  if (permission && !store.can(permission)) {
    return problem(
      403,
      'auth.forbidden',
      'Action non permise',
      `Permission requise : ${permission}`,
    );
  }
  try {
    return run();
  } catch (error) {
    if (error instanceof NotFoundError)
      return problem(404, error.code, 'Introuvable', error.message);
    if (error instanceof InvalidRequestError)
      return problem(400, error.code, 'Requête invalide', error.message);
    throw error;
  }
}

function parsed<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join(' ; ');
    throw new InvalidRequestError('request.invalid', detail);
  }
  return result.data;
}

export function createHandlers(store: MockStore) {
  return [
    http.get(anyOrigin(ROUTES.scan), ({ params }) =>
      guarded(store, 'equipment.read', () =>
        ok(ScanResponseSchema, store.scan(param(params['code']))),
      ),
    ),

    http.get(anyOrigin(ROUTES.equipmentList), ({ request }) =>
      guarded(store, 'equipment.read', () =>
        ok(
          EquipmentPageSchema,
          store.listEquipment(parsed(EquipmentListQuerySchema, query(request))),
        ),
      ),
    ),

    http.get(anyOrigin(ROUTES.equipmentEvents), ({ params, request }) =>
      guarded(store, 'equipment.read', () => {
        const page = parsed(EventListQuerySchema, query(request));
        const eq = store.equipmentById(param(params['id']));
        return ok(EventPageSchema, store.equipmentEvents(eq, page.cursor, page.limit));
      }),
    ),

    http.get(anyOrigin(ROUTES.equipmentNeighbors), ({ params, request }) =>
      guarded(store, 'equipment.read', () => {
        const options = parsed(NeighborsQuerySchema, query(request));
        const eq = store.equipmentById(param(params['id']));
        return ok(NeighborsResponseSchema, store.neighbors(eq, options));
      }),
    ),

    http.get(anyOrigin(ROUTES.equipment), ({ params }) =>
      guarded(store, 'equipment.read', () =>
        ok(EquipmentDetailSchema, store.detailOf(store.equipmentById(param(params['id'])))),
      ),
    ),

    http.get(anyOrigin(ROUTES.dashboardSummary), ({ request }) =>
      guarded(store, 'dashboard.read', () =>
        ok(
          DashboardSummarySchema,
          store.dashboardSummary(parsed(DashboardQuerySchema, query(request))),
        ),
      ),
    ),

    http.get(anyOrigin(ROUTES.alerts), ({ request }) =>
      guarded(store, 'dashboard.read', () =>
        ok(AlertsResponseSchema, store.alerts(parsed(DashboardQuerySchema, query(request)))),
      ),
    ),

    http.get(anyOrigin(ROUTES.sites), () =>
      guarded(store, 'equipment.read', () => ok(SiteListSchema, store.sites())),
    ),

    http.get(anyOrigin(ROUTES.equipmentTypes), () =>
      guarded(store, 'equipment.read', () => ok(EquipmentTypeListSchema, store.equipmentTypes())),
    ),

    http.get(anyOrigin(ROUTES.me), () => guarded(store, undefined, () => ok(MeSchema, store.me()))),

    // Démonstration seulement : choisir un profil, réinitialiser les données.
    http.get(anyOrigin(ROUTES.demoProfiles), () =>
      guarded(store, undefined, () => ok(DemoProfileListSchema, store.profiles())),
    ),

    http.put(anyOrigin(ROUTES.demoProfile), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        store.setUser(parsed(DemoProfileChoiceSchema, body).userId);
        return ok(MeSchema, store.me());
      });
    }),

    http.post(anyOrigin(ROUTES.demoReset), () =>
      guarded(store, undefined, () => {
        store.reset();
        return new HttpResponse(null, { status: 204 });
      }),
    ),
  ];
}
