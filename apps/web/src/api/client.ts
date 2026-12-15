/**
 * Appels à l'API du contrat v0. Le même code sert en démonstration (API simulée par MSW) et
 * avec l'API réelle (D-01) : seules les réponses changent de source.
 */
import { IDEMPOTENCY_KEY_HEADER, ProblemSchema, type Problem } from '@app/contracts';
import type { z } from 'zod';

/** Une erreur rendue par l'API au format problem+json : code métier et raison lisible. */
export class ApiError extends Error {
  constructor(
    readonly problem: Problem,
    /** Le corps entier, avec les membres d'extension, par exemple les lignes refusées d'un prêt. */
    readonly body: unknown = problem,
  ) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
  }

  get code(): string {
    return this.problem.code;
  }

  get status(): number {
    return this.problem.status;
  }
}

/** GET sur l'API ; la réponse est relue contre le contrat avant d'arriver à l'écran. */
export async function getJson<S extends z.ZodType>(
  schema: S,
  path: string,
  params: Readonly<Record<string, string | boolean | readonly string[] | undefined>> = {},
): Promise<z.output<S>> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // Plusieurs valeurs d'un filtre s'écrivent séparées par des virgules (alert).
    if (typeof value === 'object') search.set(key, value.join(','));
    else if (value !== undefined) search.set(key, String(value));
  }
  const query = search.size > 0 ? `?${search.toString()}` : '';
  const response = await fetch(`${path}${query}`, { headers: { Accept: 'application/json' } });
  return read(schema, response);
}

/**
 * POST d'une opération, avec sa clé d'idempotence (phase D). Pour renvoyer la même opération
 * après un échec réseau, l'écran garde la même clé ; pour une autre opération, il en tire une
 * nouvelle.
 */
export async function postJson<S extends z.ZodType>(
  schema: S,
  path: string,
  body: unknown,
  idempotencyKey: string,
): Promise<z.output<S>> {
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      [IDEMPOTENCY_KEY_HEADER]: idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  return read(schema, response);
}

/**
 * PATCH d'une ressource, avec sa clé d'idempotence comme un POST : compléter une fiche (demande du
 * club du 06/12). La version lue va dans le corps ; l'API refuse une fiche changée entre-temps.
 */
export async function patchJson<S extends z.ZodType>(
  schema: S,
  path: string,
  body: unknown,
  idempotencyKey: string,
): Promise<z.output<S>> {
  const response = await fetch(path, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      [IDEMPOTENCY_KEY_HEADER]: idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  return read(schema, response);
}

/**
 * POST qui n'écrit rien, par exemple le rattachement d'un retour avant validation : pas de clé
 * d'idempotence.
 */
export async function postForRead<S extends z.ZodType>(
  schema: S,
  path: string,
  body: unknown,
): Promise<z.output<S>> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read(schema, response);
}

/**
 * PUT d'une valeur qui remplace la précédente, par exemple le profil de démonstration : la
 * renvoyer ne change rien de plus, sans clé d'idempotence.
 */
export async function putJson<S extends z.ZodType>(
  schema: S,
  path: string,
  body: unknown,
): Promise<z.output<S>> {
  const response = await fetch(path, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read(schema, response);
}

/**
 * DELETE d'une ressource, par exemple un équipement retiré du panier (décision du 12/12) :
 * le renvoyer ne change rien de plus, sans clé d'idempotence.
 */
export async function deleteJson<S extends z.ZodType>(
  schema: S,
  path: string,
): Promise<z.output<S>> {
  const response = await fetch(path, { method: 'DELETE', headers: { Accept: 'application/json' } });
  return read(schema, response);
}

/** POST sans corps de réponse (204), par exemple la réinitialisation de la démonstration. */
export async function postNoContent(path: string): Promise<void> {
  const response = await fetch(path, { method: 'POST', headers: { Accept: 'application/json' } });
  if (!response.ok) await read(ProblemSchema, response);
}

/** Une clé d'idempotence : un uuid v4, tiré aussi hors d'un contexte sécurisé. */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** La réponse relue contre le contrat ; une erreur devient une ApiError. */
async function read<S extends z.ZodType>(schema: S, response: Response): Promise<z.output<S>> {
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const problem = ProblemSchema.safeParse(body);
    throw new ApiError(
      problem.success
        ? problem.data
        : {
            type: 'about:blank',
            title: 'Erreur du serveur',
            status: response.status,
            code: 'http.error',
          },
      body,
    );
  }
  return schema.parse(body);
}
