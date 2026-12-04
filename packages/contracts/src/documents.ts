/**
 * Photos (phase B, section 9 : « prises et affichées, perdues à la réinitialisation ») au prêt
 * (P5), à la remise (P4) et au problème signalé pendant un retour (OPS-08). Phase D : le téléphone
 * envoie la photo directement au stockage, par une adresse signée et à durée limitée ; l'API ne
 * fait que l'autoriser, puis l'enregistrer avec l'opération. Phase C : un document, de nature
 * photo, est rattaché à un seul objet, un emprunt ou une anomalie (D-23).
 */
import { z } from 'zod';
import { DateTimeSchema, IdSchema, PersonRefSchema } from './common';

/** Phase D : type de fichier vérifié. [HYPOTHÈSE H54] Les formats d'un appareil photo de téléphone. */
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
export type PhotoMimeType = (typeof PHOTO_MIME_TYPES)[number];

/**
 * Phase D : taille vérifiée. [HYPOTHÈSE H54] 15 Mo au plus : le prototype ne réduit pas encore
 * la photo avant l'envoi, et une photo de téléphone pèse quelques mégaoctets.
 */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;

/** POST /photo-uploads : autoriser l'envoi d'une photo au stockage. */
export const PhotoUploadRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  mimeType: z.enum(PHOTO_MIME_TYPES),
  size: z.number().int().positive().max(PHOTO_MAX_BYTES),
});
export type PhotoUploadRequest = z.infer<typeof PhotoUploadRequestSchema>;

/** POST /photo-uploads → 201 : l'adresse où envoyer la photo (PUT), et sa clé de stockage. */
export const PhotoUploadSchema = z.object({
  storageKey: z.string().min(1),
  uploadUrl: z.string().min(1),
});
export type PhotoUpload = z.infer<typeof PhotoUploadSchema>;

/** Les photos envoyées au stockage, jointes à une opération par leur clé. */
export const PhotosAttachSchema = z
  .array(z.object({ storageKey: z.string().min(1) }))
  .refine(
    (photos) => new Set(photos.map((p) => p.storageKey)).size === photos.length,
    'Une photo ne se joint qu’une fois',
  );
export type PhotosAttach = z.infer<typeof PhotosAttachSchema>;

/** Une photo enregistrée, avec l'adresse où l'afficher. */
export const PhotoSchema = z.object({
  id: IdSchema,
  name: z.string(),
  mimeType: z.enum(PHOTO_MIME_TYPES),
  size: z.number().int().positive(),
  url: z.string().min(1),
  createdAt: DateTimeSchema,
  createdBy: PersonRefSchema,
});
export type Photo = z.infer<typeof PhotoSchema>;
