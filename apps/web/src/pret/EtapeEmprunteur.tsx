import { NewBorrowerSchema, type BorrowerSummary } from '@app/contracts';
import { Check, ChevronLeft, Search, TriangleAlert, UserPlus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Arret } from '../anomalie/commun';
import { useBorrowerSearch } from '../api/queries';
import { formatCents, formatFiscalYear } from '../format';
import { periodText, typeName } from '../sortie/texte';
import type { BorrowerDraft, FiscalInfo } from './brouillon';

/**
 * [VALIDÉ le 03/12] La mention d'information sous l'email d'un adhérent créé sur place (phase B,
 * section 8 ; phase D, RGPD) : l'écran rappelle à quoi sert l'adresse, le bénévole le dit à
 * l'adhérent, et la date de l'information est enregistrée avec l'adhérent. La durée annoncée est
 * celle de la conservation des emprunteurs (Q28, validée le 03/12).
 */
export const EMAIL_NOTICE =
  "Dites-le à l'adhérent : son adresse sert seulement à lui envoyer la liste du matériel emprunté et les rappels de retour. Le club ne s'en sert pas pour autre chose et ne la transmet à personne ; il l'efface sur simple demande, et au plus tard 3 ans après son dernier emprunt.";

type FieldErrors = Partial<Record<'firstName' | 'lastName' | 'email' | 'selected', string>>;

/**
 * OPS-03, étape 2 : l'emprunteur, cherché dans l'annuaire ou créé sur place (nom, prénom, email
 * facultatif). Sans participation pour l'exercice, l'emprunt reste possible avec une alerte ;
 * elle peut être enregistrée sur place si l'adhérent vient de payer (RM-18, modifiée le 03/12).
 * Décision du 08/12 (Q76) : un mineur n'emprunte pas pour une sortie perso ; l'API le dit
 * (`personalLoanRefusal`), l'écran l'arrête ici avec la raison.
 */
