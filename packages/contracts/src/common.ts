/**
 * Conventions de l'API (phase D) : JSON, dates ISO 8601, montants en centimes, erreurs au format
 * « problem+json » (RFC 9457), pagination par curseur, préfixe /v1.
 */
import { isIsoDate, parseInternalCode, type IsoDate } from '@app/domain';
import { z } from 'zod';

export const API_PREFIX = '/v1';

/** Date calendaire « AAAA-MM-JJ ». */
export const IsoDateSchema = z.custom<IsoDate>(
  (v) => typeof v === 'string' && isIsoDate(v),
  'Date au format AAAA-MM-JJ attendue',
);

/** Instant ISO 8601 avec fuseau, par exemple 2026-12-02T09:30:00.000Z. */
export const DateTimeSchema = z.iso.datetime({ offset: true });

/** Identifiant technique : uuid v7 (D-20). */
export const IdSchema = z.uuid();

/**
 * Opérations d'écriture : une clé d'idempotence, choisie par l'écran pour chaque opération, évite
 * qu'un envoi répété sur un réseau instable n'enregistre deux fois la même chose (phase D).
 * L'écran en tire une nouvelle à chaque opération, et garde la même pour la renvoyer.
 */
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IdempotencyKeySchema = z.uuid();

/** Identifiant interne, par exemple BAU-00042 (D-24). */
export const InternalCodeSchema = z
  .string()
  .refine((v) => parseInternalCode(v) !== undefined, 'Identifiant au format BAU-00042 attendu');

/** Une personne, telle qu'elle s'affiche dans une trace : « C. Martin ». */
export const PersonRefSchema = z.object({
  id: IdSchema,
  displayName: z.string().min(1),
});
export type PersonRef = z.infer<typeof PersonRefSchema>;

/** Montant en centimes, jamais 0 pour « inconnu » (phase C). */
export const CentsSchema = z.number().int().positive();

/** Page d'une liste paginée par curseur. */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    /** Absent quand il n'y a plus rien après. */
    nextCursor: z.string().optional(),
    total: z.number().int().nonnegative(),
  });
}

export const PageQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/**
 * Plusieurs valeurs d'un filtre, séparées par des virgules dans l'adresse : l'élément en a au
 * moins une (demande du 06/12, H101). Une seule valeur s'écrit comme avant.
 */
export function listOf<T extends z.ZodType<unknown, string>>(item: T) {
  return z
    .string()
    .transform((v) => v.split(','))
    .pipe(z.array(item).min(1))
    .optional();
}

/** Erreur au format problem+json, avec un code métier lisible (phase D). */
export const ProblemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  /** Code métier, par exemple loan.not_loanable. */
  code: z.string(),
  detail: z.string().optional(),
  instance: z.string().optional(),
});
export type Problem = z.infer<typeof ProblemSchema>;

/** Booléen passé dans une adresse : « true » ou « false ». */
export const QueryBooleanSchema = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true')
  .optional();

/**
 * Décision du 12/12 (« Panier ») : une opération lancée depuis le panier (prêt, retour, remise,
 * mouvement, étiquettes, contrôle). L'API retire du panier de l'utilisateur ce qu'elle a traité ;
 * les refusés y restent ([HYPOTHÈSE H199]). Absent : le panier ne change pas.
 */
export const FromBasketSchema = z.literal(true).optional();
