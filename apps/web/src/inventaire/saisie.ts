/**
 * INV-03 · La saisie d'un nouvel équipement, d'après EquipementNouveauMobile : les champs tels
 * qu'on les tape, lus et mis dans le corps de POST /v1/equipment. Seul ce qui empêche d'envoyer est
 * vérifié ici ; les règles (D-24, RM-11, RM-26, dates dans le futur) restent à l'API.
 */
import type { EquipmentCreate } from '@app/contracts';
import { isIsoDate, monthDate } from '@app/domain';
import { NBSP } from '../controle/texte';

/** Les champs, en texte, tels que l'écran les garde. */
export interface Draft {
  readonly modelId: string;
  readonly serial: string;
  readonly serialNotProvided: boolean;
  /** « 03/2026 » : au mois près (RM-32). Vide : inconnue (RM-08). */
  readonly manufactured: string;
  /** AAAA-MM-JJ, du champ date. Vide : la mise en service se fixe au premier prêt. */
  readonly firstUsedOn: string;
  readonly siteId: string;
  readonly locationId: string;
  readonly purchasedOn: string;
  /** En euros, « 69,90 ». */
  readonly price: string;
}

export const EMPTY_DRAFT: Draft = {
  modelId: '',
  serial: '',
  serialNotProvided: false,
  manufactured: '',
  firstUsedOn: '',
  siteId: '',
  locationId: '',
  purchasedOn: '',
  price: '',
};

export type DraftField = keyof Draft;

/** « 03/2026 », « 3/2026 » ou « 03-2026 » : le mois et l'année. */
export function parseMonthYear(text: string): { year: number; month: number } | undefined {
  const match = /^(\d{1,2})\s*[/-]\s*(\d{4})$/.exec(text.trim());
  if (!match) return undefined;
  const month = Number(match[1]);
  const year = Number(match[2]);
  return month >= 1 && month <= 12 ? { year, month } : undefined;
}

/** « 69,90 » → 6990 centimes. Phase C : un prix est vide s'il est inconnu, jamais 0. */
export function parseEuros(text: string): number | undefined {
  const cleaned = text.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 ? cents : undefined;
}

const quoted = (text: string) => `«${NBSP}${text}${NBSP}»`;

export const DRAFT_ERRORS = {
  modelId: 'Choisissez le modèle.',
  serial: `Saisissez le n° de série, ou cochez ${quoted('Non fourni par le fabricant')}.`,
  manufactured: "Écrivez le mois et l'année, par exemple 03/2026.",
  siteId: 'Choisissez le site.',
  price: 'Écrivez un montant, par exemple 69,90.',
} as const;

export type DraftErrors = Partial<Record<DraftField, string>>;

/** Le corps à envoyer, ou ce qui manque pour l'envoyer. */
export function toCreateBody(
  draft: Draft,
): { readonly body: EquipmentCreate } | { readonly errors: DraftErrors } {
  const errors: DraftErrors = {};
  if (!draft.modelId) errors.modelId = DRAFT_ERRORS.modelId;
  const serial = draft.serial.trim();
  if (!draft.serialNotProvided && !serial) errors.serial = DRAFT_ERRORS.serial;
  const manufactured = draft.manufactured.trim() ? parseMonthYear(draft.manufactured) : undefined;
  if (draft.manufactured.trim() && !manufactured) errors.manufactured = DRAFT_ERRORS.manufactured;
  if (!draft.siteId) errors.siteId = DRAFT_ERRORS.siteId;
  const price = draft.price.trim() ? parseEuros(draft.price) : undefined;
  if (draft.price.trim() && price === undefined) errors.price = DRAFT_ERRORS.price;
  if (Object.keys(errors).length > 0) return { errors };

  const date = (value: string) => (isIsoDate(value) ? value : undefined);
  const firstUsedOn = date(draft.firstUsedOn);
  const purchasedOn = date(draft.purchasedOn);
  const body: EquipmentCreate = {
    modelId: draft.modelId,
    ...(draft.serialNotProvided
      ? { serialMissingReason: 'not_provided' as const }
      : { serialNumber: serial }),
    ...(manufactured
      ? {
          manufacturedOn: monthDate(manufactured.year, manufactured.month),
          manufacturedOnPrecision: 'month' as const,
        }
      : {}),
    ...(firstUsedOn ? { firstUsedOn } : {}),
    siteId: draft.siteId,
    ...(draft.locationId ? { locationId: draft.locationId } : {}),
    ...(purchasedOn ? { purchasedOn } : {}),
    ...(price !== undefined ? { purchasePriceCents: price } : {}),
  };
  return { body };
}

/** « Créer un autre, identique » : tout est gardé, sauf le n° de série. */
export const anotherIdentical = (draft: Draft): Draft => ({ ...draft, serial: '' });

/** Un champ rempli serait perdu en quittant. */
export const isDirty = (draft: Draft): boolean =>
  Object.entries(draft).some(([, v]) => (typeof v === 'string' ? v.trim() !== '' : v));
