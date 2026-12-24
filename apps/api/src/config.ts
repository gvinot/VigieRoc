import { z } from 'zod';

const MISSING = 'manque';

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
  /**
   * L'adresse de l'application web, la seule d'où une écriture est acceptée. HTTPS, parce que le
   * cookie de session est `Secure` (phase D) ; les navigateurs l'acceptent aussi sur localhost.
   */
  APP_ORIGIN: z
    .string(MISSING)
    .regex(
      /^(https:\/\/[^/\s]+|http:\/\/localhost(:\d+)?)$/,
      'doit être une adresse https sans chemin, comme https://materiel.club.fr, ou http://localhost:5173',
    ),
  AUTH_SECRET: z.string(MISSING).min(32, 'doit avoir au moins 32 caractères, tirés au hasard'),
  API_TRUSTED_PROXY: z.string().min(1, 'ne peut pas être vide').optional(),
});

export interface Config {
  readonly databaseUrl: string;
  readonly host: string;
  readonly port: number;
  /** L'adresse de l'application web, sans chemin : l'origine attendue d'une écriture. */
  readonly appOrigin: string;
  /** Signe les cookies de session. Le changer déconnecte tout le monde. */
  readonly authSecret: string;
  /**
   * Les adresses du serveur mandataire (« reverse proxy ») placé devant l'API, au format d'Express.
   * Sans lui, le limiteur prendrait toutes les personnes pour une seule adresse IP.
   */
  readonly trustedProxy?: string;
}

/** La configuration, à injecter avec `@Inject(CONFIG) private readonly config: Config`. */
export const CONFIG = Symbol('CONFIG');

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
  const { DATABASE_URL, API_HOST, API_PORT, APP_ORIGIN, AUTH_SECRET, API_TRUSTED_PROXY } =
    result.data;
  return {
    databaseUrl: DATABASE_URL,
    host: API_HOST,
    port: API_PORT,
    appOrigin: APP_ORIGIN,
    authSecret: AUTH_SECRET,
    ...(API_TRUSTED_PROXY === undefined ? {} : { trustedProxy: API_TRUSTED_PROXY }),
  };
}
