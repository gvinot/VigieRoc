/**
 * Routes du contrat v0, servies par MSW. Chaque réponse est validée contre le contrat avant de
 * partir (phase D) : une divergence lève une erreur au lieu de passer en silence. Les écritures
 * exigent une clé d'idempotence.
 */
import {
  AlertsResponseSchema,
  BorrowerSearchQuerySchema,
  BorrowerSearchResultSchema,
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
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKeySchema,
  LoanCreatedSchema,
  MeSchema,
  NeighborsQuerySchema,
  NeighborsResponseSchema,
  ParticipationCreateSchema,
  ParticipationSchema,
  PersonalLoanCreateSchema,
  ROUTES,
  ReturnCreateSchema,
  ReturnPreviewRequestSchema,
  ReturnPreviewSchema,
  ReturnRecordedSchema,
  ScanQuerySchema,
  ScanResponseSchema,
  SiteListSchema,
  type Problem,
} from '@app/contracts';
import type { Permission } from '@app/domain';
import { http, HttpResponse } from 'msw/http';
import type { z } from 'zod';
import {
  ForbiddenError,
  InvalidRequestError,
  NotFoundError,
  RefusedError,
  type MockStore,
} from './store';

/** Toute origine : le même jeu de routes sert dans le navigateur et dans les tests Node. */
const anyOrigin = (path: string) => `*${path}`;

function problem(
  status: number,
  code: string,
  title: string,
  detail?: string,
  extensions: Readonly<Record<string, unknown>> = {},
) {
  const body: Problem = { type: 'about:blank', title, status, code, ...(detail ? { detail } : {}) };
  return HttpResponse.json(
    { ...extensions, ...body },
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}

function ok<S extends z.ZodType>(schema: S, data: z.input<S>) {
  return HttpResponse.json(schema.parse(data) as object);
}

function created<S extends z.ZodType>(schema: S, data: z.input<S>) {
  return HttpResponse.json(schema.parse(data) as object, { status: 201 });
}

/** La clé d'idempotence de l'en-tête, exigée par toute écriture (phase D). */
function idempotencyKey(request: Request): string {
  const key = request.headers.get(IDEMPOTENCY_KEY_HEADER);
  if (key === null) {
    throw new InvalidRequestError(
      'idempotency.key_missing',
      `En-tête ${IDEMPOTENCY_KEY_HEADER} manquant`,
    );
  }
  if (!IdempotencyKeySchema.safeParse(key).success) {
    throw new InvalidRequestError(
      'idempotency.key_invalid',
      `${IDEMPOTENCY_KEY_HEADER} : uuid attendu`,
    );
  }
  return key;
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
    if (error instanceof ForbiddenError) {
      return problem(403, 'auth.forbidden', 'Action non permise', error.message);
    }
    if (error instanceof RefusedError) {
      return problem(
        error.status,
        error.code,
        'Opération refusée',
        error.message,
        error.extensions,
      );
    }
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
    http.get(anyOrigin(ROUTES.scan), ({ params, request }) =>
      guarded(store, 'equipment.read', () => {
        const { loanKind } = parsed(ScanQuerySchema, query(request));
        return ok(ScanResponseSchema, store.scan(param(params['code']), loanKind));
      }),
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

    // P5 : emprunt perso, avec l'emprunteur et la participation saisis sur place.
    http.post(anyOrigin(ROUTES.loans), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(PersonalLoanCreateSchema, body);
        return created(LoanCreatedSchema, store.recordPersonalLoan(input, key));
      });
    }),

    // P6 : retour d'une liste de codes scannés (RM-21), avec les problèmes signalés.
    http.post(anyOrigin(ROUTES.returns), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(ReturnCreateSchema, body);
        return created(ReturnRecordedSchema, store.recordReturn(input, key));
      });
    }),

    // P6, OPS-04 : rattachement des codes scannés, sans rien écrire ni clé d'idempotence.
    http.post(anyOrigin(ROUTES.returnPreview), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () =>
        ok(ReturnPreviewSchema, store.previewReturn(parsed(ReturnPreviewRequestSchema, body))),
      );
    }),

    // OPS-03, étape 2 : recherche d'emprunteurs, avec leur participation de l'exercice.
    http.get(anyOrigin(ROUTES.borrowers), ({ request }) =>
      guarded(store, 'borrower.read', () =>
        ok(
          BorrowerSearchResultSchema,
          store.searchBorrowers(parsed(BorrowerSearchQuerySchema, query(request))),
        ),
      ),
    ),

    // RM-18 : participation de l'exercice (OPS-13, P5).
    http.post(anyOrigin(ROUTES.borrowerParticipations), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'borrower.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(ParticipationCreateSchema, body);
        return created(
          ParticipationSchema,
          store.recordParticipation(param(params['id']), input, key),
        );
      });
    }),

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
