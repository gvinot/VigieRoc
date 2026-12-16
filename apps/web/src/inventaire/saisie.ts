/**
 * INV-03 · La saisie d'un nouvel équipement, d'après EquipementNouveauMobile : les champs tels
 * qu'on les tape, lus et mis dans le corps de POST /v1/equipment. Seul ce qui empêche d'envoyer est
 * vérifié ici ; les règles (D-24, RM-11, RM-26, dates dans le futur) restent à l'API.
 */
import type { EquipmentBatchCreate, EquipmentCreate } from '@app/contracts';
import {
  CREATION_QUANTITY_MAX,
  creationDateRefusal,
  creationQuantityRefusal,
  isIsoDate,
  monthDate,
  type IsoDate,
  type LoanMode,
} from '@app/domain';
import { NBSP } from '../controle/texte';

/** Les champs, en texte, tels que l'écran les garde. */
export interface Draft {
  readonly modelId: string;
  /**
   * Décision du 12/12 (« Quantité à la création ») : 1 par défaut, jusqu'à 50. Au-delà de 1, les
   * n° de série se saisissent ensuite, unité par unité.
   */
  readonly quantity: string;
  readonly serial: string;
  readonly serialNotProvided: boolean;
  /** « 03/2026 » : au mois près (RM-32). Vide : inconnue (RM-08). */
  readonly manufactured: string;
  /**
   * « 03/2024 » : au mois et à l'année (décision du 05/12). Vide : la mise en service se fixe au
   * premier prêt.
   */
  readonly firstUsedOn: string;
  readonly siteId: string;
  readonly locationId: string;
  readonly purchasedOn: string;
  /** En euros, « 69,90 ». */
  readonly price: string;
  /** [PROPOSITION du 07/12, à valider] Vide : comme le modèle. */
  readonly loanMode: LoanMode | '';
}

export const EMPTY_DRAFT: Draft = {
  modelId: '',
  quantity: '1',
  serial: '',
  serialNotProvided: false,
  manufactured: '',
  firstUsedOn: '',
  siteId: '',
  locationId: '',
  purchasedOn: '',
  price: '',
  loanMode: '',
};

export type DraftField = keyof Draft;

const isMonth = (month: number) => month >= 1 && month <= 12;

/** « 03/2026 », « 3/2026 », « 03-2026 » ou « 032026 » : le mois et l'année. */
export function parseMonthYear(text: string): { year: number; month: number } | undefined {
  const match =
    /^(\d{1,2})\s*[/-]\s*(\d{4})$/.exec(text.trim()) ?? /^(\d{2})(\d{4})$/.exec(text.trim());
  if (!match) return undefined;
  const month = Number(match[1]);
  const year = Number(match[2]);
  return isMonth(month) ? { year, month } : undefined;
}

/**
 * La fabrication telle qu'on la tape au téléphone, dont le clavier numérique n'a pas de « / » :
 * la barre vient seule après le mois. « 0 » puis « 3 » donnent « 03/ » ; un premier chiffre de 2
 * à 9 est un mois à lui seul (« 3 » donne « 03/ ») ; « 032026 » collé donne « 03/2026 ». Une barre
 * tapée est gardée (« 3/2026 »). En effaçant, la barre n'est pas remise, pour pouvoir effacer le
 * mois.
 */
