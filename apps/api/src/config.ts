import { z } from 'zod';

/**
 * Phase D : la configuration vient des variables d'environnement, jamais du dépôt ; une instance
 * et une base par club (D-31). Elles sont décrites dans .env.example.
 */
const EnvironmentSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: (issue) =>
      issue.input === undefined
        ? 'manque'
        : 'doit être une adresse PostgreSQL, comme postgresql://utilisateur:motdepasse@localhost:5432/base',
  }),
  API_HOST: z.string().min(1, 'ne peut pas être vide').default('127.0.0.1'),
  API_PORT: z.coerce
    .number('doit être un nombre')
    .int('doit être un nombre entier')
    .min(1, 'doit être entre 1 et 65535')
    .max(65535, 'doit être entre 1 et 65535')
    .default(3000),
});

export interface Config {
  readonly databaseUrl: string;
  readonly host: string;
  readonly port: number;
}

/** Une configuration incomplète ou fausse ; le message nomme chaque variable à corriger. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Lit et valide la configuration ; les valeurs reçues ne sont jamais écrites dans le message. */
export function readConfig(environment: Readonly<Record<string, string | undefined>>): Config {
  const result = EnvironmentSchema.safeParse(environment);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')} : ${i.message}`);
    throw new ConfigError(
      [
        'Configuration invalide, le serveur ne démarre pas :',
        ...problems,
        'Les variables sont décrites dans .env.example, à copier vers .env à la racine du dépôt.',
      ].join('\n'),
    );
  }
  const { DATABASE_URL, API_HOST, API_PORT } = result.data;
  return { databaseUrl: DATABASE_URL, host: API_HOST, port: API_PORT };
}
