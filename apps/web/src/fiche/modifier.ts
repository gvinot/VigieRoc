/**
 * « Modifier l'équipement » (décision du 16/12) : les champs tels qu'on les tape, lus et mis dans
 * le corps de PATCH /v1/equipment/{id}. Seuls les champs changés partent ; seul ce qui empêche
 * d'envoyer est vérifié ici. Les règles (RM-11, RM-34, dates dans le futur, modèle du même type)
 * restent à l'API.
 */
import type { EquipmentDetail, EquipmentUpdate } from '@app/contracts';
import { isIsoDate, type IsoDate, type LoanMode } from '@app/domain';
import { NBSP } from '../controle/texte';
import { isoOf, saisieOf, type DateSaisie } from './ChampDate';

export interface ModifDraft {
  readonly internalName: string;
  readonly modelId: string;
  readonly serial: string;
  readonly serialNotProvided: boolean;
  readonly manufactured: DateSaisie;
  readonly firstUsed: DateSaisie;
  /** Au jour, comme à la création ([HYPOTHÈSE H216]). */
  readonly purchasedOn: string;
  /** [PROPOSITION du 07/12] Vide : comme le modèle. */
  readonly loanMode: LoanMode | '';
}

export type ModifField = keyof ModifDraft;
export type ModifErrors = Partial<Record<ModifField, string | undefined>>;

/** Le formulaire rempli avec la fiche telle que l'API la donne. */
export function draftOf(eq: EquipmentDetail): ModifDraft {
  return {
    internalName: eq.internalName ?? '',
    modelId: eq.modelId,
    serial: eq.serialNumber ?? '',
    serialNotProvided: eq.serialMissingReason === 'not_provided',
    manufactured: saisieOf(
      eq.manufacturedOn,
      eq.manufacturedOn ? eq.manufacturedOnPrecision : 'month',
    ),
    firstUsed: saisieOf(
      eq.firstUsedOn,
      eq.firstUsedOn ? (eq.firstUsedOnPrecision ?? 'day') : 'month',
    ),
    purchasedOn: eq.purchasedOn ?? '',
    loanMode: eq.loanModeOverride ?? '',
  };
}

const quoted = (text: string) => `«${NBSP}${text}${NBSP}»`;

export const MODIF_ERRORS = {
  serial: `Saisissez le n° de série, ou cochez ${quoted('Non fourni par le fabricant')}.`,
  date: 'Saisissez la date, à la précision choisie.',
  kept: `Une date connue ne s'efface pas${NBSP}: corrigez-la.`,
} as const;

/** Le corps à envoyer ; ce qui manque pour l'envoyer ; ou rien n'a changé. */
export function toUpdateBody(
  eq: EquipmentDetail,
  draft: ModifDraft,
):
  | { readonly body: EquipmentUpdate }
  | { readonly errors: ModifErrors }
  | { readonly unchanged: true } {
  const errors: ModifErrors = {};
  const changes: Omit<EquipmentUpdate, 'version'> = {};
  const set = <K extends keyof typeof changes>(key: K, value: (typeof changes)[K]) => {
    Object.assign(changes, { [key]: value });
  };

  const name = draft.internalName.trim();
  if (name !== (eq.internalName ?? '')) set('internalName', name || null);
  if (draft.modelId !== eq.modelId) set('modelId', draft.modelId);

  const serial = draft.serial.trim();
  if (draft.serialNotProvided) {
    if (eq.serialMissingReason !== 'not_provided') set('serialMissingReason', 'not_provided');
  } else if (serial === '') {
    // Un n° « à saisir » ou illisible peut le rester ; un n° connu ne s'efface pas.
    if (eq.serialNumber !== undefined || eq.serialMissingReason === 'not_provided') {
      errors.serial = MODIF_ERRORS.serial;
    }
  } else if (serial !== eq.serialNumber) {
    set('serialNumber', serial);
  }

  const date = (
    field: 'manufactured' | 'firstUsed',
    saisie: DateSaisie,
    before: string | undefined,
    beforePrecision: string,
  ): IsoDate | undefined => {
    if (saisie.value.trim() === '') {
      if (before) errors[field] = MODIF_ERRORS.kept;
      return undefined;
    }
    const iso = isoOf(saisie);
    if (!iso || !isIsoDate(iso)) {
      errors[field] = MODIF_ERRORS.date;
      return undefined;
    }
    return iso !== before || saisie.precision !== beforePrecision ? iso : undefined;
  };
  const manufacturedOn = date(
    'manufactured',
    draft.manufactured,
    eq.manufacturedOn,
    eq.manufacturedOnPrecision,
  );
  if (manufacturedOn) {
    set('manufacturedOn', manufacturedOn);
    set('manufacturedOnPrecision', draft.manufactured.precision);
  }
  const firstUsedOn = date(
    'firstUsed',
    draft.firstUsed,
    eq.firstUsedOn,
    eq.firstUsedOnPrecision ?? 'day',
  );
  if (firstUsedOn) {
    set('firstUsedOn', firstUsedOn);
    set('firstUsedOnPrecision', draft.firstUsed.precision);
  }

  const purchasedOn: string = draft.purchasedOn;
  if (purchasedOn === '') {
    if (eq.purchasedOn) errors.purchasedOn = MODIF_ERRORS.kept;
  } else if (!isIsoDate(purchasedOn)) {
    errors.purchasedOn = MODIF_ERRORS.date;
  } else if (purchasedOn !== eq.purchasedOn) {
    set('purchasedOn', purchasedOn);
  }

  // Seulement si elle change ; null : comme le modèle.
  if (draft.loanMode !== (eq.loanModeOverride ?? '')) set('loanMode', draft.loanMode || null);

  if (Object.keys(errors).length > 0) return { errors };
  if (Object.keys(changes).length === 0) return { unchanged: true };
  return { body: { version: eq.version, ...changes } };
}

/** Les refus de l'API qui se disent sous un champ. */
export const FIELD_OF_PROBLEM: Readonly<Record<string, ModifField>> = {
  'equipment.serial_duplicate': 'serial',
  'equipment.manufactured_in_future': 'manufactured',
  'equipment.first_use_in_future': 'firstUsed',
  'equipment.purchased_in_future': 'purchasedOn',
  'equipment.model_other_type': 'modelId',
  'equipment.model_is_set': 'modelId',
};