export function typeMonthYear(previous: string, next: string): string {
  const cleaned = next.replace(/[-.]/g, '/').replace(/[^\d/]/g, '');
  const erasing = cleaned.length < previous.length;
  const slash = cleaned.indexOf('/');
  if (slash >= 0) {
    const month = cleaned.slice(0, slash).slice(0, 2);
    const year = cleaned
      .slice(slash + 1)
      .replace(/\//g, '')
      .slice(0, 4);
    return month ? `${month}/${year}` : year;
  }
  const single = /^[2-9]/.test(cleaned);
  if (!single && cleaned.length < 2) return cleaned;
  const month = single ? `0${cleaned.slice(0, 1)}` : cleaned.slice(0, 2);
  const year = cleaned.slice(single ? 1 : 2, single ? 5 : 6);
  return year || !erasing ? `${month}/${year}` : month;
}

/** En quittant le champ : « 3/2026 » s'écrit « 03/2026 ». */
export function formatMonthYear(text: string): string {
  const value = parseMonthYear(text);
  return value ? `${String(value.month).padStart(2, '0')}/${String(value.year)}` : text;
}

/** Le mois tapé, dès qu'il est complet : deux chiffres, ou un chiffre suivi de la barre. */
function typedMonth(text: string): number | undefined {
  const match = /^(\d{2}(?=[/-]|$)|\d(?=[/-]))/.exec(text.trim());
  return match?.[1] === undefined ? undefined : Number(match[1]);
}

/**
 * L'erreur dite en quittant le champ : un mois hors de 1 à 12, ou une date dans le futur (la règle
 * de l'API, [HYPOTHÈSE H31], avec la date du téléphone). Une saisie inachevée n'est dite qu'à
 * l'envoi.
 */
export function manufacturedError(text: string, today: IsoDate): string | undefined {
  const month = typedMonth(text);
  if (month !== undefined && !isMonth(month)) return DRAFT_ERRORS.month;
  const value = parseMonthYear(text);
  if (!value) return undefined;
  const refusal = creationDateRefusal(
    { manufacturedOn: monthDate(value.year, value.month), manufacturedOnPrecision: 'month' },
    today,
  );
  return refusal ? DRAFT_ERRORS.manufacturedInFuture : undefined;
}

/**
 * La même chose pour la mise en service, au mois et à l'année depuis le 05/12 : un mois hors de 1
 * à 12, ou une date dans le futur ([HYPOTHÈSE H31], le mois en cours accepté).
 */
export function firstUsedError(text: string, today: IsoDate): string | undefined {
  const month = typedMonth(text);
  if (month !== undefined && !isMonth(month)) return DRAFT_ERRORS.month;
  const value = parseMonthYear(text);
  if (!value) return undefined;
  const refusal = creationDateRefusal(
    { firstUsedOn: monthDate(value.year, value.month), firstUsedOnPrecision: 'month' },
    today,
  );
  return refusal ? DRAFT_ERRORS.firstUsedInFuture : undefined;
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
  month: 'Le mois va de 01 à 12.',
  manufacturedInFuture: 'La date de fabrication ne peut pas être dans le futur.',
  firstUsedOn: "Écrivez le mois et l'année, par exemple 03/2024.",
  firstUsedInFuture: 'La date de mise en service ne peut pas être dans le futur.',
  siteId: 'Choisissez le site.',
  price: 'Écrivez un montant, par exemple 69,90.',
  quantity: `Écrivez un nombre de 1 à ${String(CREATION_QUANTITY_MAX)}.`,
} as const;

/** La quantité tapée, si c'est un entier de 1 à 50. */
export function parseQuantity(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const quantity = Number(trimmed);
  return creationQuantityRefusal(quantity) ? undefined : quantity;
}

export type DraftErrors = Partial<Record<DraftField, string>>;

/**
 * Le corps à envoyer, ou ce qui manque pour l'envoyer : un équipement (POST /equipment), ou
 * plusieurs unités sans n° de série (POST /equipment/batch, décision du 12/12).
 */
export function toCreateBody(
  draft: Draft,
):
  | { readonly body: EquipmentCreate }
  | { readonly batch: EquipmentBatchCreate }
  | { readonly errors: DraftErrors } {
  const errors: DraftErrors = {};
  if (!draft.modelId) errors.modelId = DRAFT_ERRORS.modelId;
  const quantity = parseQuantity(draft.quantity);
  if (quantity === undefined) errors.quantity = DRAFT_ERRORS.quantity;
  const several = quantity !== undefined && quantity > 1;
  const serial = draft.serial.trim();
  if (!several && !draft.serialNotProvided && !serial) errors.serial = DRAFT_ERRORS.serial;
  const manufactured = draft.manufactured.trim() ? parseMonthYear(draft.manufactured) : undefined;
  if (draft.manufactured.trim() && !manufactured) {
    const month = typedMonth(draft.manufactured);
    errors.manufactured =
      month !== undefined && !isMonth(month) ? DRAFT_ERRORS.month : DRAFT_ERRORS.manufactured;
  }
  const firstUsed = draft.firstUsedOn.trim() ? parseMonthYear(draft.firstUsedOn) : undefined;
  if (draft.firstUsedOn.trim() && !firstUsed) {
    const month = typedMonth(draft.firstUsedOn);
    errors.firstUsedOn =
      month !== undefined && !isMonth(month) ? DRAFT_ERRORS.month : DRAFT_ERRORS.firstUsedOn;
  }
  if (!draft.siteId) errors.siteId = DRAFT_ERRORS.siteId;
  const price = draft.price.trim() ? parseEuros(draft.price) : undefined;
  if (draft.price.trim() && price === undefined) errors.price = DRAFT_ERRORS.price;
  if (Object.keys(errors).length > 0) return { errors };

  const date = (value: string) => (isIsoDate(value) ? value : undefined);
  const purchasedOn = date(draft.purchasedOn);
  const unit = {
    modelId: draft.modelId,
    ...(manufactured
      ? {
          manufacturedOn: monthDate(manufactured.year, manufactured.month),
          manufacturedOnPrecision: 'month' as const,
        }
      : {}),
    // Décision du 05/12 : la mise en service au mois, le premier jour du mois (RM-32).
    ...(firstUsed
      ? {
          firstUsedOn: monthDate(firstUsed.year, firstUsed.month),
          firstUsedOnPrecision: 'month' as const,
        }
      : {}),
    siteId: draft.siteId,
    ...(draft.locationId ? { locationId: draft.locationId } : {}),
    ...(purchasedOn ? { purchasedOn } : {}),
    ...(price !== undefined ? { purchasePriceCents: price } : {}),
    ...(draft.loanMode ? { loanMode: draft.loanMode } : {}),
  };
  if (several) return { batch: { ...unit, quantity } };
  return {
    body: {
      ...unit,
      ...(draft.serialNotProvided
        ? { serialMissingReason: 'not_provided' as const }
        : { serialNumber: serial }),
    },
  };
}

/** Sans accents ni majuscules : « pétzl » trouve « Petzl ». */
const folded = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * La recherche du modèle ([HYPOTHÈSE H63]) : chaque mot tapé se trouve dans la désignation, la
 * marque ou le type du modèle, sans tenir compte des accents ni des majuscules. Rien de tapé : tout
 * le catalogue, dans son ordre.
 */
export function filterModels<
  M extends { readonly name: string; readonly manufacturerName: string; readonly typeName: string },
>(models: readonly M[], query: string): M[] {
  const words = folded(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...models];
  return models.filter((m) => {
    const text = folded(`${m.name} ${m.manufacturerName} ${m.typeName}`);
    return words.every((w) => text.includes(w));
  });
}

/** « Créer un autre, identique » : tout est gardé, sauf le n° de série. */
export const anotherIdentical = (draft: Draft): Draft => ({ ...draft, serial: '' });

/** Un champ rempli serait perdu en quittant ; la quantité ne compte que changée. */
export const isDirty = (draft: Draft): boolean =>
  Object.entries(draft).some(([k, v]) =>
    k === 'quantity'
      ? typeof v === 'string' && v.trim() !== EMPTY_DRAFT.quantity
      : typeof v === 'string'
        ? v.trim() !== ''
        : v,
  );