export function EtapeEmprunteur({
  draft,
  onChange,
  onContinue,
}: {
  draft: BorrowerDraft;
  onChange: (draft: BorrowerDraft) => void;
  onContinue: (fiscal: FiscalInfo) => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const search = useBorrowerSearch(draft.mode === 'search' ? draft.q.trim() : '');
  const fiscal: FiscalInfo | undefined = search.data && {
    year: search.data.fiscalYear,
    amountCents: search.data.participationAmountCents,
  };
  const update = (patch: Partial<BorrowerDraft>) => {
    onChange({ ...draft, ...patch });
  };

  const name =
    draft.mode === 'search'
      ? draft.selected && `${draft.selected.firstName} ${draft.selected.lastName}`
      : `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim() || "L'adhérent";
  // Q76 : l'API dit quand l'emprunteur choisi ne peut pas emprunter (majorité non confirmée).
  const loanRefused = draft.mode === 'search' && draft.selected?.personalLoanRefusal !== undefined;
  const participationMissing =
    !loanRefused &&
    (draft.mode === 'create'
      ? true
      : draft.selected !== undefined && !draft.selected.participationRecorded);

  const submit = () => {
    if (!fiscal) return;
    if (draft.mode === 'search') {
      if (!draft.selected) {
        setErrors({ selected: 'Choisissez un adhérent, ou créez-le.' });
        return;
      }
      if (loanRefused) return;
      onContinue(fiscal);
      return;
    }
    const next: FieldErrors = {};
    if (!draft.firstName.trim()) next.firstName = 'Saisissez le prénom.';
    if (!draft.lastName.trim()) next.lastName = 'Saisissez le nom.';
    const email = draft.email.trim();
    if (email && !NewBorrowerSchema.shape.email.safeParse(email).success) {
      next.email = 'Adresse email invalide : vérifiez-la ou laissez le champ vide.';
    }
    setErrors(next);
    if (Object.keys(next).length === 0) onContinue(fiscal);
  };

  return (
    <>
      <main className="ecran__contenu">
        <p className="surtitre capitales texte-doux sans-marge">Étape 2 sur 3 · Emprunteur</p>
        {draft.mode === 'search' ? (
          <Recherche
            draft={draft}
            results={search.data?.items}
            fiscalYear={fiscal?.year}
            error={errors.selected}
            onChange={(patch) => {
              setErrors({});
              update(patch);
            }}
            onCreate={() => {
              setErrors({});
              update({
                mode: 'create',
                selected: undefined,
                participation: false,
                reservationId: undefined,
              });
            }}
          />
        ) : (
          <Creation
            draft={draft}
            errors={errors}
            onChange={(patch, field) => {
              setErrors({ ...errors, [field]: undefined });
              update(patch);
            }}
            onSearch={() => {
              setErrors({});
              update({ mode: 'search', participation: false });
            }}
          />
        )}
        {loanRefused && (
          <Arret title="Prêt impossible">
            {`La majorité de ${draft.selected.firstName} ${draft.selected.lastName} n’est pas confirmée : pas d’emprunt pour une sortie perso. Un mineur part en sortie officielle, ou un adulte emprunte ce matériel dans sa propre sortie perso.`}
          </Arret>
        )}
        {draft.mode === 'search' && draft.selected && !loanRefused && (
          <ReservationAcceptee
            reservations={draft.selected.acceptedReservations}
            reservationId={draft.reservationId}
            onChange={(reservationId) => {
              update({ reservationId });
            }}
          />
        )}
        {fiscal && participationMissing && name && (
          <Participation
            name={name}
            fiscal={fiscal}
            recorded={draft.participation}
            onCancel={() => {
              update({ participation: false });
            }}
          />
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={!fiscal || loanRefused}
          onClick={submit}
        >
          Continuer
        </button>
        {fiscal && participationMissing && !draft.participation && name && (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => {
              update({ participation: true });
            }}
          >
            Enregistrer la participation
          </button>
        )}
      </footer>
    </>
  );
}

function Recherche({
  draft,
  results,
  fiscalYear,
  error,
  onChange,
  onCreate,
}: {
  draft: BorrowerDraft;
  results: readonly NonNullable<BorrowerDraft['selected']>[] | undefined;
  fiscalYear: number | undefined;
  error: string | undefined;
  onChange: (patch: Partial<BorrowerDraft>) => void;
  onCreate: () => void;
}) {
  const inputId = useId();
  const errorId = useId();
  const q = draft.q.trim();
  // L'adhérent choisi reste visible, même s'il ne correspond plus à la recherche.
  const shown = q === '' ? [] : (results ?? []);
  const items =
    draft.selected && !shown.some((b) => b.id === draft.selected?.id)
      ? [draft.selected, ...shown]
      : shown;
  const year = fiscalYear === undefined ? '' : formatFiscalYear(fiscalYear);

  return (
    <>
      <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
        <label className="ep-champ__libelle legende" htmlFor={inputId}>
          Adhérent
        </label>
        <div className="ep-champ__boite">
          <Search className="ep-icone" />
          <input
            id={inputId}
            type="search"
            value={draft.q}
            autoComplete="off"
            enterKeyHint="search"
            {...(error ? { 'aria-describedby': errorId, 'aria-invalid': true } : {})}
            onChange={(e) => {
              onChange({ q: e.target.value });
            }}
          />
        </div>
        {error && (
          <p id={errorId} className="ep-champ__aide legende sans-marge">
            {error}
          </p>
        )}
      </div>
      {items.length > 0 && (
        <div className="liste-choix" role="radiogroup" aria-label="Adhérents trouvés">
          {items.map((b) => (
            <label key={b.id} className="ep-choix">
              <input
                type="radio"
                name="adherent"
                checked={draft.selected?.id === b.id}
                onChange={() => {
                  // H166 : sa réservation acceptée, la plus proche, est proposée d'office.
                  onChange({
                    selected: b,
                    participation: false,
                    reservationId: b.acceptedReservations[0]?.id,
                  });
                }}
              />
              <span className="ep-choix__textes">
                <span className="corps-fort">
                  {b.firstName} {b.lastName}
                </span>
                {b.participationRecorded ? (
                  <span className="ep-choix__aide legende choix__ok">
                    <Check className="ep-icone" />
                    Participation {year} enregistrée
                  </span>
                ) : (
                  <span className="ep-choix__aide legende">Aucune participation pour {year}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
      {q !== '' && results?.length === 0 && (
        <p className="legende texte-doux sans-marge">
          Aucun adhérent ne correspond à « {q} ». Vous pouvez le créer.
        </p>
      )}
      <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onCreate}>
        <UserPlus className="ep-icone" />
        Créer un adhérent
      </button>
    </>
  );
}

function Creation({
  draft,
  errors,
  onChange,
  onSearch,
}: {
  draft: BorrowerDraft;
  errors: FieldErrors;
  onChange: (patch: Partial<BorrowerDraft>, field: keyof FieldErrors) => void;
  onSearch: () => void;
}) {
  return (
    <>
      <button type="button" className="lien-action corps-fort" onClick={onSearch}>
        <ChevronLeft className="ep-icone" />
        Chercher un adhérent existant
      </button>
      <p className="titre-section sans-marge">Nouvel adhérent</p>
      <Champ
        label="Prénom"
        value={draft.firstName}
        error={errors.firstName}
        autoComplete="given-name"
        onChange={(firstName) => {
          onChange({ firstName }, 'firstName');
        }}
      />
      <Champ
        label="Nom"
        value={draft.lastName}
        error={errors.lastName}
        autoComplete="family-name"
        onChange={(lastName) => {
          onChange({ lastName }, 'lastName');
        }}
      />
      <Champ
        label="Email (facultatif)"
        type="email"
        value={draft.email}
        error={errors.email}
        autoComplete="email"
        help={EMAIL_NOTICE}
        onChange={(email) => {
          onChange({ email }, 'email');
        }}
      />
      <p className="legende texte-doux sans-marge">
        L&apos;adhérent sera enregistré avec l&apos;emprunt, à la validation.
      </p>
    </>
  );
}

function Champ({
  label,
  value,
  error,
  help,
  type = 'text',
  autoComplete,
  onChange,
}: {
  label: string;
  value: string;
  error: string | undefined;
  help?: string;
  type?: 'text' | 'email';
  autoComplete: string;
  onChange: (value: string) => void;
}) {
  const inputId = useId();
  const errorId = useId();
  const helpId = useId();
  const describedBy = [error ? errorId : undefined, help ? helpId : undefined]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
      <label className="ep-champ__libelle legende" htmlFor={inputId}>
        {label}
      </label>
      <div className="ep-champ__boite">
        <input
          id={inputId}
          type={type}
          value={value}
          autoComplete={autoComplete}
          {...(describedBy ? { 'aria-describedby': describedBy } : {})}
          aria-invalid={error !== undefined}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        />
      </div>
      {error && (
        <p id={errorId} className="ep-champ__aide legende sans-marge">
          {error}
        </p>
      )}
      {help && (
        <p id={helpId} className="legende texte-doux sans-marge">
          {help}
        </p>
      )}
    </div>
  );
}

/** L'alerte de la maquette, ou la participation retenue pour être enregistrée avec l'emprunt. */
function Participation({
  name,
  fiscal,
  recorded,
  onCancel,
}: {
  name: string;
  fiscal: FiscalInfo;
  recorded: boolean;
  onCancel: () => void;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const year = formatFiscalYear(fiscal.year);
  const amount = formatCents(fiscal.amountCents);
  // Sous une longue liste d'adhérents, l'alerte doit rester visible quand on en choisit un.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [name, recorded]);
  let content: ReactNode;
  if (recorded) {
    content = (
      <div
        ref={ref}
        className="ep-message ep-message--info"
        role="status"
        aria-labelledby={titleId}
      >
        <p id={titleId} className="ep-message__titre corps-fort sans-marge">
          <Check className="ep-icone" />
          Participation à enregistrer
        </p>
        <p className="corps sans-marge">
          Exercice {year}, {amount} : elle sera enregistrée avec l&apos;emprunt, à la validation.
        </p>
        <button type="button" className="lien-action corps-fort" onClick={onCancel}>
          Annuler la participation
        </button>
      </div>
    );
  } else {
    content = (
      <div
        ref={ref}
        className="ep-message ep-message--attente"
        role="status"
        aria-labelledby={titleId}
      >
        <p id={titleId} className="ep-message__titre corps-fort sans-marge">
          <TriangleAlert className="ep-icone" />
          Participation non enregistrée
        </p>
        <p className="corps sans-marge">
          {name} n&apos;a pas de participation pour l&apos;exercice {year}. L&apos;emprunt reste
          possible : il sera noté sans participation, et le retour vous le rappellera.
        </p>
        <p className="legende sans-marge">
          S&apos;il vient de payer, enregistrez sa participation. Montant de l&apos;exercice :{' '}
          {amount}.
        </p>
      </div>
    );
  }
  return content;
}

/**
 * P11, étape 6 ([HYPOTHÈSE H166]) : l'adhérent a une réservation perso acceptée. Le responsable
 * choisit les unités comme pour tout prêt ; l'emprunt se rattache à la réservation, qui passe
 * « retirée ». Il peut aussi prêter sans la retirer.
 */
function ReservationAcceptee({
  reservations,
  reservationId,
  onChange,
}: {
  reservations: BorrowerSummary['acceptedReservations'];
  reservationId: string | undefined;
  onChange: (reservationId: string | undefined) => void;
}) {
  if (reservations.length === 0) return null;
  return (
    <div className="liste-choix" role="radiogroup" aria-label="Réservation acceptée">
      <p className="surtitre capitales texte-doux sans-marge">Réservation acceptée</p>
      {reservations.map((r) => (
        <label key={r.id} className="ep-choix">
          <input
            type="radio"
            name="reservation"
            checked={reservationId === r.id}
            onChange={() => {
              onChange(r.id);
            }}
          />
          <span className="ep-choix__textes">
            <span className="corps-fort">{`Retirer la réservation ${periodText(r.startOn, r.endOn).toLowerCase()}`}</span>
            <span className="ep-choix__aide legende">
              {`${r.lines.map((l) => `${String(l.quantity)} × ${typeName(l.typeName, l.quantity)}`).join(', ')} · lieu d'emprunt ${r.pickupSiteName}`}
            </span>
          </span>
        </label>
      ))}
      <label className="ep-choix">
        <input
          type="radio"
          name="reservation"
          checked={reservationId === undefined}
          onChange={() => {
            onChange(undefined);
          }}
        />
        <span className="ep-choix__textes">
          <span className="corps-fort">Prêter sans retirer de réservation</span>
        </span>
      </label>
    </div>
  );
}
