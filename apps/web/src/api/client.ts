/**
 * Appels à l'API du contrat v0. Le même code sert en démonstration (API simulée par MSW) et
 * avec l'API réelle (D-01) : seules les réponses changent de source.
 */
import { ProblemSchema, type Problem } from '@app/contracts';
import type { z } from 'zod';

/** Une erreur rendue par l'API au format problem+json : code métier et raison lisible. */
export class ApiError extends Error {
  constructor(readonly problem: Problem) {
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
  params: Readonly<Record<string, string | boolean | undefined>> = {},
): Promise<z.output<S>> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.size > 0 ? `?${search.toString()}` : '';
  const response = await fetch(`${path}${query}`, { headers: { Accept: 'application/json' } });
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
    );
  }
  return schema.parse(body);
}
