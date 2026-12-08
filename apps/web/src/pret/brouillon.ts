/**
 * Le prêt en cours de saisie (OPS-03). Il vit dans l'écran jusqu'à la validation : rien n'est
 * enregistré avant « Valider l'emprunt », qui envoie tout en une seule opération (POST /loans).
 */
import type { BorrowerSummary, PersonalLoanCreate, ScanResponse } from '@app/contracts';
import type { AccessMode } from '@app/domain';

/** Un équipement scanné pour le prêt, avec le mode d'accès à sa fiche (R22, H7). */
export interface LoanLine {
  readonly code: string;
  readonly access: AccessMode;
}

/** Une ligne et ce que l'API en dit pour un prêt perso. */
export interface LoadedLine extends LoanLine {
  readonly data?: ScanResponse;
  readonly error?: string;
}

/** Étape 2 : la recherche, ou l'adhérent créé sur place. */
export interface BorrowerDraft {
  readonly mode: 'search' | 'create';
  readonly q: string;
  readonly selected?: BorrowerSummary | undefined;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  /** La participation de l'exercice, enregistrée avec l'emprunt (P5, étape 3). */
  readonly participation: boolean;
  /**
   * P11, étape 6 ([HYPOTHÈSE H166]) : la réservation perso acceptée à laquelle l'emprunt se
   * rattache. Proposée d'office quand l'adhérent choisi en a une.
   */
  readonly reservationId?: string | undefined;
}

export const EMPTY_BORROWER: BorrowerDraft = {
  mode: 'search',
  q: '',
  firstName: '',
  lastName: '',
  email: '',
  participation: false,
};

/** L'emprunteur retenu à la fin de l'étape 2. */
export interface ChosenBorrower {
  readonly name: string;
  readonly body: PersonalLoanCreate['borrower'];
  /** Une participation est déjà enregistrée pour l'exercice. */
  readonly participationRecorded: boolean;
  /** La réservation perso acceptée que l'emprunt retire (H166). */
  readonly reservationId?: string | undefined;
}

/** L'exercice en cours et son montant, donnés par l'API (RM-18). */
export interface FiscalInfo {
  readonly year: number;
  readonly amountCents: number;
}

export function chosenBorrower(draft: BorrowerDraft): ChosenBorrower | undefined {
  if (draft.mode === 'search') {
    const b = draft.selected;
    return b
      ? {
          name: `${b.firstName} ${b.lastName}`,
          body: { mode: 'existing', id: b.id },
          participationRecorded: b.participationRecorded,
          ...(draft.reservationId &&
          b.acceptedReservations.some((r) => r.id === draft.reservationId)
            ? { reservationId: draft.reservationId }
            : {}),
        }
      : undefined;
  }
  const email = draft.email.trim();
  return {
    name: `${draft.firstName.trim()} ${draft.lastName.trim()}`,
    body: {
      mode: 'new',
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      ...(email ? { email } : {}),
    },
    participationRecorded: false,
  };
}
