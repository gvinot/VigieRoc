/**
 * Routes du contrat v0, servies par MSW. Chaque réponse est validée contre le contrat avant de
 * partir (phase D) : une divergence lève une erreur au lieu de passer en silence. Les écritures
 * exigent une clé d'idempotence.
 */
import {
  BasketAddSchema,
  BasketAddedSchema,
  BasketSchema,
  MovementCreateSchema,
  MovementRecordedSchema,
  AlertsResponseSchema,
  AnomaliesSchema,
  AnomalyDecidedSchema,
  AnomalyDecisionSchema,
  AnomalyDetailSchema,
  AnomalyReportSchema,
  AnomalyReportedSchema,
  AvailabilityQuerySchema,
  AvailabilitySchema,
  BorrowerSearchQuerySchema,
  BorrowerSearchResultSchema,
  CategoryListSchema,
  ClubSchema,
  DisposalProposalSchema,
  EquipmentBatchCreateSchema,
  EquipmentBatchCreatedSchema,
  EquipmentUpdateSchema,
  EquipmentUpdatedSchema,
  TypeLifespanCreateSchema,
  TypeLifespanCreatedSchema,
  EquipmentTypeCreateSchema,
  EquipmentTypeCreatedSchema,
  EquipmentTypeChecklistSchema,
  EquipmentTypeUpdatedSchema,
  InspectionTemplateListSchema,
  ModelCreateSchema,
  ModelCreatedSchema,
  DashboardQuerySchema,
  DashboardSummarySchema,
  DemoProfileChoiceSchema,
  DemoProfileListSchema,
  DisposalApprovalSchema,
  DisposalCancellationSchema,
  DisposalDecidedSchema,
  DisposalDetailSchema,
  DisposalsSchema,
  EquipmentCreateSchema,
  EquipmentCreatedSchema,
  EquipmentDetailSchema,
  EquipmentListQuerySchema,
  EquipmentPageSchema,
  EquipmentTypeListSchema,
  EventListQuerySchema,
  InspectionDetailSchema,
  EventPageSchema,
  HandoverPreviewRequestSchema,
  HandoverPreviewSchema,
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKeySchema,
  InspectionCreateSchema,
  InspectionPreviewRequestSchema,
  InspectionPreviewSchema,
  InspectionRecordedSchema,
  InspectionTemplateQuerySchema,
  InspectionTemplateSchema,
  InspectionsDueSchema,
  LoanCreateSchema,
  LoanCreatedSchema,
  LoanPreviewRequestSchema,
  LoanPreviewSchema,
  MaintenanceReturnedSchema,
  LabelMissingDeclaredSchema,
  LabelPrintedSchema,
  LabelPrintRequestSchema,
  LabelScannedSchema,
  LabelScanRequestSchema,
  MeSchema,
  ModelListSchema,
  NeighborsQuerySchema,
  NeighborsResponseSchema,
  OfficialLoanCreatedSchema,
  OutingApprovalSchema,
  OutingCreateSchema,
  OutingCreatedSchema,
  OutingSchema,
  OutingsSchema,
  TaskCountsSchema,
  ParticipationCreateSchema,
  ParticipationSchema,
  PhotoUploadRequestSchema,
  PhotoUploadSchema,
  ROUTES,
  ReservationCreateSchema,
  ReservationCreatedSchema,
  ReservedQuantitiesQuerySchema,
  ReservedQuantitiesSchema,
  ReturnCreateSchema,
  ReturnPreviewRequestSchema,
  ReturnPreviewSchema,
  ReturnRecordedSchema,
  ScanQuerySchema,
  ScanResponseSchema,
  SiteListSchema,
  InvitationAcceptanceSchema,
  InvitationAcceptedSchema,
  InvitationCreateSchema,
  InvitationCreatedSchema,
  InvitationSchema,
  MembersSchema,
  MembershipPaymentCreateSchema,
  MembershipPaymentRecordedSchema,
  MyAccountSchema,
  BorrowerLoansSchema,
  PersonalAvailabilityQuerySchema,
  PersonalAvailabilitySchema,
  PersonalReservationCreateSchema,
  PersonalReservationCreatedSchema,
  PersonalReservationSchema,
  ReservationCancellationSchema,
  ReservationCancelledSchema,
  QualificationTypeListSchema,
  ReservationDecidedSchema,
  ReservationDecisionSchema,
  ReservationRequestsSchema,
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
  STORAGE_PREFIX,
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
      return problem(403, error.code, 'Action non permise', error.message);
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
        return ok(EventPageSchema, store.equipmentEvents(eq, page));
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

    // Phase D, « modifier les données descriptives » : « Modifier l'équipement » (décision du
    // 16/12), dont compléter une fiche (demande du 06/12).
    http.patch(anyOrigin(ROUTES.equipment), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(EquipmentUpdateSchema, body);
        return ok(EquipmentUpdatedSchema, store.updateEquipment(param(params['id']), input, key));
      });
    }),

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

    http.get(anyOrigin(ROUTES.club), () =>
      guarded(store, 'equipment.read', () => ok(ClubSchema, store.club())),
    ),

    http.get(anyOrigin(ROUTES.sites), () =>
      guarded(store, 'equipment.read', () => ok(SiteListSchema, store.sites())),
    ),

    http.get(anyOrigin(ROUTES.models), () =>
      guarded(store, 'equipment.read', () => ok(ModelListSchema, store.models())),
    ),

    // Décision du 06/12 : créer un modèle, puis un type, sur téléphone (H116, H117).
    http.post(anyOrigin(ROUTES.models), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        return created(ModelCreatedSchema, store.createModel(parsed(ModelCreateSchema, body), key));
      });
    }),
    http.post(anyOrigin(ROUTES.equipmentTypes), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        return created(
          EquipmentTypeCreatedSchema,
          store.createEquipmentType(parsed(EquipmentTypeCreateSchema, body), key),
        );
      });
    }),
    // Demande du 07/12 : un type EPI sans liste en reçoit une existante.
    http.patch(anyOrigin(ROUTES.equipmentType), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        return ok(
          EquipmentTypeUpdatedSchema,
          store.chooseTypeChecklist(
            param(params['id']),
            parsed(EquipmentTypeChecklistSchema, body),
            key,
          ),
        );
      });
    }),
    // Décision du 16/12 ([HYPOTHÈSE H217]) : la durée de vie d'un type créé sur téléphone.
    http.post(anyOrigin(ROUTES.equipmentTypeLifespan), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        return created(
          TypeLifespanCreatedSchema,
          store.setTypeLifespan(param(params['id']), parsed(TypeLifespanCreateSchema, body), key),
        );
      });
    }),
    http.get(anyOrigin(ROUTES.categories), () =>
      guarded(store, 'equipment.read', () => ok(CategoryListSchema, store.categories())),
    ),
    http.get(anyOrigin(ROUTES.inspectionTemplates), () =>
      guarded(store, 'equipment.read', () =>
        ok(InspectionTemplateListSchema, store.inspectionTemplates()),
      ),
    ),

    // Décision du 12/12 (« Quantité à la création ») : plusieurs unités du même modèle.
    http.post(anyOrigin(ROUTES.equipmentBatch), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(EquipmentBatchCreateSchema, body);
        return created(EquipmentBatchCreatedSchema, store.createEquipmentBatch(input, key));
      });
    }),

    // INV-03 : créer un équipement à partir d'un modèle du catalogue (RM-11, RM-26, D-24).
    http.post(anyOrigin(ROUTES.equipmentList), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(EquipmentCreateSchema, body);
        return created(EquipmentCreatedSchema, store.createEquipment(input, key));
      });
    }),

    http.get(anyOrigin(ROUTES.equipmentTypes), () =>
      guarded(store, 'equipment.read', () => ok(EquipmentTypeListSchema, store.equipmentTypes())),
    ),

    // P5 : emprunt perso, avec l'emprunteur et la participation saisis sur place ; P4 : emprunt
    // d'une sortie officielle, rattaché à la sortie (RM-19).
    http.post(anyOrigin(ROUTES.loans), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(LoanCreateSchema, body);
        return input.kind === 'personal'
          ? created(LoanCreatedSchema, store.recordPersonalLoan(input, key))
          : created(OfficialLoanCreatedSchema, store.recordOfficialLoan(input, key));
      });
    }),

    // P3, P4 : les sorties à venir, une sortie.
    http.get(anyOrigin(ROUTES.outings), () =>
      guarded(store, 'equipment.read', () => ok(OutingsSchema, store.listOutings())),
    ),

    http.get(anyOrigin(ROUTES.outing), ({ params }) =>
      guarded(store, 'equipment.read', () => ok(OutingSchema, store.outing(param(params['id'])))),
    ),

    // P3, étape 1 : créer une sortie, avec sa validation par le président (RM-19).
    http.post(anyOrigin(ROUTES.outings), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'outing.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(OutingCreateSchema, body);
        return created(OutingCreatedSchema, store.createOuting(input, key));
      });
    }),

    // Phase D : noter la validation par le président (RM-19).
    // Section 4 : le retour de maintenance ([HYPOTHÈSE H46]).
    http.post(anyOrigin(ROUTES.equipmentMaintenanceReturn), ({ params, request }) =>
      guarded(store, 'equipment.write', () => {
        const key = idempotencyKey(request);
        return ok(MaintenanceReturnedSchema, store.returnFromMaintenance(param(params['id']), key));
      }),
    ),

    // Demande du 06/12 : le suivi des étiquettes (H103, H104). Q93 (18/12) : label.print.
    http.post(anyOrigin(ROUTES.labelPrints), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'label.print', () => {
        const key = idempotencyKey(request);
        return ok(
          LabelPrintedSchema,
          store.printLabels(parsed(LabelPrintRequestSchema, body), key),
        );
      });
    }),
    http.post(anyOrigin(ROUTES.labelScans), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'equipment.read', () =>
        ok(LabelScannedSchema, store.scanLabel(parsed(LabelScanRequestSchema, body))),
      );
    }),
    http.post(anyOrigin(ROUTES.equipmentLabelMissing), ({ params, request }) =>
      guarded(store, 'label.print', () => {
        const key = idempotencyKey(request);
        return ok(LabelMissingDeclaredSchema, store.declareLabelMissing(param(params['id']), key));
      }),
    ),

    // Section 9 et phase D : l'API autorise l'envoi d'une photo au stockage ([HYPOTHÈSE H54]).
    http.post(anyOrigin(ROUTES.photoUploads), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () =>
        created(
          PhotoUploadSchema,
          store.authorizePhotoUpload(parsed(PhotoUploadRequestSchema, body)),
        ),
      );
    }),

    // Le stockage simulé : le téléphone y envoie la photo (PUT), l'écran l'affiche (GET).
    http.put(anyOrigin(`${STORAGE_PREFIX}/photos/:key`), async ({ params, request }) => {
      const body = await request.arrayBuffer();
      const stored = store.putStoredObject(
        `photos/${param(params['key'])}`,
        body,
        request.headers.get('Content-Type'),
      );
      return new HttpResponse(null, { status: stored ? 200 : 403 });
    }),
    http.get(anyOrigin(`${STORAGE_PREFIX}/photos/:key`), ({ params }) => {
      const object = store.storedObject(`photos/${param(params['key'])}`);
      return object
        ? new HttpResponse(object.body, { headers: { 'Content-Type': object.mimeType } })
        : new HttpResponse(null, { status: 404 });
    }),

    http.post(anyOrigin(ROUTES.outingApproval), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'outing.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(OutingApprovalSchema, body);
        return ok(OutingCreatedSchema, store.approveOuting(param(params['id']), input, key));
      });
    }),

    // Validé le 07/12 : le président valide lui-même la sortie (H145).
    http.post(anyOrigin(ROUTES.outingPresidentApproval), ({ params, request }) =>
      guarded(store, 'outing.approve', () => {
        const key = idempotencyKey(request);
        return ok(OutingCreatedSchema, store.approveOutingAsPresident(param(params['id']), key));
      }),
    ),

    // P3 : la disponibilité par type, site et période (RM-16, RM-27).
    // Demande du 06/12 (H111) : le bloc « Quantités réservées », comme la tuile du tableau de bord.
    http.get(anyOrigin(ROUTES.reservedQuantities), ({ request }) =>
      guarded(store, 'dashboard.read', () =>
        ok(
          ReservedQuantitiesSchema,
          store.reservedQuantities(parsed(ReservedQuantitiesQuerySchema, query(request))),
        ),
      ),
    ),

    http.get(anyOrigin(ROUTES.availability), ({ request }) =>
      guarded(store, 'equipment.read', () =>
        ok(AvailabilitySchema, store.availability(parsed(AvailabilityQuerySchema, query(request)))),
      ),
    ),

    // P3, étapes 2 à 4 : réserver, avec les manques et le récapitulatif (RM-27).
    http.post(anyOrigin(ROUTES.reservations), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'reservation.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(ReservationCreateSchema, body);
        return created(ReservationCreatedSchema, store.reserve(input, key));
      });
    }),

    // P4, OPS-01 en rafale : le verdict de chaque code scanné, sans rien écrire.
    http.post(anyOrigin(ROUTES.outingHandoverPreview), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () =>
        ok(
          HandoverPreviewSchema,
          store.previewHandover(param(params['id']), parsed(HandoverPreviewRequestSchema, body)),
        ),
      );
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

    // P5 ([PROPOSITION] H112) : les réservations que le prêt perso entamerait, sans rien écrire.
    http.post(anyOrigin(ROUTES.loanPreview), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () =>
        ok(LoanPreviewSchema, store.previewLoan(parsed(LoanPreviewRequestSchema, body))),
      );
    }),

    // P6, OPS-04 : rattachement des codes scannés, sans rien écrire ni clé d'idempotence.
    http.post(anyOrigin(ROUTES.returnPreview), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'loan.write', () =>
        ok(ReturnPreviewSchema, store.previewReturn(parsed(ReturnPreviewRequestSchema, body))),
      );
    }),

    // P7, OPS-11 : les contrôles à faire.
    http.get(anyOrigin(ROUTES.inspectionsDue), () =>
      guarded(store, 'equipment.read', () => ok(InspectionsDueSchema, store.inspectionsDue())),
    ),

    // Après /inspections/due : un contrôle enregistré, depuis l'historique (H107).
    http.get(anyOrigin(ROUTES.inspection), ({ params }) =>
      guarded(store, 'equipment.read', () =>
        ok(InspectionDetailSchema, store.inspectionDetail(param(params['id']))),
      ),
    ),

    // P7, OPS-07 : la liste de points d'un équipement, ou le refus du contrôle. L'habilitation
    // est vérifiée par le service, pour nommer ce qui manque (D-11).
    http.get(anyOrigin(ROUTES.equipmentInspectionTemplate), ({ params, request }) =>
      guarded(store, undefined, () => {
        const { anomalyId } = parsed(InspectionTemplateQuerySchema, query(request));
        const eq = store.equipmentById(param(params['id']));
        return ok(InspectionTemplateSchema, store.inspectionTemplateFor(eq, anomalyId));
      }),
    ),

    // P7, OPS-07 : le résultat du contrôle, sans rien écrire ni clé d'idempotence.
    http.post(anyOrigin(ROUTES.inspectionPreview), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () =>
        ok(
          InspectionPreviewSchema,
          store.previewInspection(parsed(InspectionPreviewRequestSchema, body)),
        ),
      );
    }),

    // P7 : enregistrer un contrôle (RM-05, RM-10, RM-30, Q39, Q40).
    http.post(anyOrigin(ROUTES.inspections), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        const key = idempotencyKey(request);
        const input = parsed(InspectionCreateSchema, body);
        return created(InspectionRecordedSchema, store.recordInspection(input, key));
      });
    }),

    // P8, OPS-11 : les anomalies ouvertes, les plus graves d'abord (Q39).
    http.get(anyOrigin(ROUTES.anomalies), () =>
      guarded(store, 'equipment.read', () => ok(AnomaliesSchema, store.listAnomalies())),
    ),

    // OPS-08 : signaler une anomalie depuis la fiche (section 7 : lecteur compris, H55, H56).
    http.post(anyOrigin(ROUTES.anomalies), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'anomaly.report', () => {
        const key = idempotencyKey(request);
        const input = parsed(AnomalyReportSchema, body);
        return created(AnomalyReportedSchema, store.reportAnomaly(input, key));
      });
    }),

    // P8, OPS-09 : une anomalie et ce qu'on peut en décider.
    http.get(anyOrigin(ROUTES.anomaly), ({ params }) =>
      guarded(store, 'equipment.read', () =>
        ok(AnomalyDetailSchema, store.anomalyDetail(param(params['id']))),
      ),
    ),

    // P8 : l'une des quatre décisions. La permission dépend de la décision : le service la
    // vérifie, pour nommer ce qui manque (H45, D-11).
    http.post(anyOrigin(ROUTES.anomalyDecision), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        const key = idempotencyKey(request);
        const input = parsed(AnomalyDecisionSchema, body);
        return ok(AnomalyDecidedSchema, store.decideAnomaly(param(params['id']), input, key));
      });
    }),

    // P8, OPS-11 : les rebuts proposés, en attente d'un administrateur (RM-06).
    // [PROPOSITION du 07/12, H126] Proposer le rebut d'un équipement en Fin de vie (P8, RM-06).
    http.post(anyOrigin(ROUTES.disposals), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'disposal.propose', () => {
        const key = idempotencyKey(request);
        return created(
          DisposalDecidedSchema,
          store.proposeDisposalAtEndOfLife(parsed(DisposalProposalSchema, body), key),
        );
      });
    }),

    http.get(anyOrigin(ROUTES.disposals), () =>
      guarded(store, 'equipment.read', () => ok(DisposalsSchema, store.listDisposals())),
    ),

    http.get(anyOrigin(ROUTES.disposal), ({ params }) =>
      guarded(store, 'equipment.read', () =>
        ok(DisposalDetailSchema, store.disposalDetail(param(params['id']))),
      ),
    ),

    // RM-06 : valider ou refuser un rebut proposé.
    http.post(anyOrigin(ROUTES.disposalApproval), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'disposal.approve', () => {
        const key = idempotencyKey(request);
        const input = parsed(DisposalApprovalSchema, body);
        return ok(DisposalDecidedSchema, store.approveDisposal(param(params['id']), input, key));
      });
    }),

    // RM-06 : annuler un rebut validé, avec motif.
    http.post(anyOrigin(ROUTES.disposalCancellation), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'disposal.approve', () => {
        const key = idempotencyKey(request);
        const input = parsed(DisposalCancellationSchema, body);
        return ok(DisposalDecidedSchema, store.cancelDisposal(param(params['id']), input, key));
      });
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

    // Décision du 12/12 : les pastilles de nombre, ce qui attend une action de l'utilisateur.
    http.get(anyOrigin(ROUTES.myTasks), () =>
      guarded(store, undefined, () => ok(TaskCountsSchema, store.tasks())),
    ),

    // Décision du 12/12 : le panier de l'utilisateur, gardé par l'API.
    http.get(anyOrigin(ROUTES.myBasket), () =>
      guarded(store, undefined, () => ok(BasketSchema, store.basket())),
    ),
    http.delete(anyOrigin(ROUTES.myBasket), () =>
      guarded(store, undefined, () => ok(BasketSchema, store.clearBasket())),
    ),
    http.post(anyOrigin(ROUTES.myBasketItems), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        const key = idempotencyKey(request);
        return ok(BasketAddedSchema, store.addToBasket(parsed(BasketAddSchema, body), key));
      });
    }),
    http.delete(anyOrigin(ROUTES.myBasketItem), ({ params }) =>
      guarded(store, undefined, () =>
        ok(BasketSchema, store.removeFromBasket(param(params['code']))),
      ),
    ),

    // OPS-10 : le mouvement, groupé depuis le panier (décision du 12/12).
    http.post(anyOrigin(ROUTES.movements), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'movement.write', () => {
        const key = idempotencyKey(request);
        return ok(
          MovementRecordedSchema,
          store.recordMovements(parsed(MovementCreateSchema, body), key),
        );
      });
    }),

    // Section 11 : « Mon compte », ses réservations perso et ses emprunts, en cours et passés.
    http.get(anyOrigin(ROUTES.myAccount), () =>
      guarded(store, undefined, () => ok(MyAccountSchema, store.myAccount())),
    ),

    // P11, étape 3 : le réservable pour une sortie perso (RM-17, RM-27).
    http.get(anyOrigin(ROUTES.personalAvailability), ({ request }) =>
      guarded(store, 'reservation.request', () =>
        ok(
          PersonalAvailabilitySchema,
          store.personalAvailability(parsed(PersonalAvailabilityQuerySchema, query(request))),
        ),
      ),
    ),

    // P11, étape 5 : les demandes à accepter, avec ce qu'il faut pour décider.
    http.get(anyOrigin(ROUTES.personalReservations), () =>
      guarded(store, 'reservation.approve', () =>
        ok(ReservationRequestsSchema, store.reservationRequests()),
      ),
    ),

    // Q78 : la fiche d'une sortie perso. Après la disponibilité, qui la précède dans les routes.
    http.get(anyOrigin(ROUTES.personalReservation), ({ params }) =>
      guarded(store, undefined, () =>
        ok(PersonalReservationSchema, store.personalReservation(param(params['id']))),
      ),
    ),

    // P11, étapes 1 à 4 : la demande.
    http.post(anyOrigin(ROUTES.personalReservations), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'reservation.request', () => {
        const key = idempotencyKey(request);
        const input = parsed(PersonalReservationCreateSchema, body);
        return created(
          PersonalReservationCreatedSchema,
          store.createPersonalReservation(input, key),
        );
      });
    }),

    // P11, étape 5 : accepter avec le lieu d'emprunt, ou refuser avec un motif (Q68).
    http.post(anyOrigin(ROUTES.personalReservationDecision), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'reservation.approve', () => {
        const key = idempotencyKey(request);
        const input = parsed(ReservationDecisionSchema, body);
        return ok(
          ReservationDecidedSchema,
          store.decidePersonalReservation(param(params['id']), input, key),
        );
      });
    }),

    // Q73 : annuler une réservation perso, par son adhérent ou par le responsable du matériel.
    http.post(anyOrigin(ROUTES.personalReservationCancellation), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        const key = idempotencyKey(request);
        const input = parsed(ReservationCancellationSchema, body);
        return ok(
          ReservationCancelledSchema,
          store.cancelPersonalReservation(param(params['id']), input, key),
        );
      });
    }),

    // Section 11 : la liste des diplômes du club.
    http.get(anyOrigin(ROUTES.qualificationTypes), () =>
      guarded(store, undefined, () => ok(QualificationTypeListSchema, store.qualificationTypes())),
    ),

    // Section 11 : les adhérents et leur situation pour l'exercice (trésorier, invitation).
    http.get(anyOrigin(ROUTES.members), () =>
      guarded(store, undefined, () => ok(MembersSchema, store.members())),
    ),

    // Décision du 08/12 : l'historique d'emprunt d'un emprunteur, pour sa fiche (H172).
    http.get(anyOrigin(ROUTES.borrowerLoans), ({ params }) =>
      guarded(store, 'borrower.read', () =>
        ok(BorrowerLoansSchema, store.borrowerLoans(param(params['id']))),
      ),
    ),

    // Section 11 : la licence ou la cotisation payée, saisie par le trésorier.
    http.post(anyOrigin(ROUTES.membershipPayments), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'membership.write', () => {
        const key = idempotencyKey(request);
        const input = parsed(MembershipPaymentCreateSchema, body);
        return created(
          MembershipPaymentRecordedSchema,
          store.recordMembershipPayment(param(params['id']), input, key),
        );
      });
    }),

    // Section 11 : inviter un adhérent par son email.
    http.post(anyOrigin(ROUTES.invitations), async ({ request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, 'users.manage', () => {
        const key = idempotencyKey(request);
        const input = parsed(InvitationCreateSchema, body);
        return created(InvitationCreatedSchema, store.createInvitation(input, key));
      });
    }),

    // Section 11 : l'invitation, ouverte par son lien, sans compte.
    http.get(anyOrigin(ROUTES.invitation), ({ params }) =>
      guarded(store, undefined, () =>
        ok(InvitationSchema, store.invitation(param(params['token']))),
      ),
    ),

    // Section 11 : l'inscription de l'adhérent invité.
    http.post(anyOrigin(ROUTES.invitationAcceptance), async ({ params, request }) => {
      const body: unknown = await request.json().catch(() => undefined);
      return guarded(store, undefined, () => {
        const key = idempotencyKey(request);
        const input = parsed(InvitationAcceptanceSchema, body);
        return created(
          InvitationAcceptedSchema,
          store.acceptInvitation(param(params['token']), input, key),
        );
      });
    }),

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
