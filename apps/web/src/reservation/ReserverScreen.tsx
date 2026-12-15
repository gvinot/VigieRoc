import type {
  PersonalAvailabilityItem,
  PersonalReservationCreate,
  PersonalReservationCreated,
} from '@app/contracts';
import { isIsoDate } from '@app/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CircleCheckBig,
  Clock,
  MapPin,
  Minus,
  Plus,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import {
  leadersQuery,
  personalAvailabilityQuery,
  requestPersonalReservation,
  useMe,
  useSites,
} from '../api/queries';
import { Arret } from '../anomalie/commun';
import { countEquipment } from '../format';
import { Champ, useEnvoi } from '../sortie/commun';
import {
  availabilityText,
  FILE_SORTIES_HREF,
  NOUVELLE_SORTIE_HREF,
  periodText,
  typeName,
} from '../sortie/texte';
import { ApercuEmail } from '../ui/ApercuEmail';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useRetour } from '../ui/retour';
import { useGardeSaisie } from '../ui/useGardeSaisie';
import {
  AWAITING_APPROVAL,
  BEYOND_AVAILABLE,
  COMPTE_HREF,
  CONTRIBUTION_REMINDER,
  linesText,
  sitesText,
  statusDetail,
} from './texte';

interface Draft {
  readonly borrowerId: string;
  readonly startOn: string;
  readonly endOn: string;
  /** Décision du 12/12 : un ou plusieurs sites qui prêtent, cochés. */
  readonly siteIds: readonly string[];
  readonly outingPlace: string;
}

const EMPTY: Draft = { borrowerId: '', startOn: '', endOn: '', siteIds: [], outingPlace: '' };

type Errors = Partial<Record<keyof Draft | 'quantities', string | undefined>>;

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * L'entrée Réserver de l'adhérent (section 11), inchangée le 08/12. Décision du 08/12 : les autres
 * créent une sortie perso depuis « Nouvelle sortie », dans l'onglet Sorties ; l'adresse les y mène.
 */
export function ReserverScreen() {
  const me = useMe().data;
  if (!me) return null;
  if (!me.memberInterface) return <Navigate to={NOUVELLE_SORTIE_HREF} replace />;
  return <SortiePerso />;
}

/**
 * P11 · Réserver pour une sortie perso (phase B, section 11, validée le 07/12), étapes 1 à 4. Le
 * nom vient du compte ; l'adhérent donne les dates, un ou plusieurs sites qui prêtent (décision
 * du 12/12), le lieu de la sortie et des quantités par type, parmi les types prêtables en perso,
 * même à 0 (décision du 12/12). Le disponible est la somme sur les sites cochés, calculée par
 * l'API (RM-17, RM-27, Q72). Au-delà, un avertissement, sans blocage (Q71). L'API décide : la
 * demande part, ou elle est refusée avec la raison (majorité non confirmée, Q65 ; licence non
 * payée).
 *
 * Qui a `reservation.write` réserve aussi pour une sortie perso, pour un adhérent qu'il choisit,
 * sans passer par l'acceptation [VALIDÉ le 07/12]. Décision du 08/12 : il y vient par « Nouvelle
 * sortie », case « Sortie officielle » décochée (`officielle`, la case, visible avec
 * `outing.write`).
 */
export function SortiePerso({ officielle }: { officielle?: ReactNode }) {
  const me = useMe().data;
  const sites = (useSites().data ?? []).filter((s) => s.lendsEquipment);
  const staff = me?.permissions.includes('reservation.write') === true;
  const borrowers = useQuery({ ...leadersQuery(), enabled: staff });
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [quantities, setQuantities] = useState<Readonly<Record<string, number>>>({});
  const [quitOpen, setQuitOpen] = useState(false);
  const [result, setResult] = useState<PersonalReservationCreated>();
  const send = useEnvoi(
    requestPersonalReservation,
    "La demande n'a pas pu être envoyée. Vérifiez la connexion, puis recommencez.",
  );
  const siteIds =
    draft.siteIds.length > 0 ? draft.siteIds : sites.length === 1 ? sites.map((x) => x.id) : [];
  const ready = isIsoDate(draft.startOn) && isIsoDate(draft.endOn) && siteIds.length > 0;
  const availability = useQuery({
    ...personalAvailabilityQuery(draft.startOn, draft.endOn, siteIds),
    enabled: ready,
  });

  const total = Object.values(quantities).reduce((n, q) => n + q, 0);
  // Q71 : au-delà du disponible que l'API a compté, un avertissement avant d'envoyer.
  const beyond =
    availability.data?.items.some((i) => (quantities[i.typeId] ?? 0) > i.available) === true;
  const dirty =
    result === undefined &&
    (draft.borrowerId !== '' ||
      draft.startOn !== '' ||
      draft.endOn !== '' ||
      draft.siteIds.length > 0 ||
      draft.outingPlace !== '' ||
      Object.values(quantities).some((q) => q > 0));
  const leave = useRetour();
  const garde = useGardeSaisie(dirty, () => {
    setQuitOpen(true);
  });

  if (result) return <ReservationEnvoyee result={result} member={me?.memberInterface === true} />;

  // Un adhérent arrive par sa barre du bas : l'écran est une racine. Un bénévole y vient par
  // « Nouvelle sortie », depuis l'onglet Sorties, et revient.
  const member = me?.memberInterface === true;
  const header = member ? (
    <EnTete title="Réserver" racine />
  ) : (
    <EnTete
      title="Nouvelle sortie"
      onBack={() => {
        if (dirty) setQuitOpen(true);
        else garde.leave(leave);
      }}
    />
  );
  const nav = member && <BarreNavigation current="reserver" />;

  // Décision du 08/12 (H169) : sans majorité confirmée, l'adhérent n'a pas l'entrée Réserver ;
  // l'adresse saisie à la main le dit, et l'API refuse toujours la demande (Q65).
  const refused = !me?.permissions.includes('reservation.request')
    ? 'Votre profil ne permet pas de réserver du matériel.'
    : member && !me.reserveEntry
      ? 'Votre majorité n’est pas confirmée : personne ne réserve au nom d’un mineur. Partez en sortie officielle, ou demandez à un adulte de réserver ce matériel dans sa propre sortie perso.'
      : undefined;
  if (me && refused) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {officielle}
          <Arret title="Réservation impossible">{refused}</Arret>
        </main>
        {nav}
      </div>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    // Une autre période ou d'autres sites : d'autres disponibilités ; les quantités restent, et
    // l'écran dit ce qui dépasse le nouveau disponible.
    if (key === 'startOn' || key === 'endOn') setQuantities({});
  };

  const submit = async () => {
    const next: Errors = {
      ...(staff && !draft.borrowerId ? { borrowerId: 'Choisissez l’adhérent.' } : {}),
      ...(draft.startOn ? {} : { startOn: 'Choisissez le premier jour.' }),
      ...(draft.endOn ? {} : { endOn: 'Choisissez le dernier jour.' }),
      ...(siteIds.length > 0 ? {} : { siteIds: 'Cochez au moins un site.' }),
      ...(draft.outingPlace.trim() ? {} : { outingPlace: 'Saisissez le lieu de la sortie.' }),
      ...(total === 0 && ready ? { quantities: 'Indiquez au moins une quantité.' } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length > 0 || total === 0) return;
    const body: PersonalReservationCreate = {
      ...(staff ? { borrowerId: draft.borrowerId } : {}),
      startOn: draft.startOn as PersonalReservationCreate['startOn'],
      endOn: draft.endOn as PersonalReservationCreate['endOn'],
      siteIds: [...siteIds],
      outingPlace: draft.outingPlace.trim(),
      lines: Object.entries(quantities)
        .filter(([, q]) => q > 0)
        .map(([typeId, quantity]) => ({ typeId, quantity })),
    };
    const created = await send.submit(body);
    if (created) setResult(created);
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        {officielle}
        <Formulaire
          draft={draft}
          errors={errors}
          staff={staff}
          borrowers={borrowers.data?.items ?? []}
          sites={sites}
          siteIds={siteIds}
          set={set}
        />
        {ready &&
          (availability.error ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">
                {availability.error instanceof ApiError
                  ? `${availability.error.message}.`
                  : 'La disponibilité n’a pas pu être calculée. Réessayez dans un instant.'}
              </p>
            </div>
          ) : !availability.data ? (
            <p className="corps texte-doux sans-marge" role="status">
              Calcul de la disponibilité…
            </p>
          ) : (
            <Quantites
              items={availability.data.items}
              quantities={quantities}
              onStep={(item, step) => {
                setQuantities((q) => ({
                  ...q,
                  [item.typeId]: Math.max(0, (q[item.typeId] ?? 0) + step),
                }));
                setErrors((e) => ({ ...e, quantities: undefined }));
              }}
            />
          ))}
      </main>
      <footer className="ecran__pied">
        {beyond && !errors.quantities && !send.failure && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">{BEYOND_AVAILABLE}</p>
          </div>
        )}
        {(errors.quantities ?? send.failure) && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{errors.quantities ?? send.failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={send.pending}
          onClick={() => void submit()}
        >
          {staff ? `Réserver ${countEquipment(total)}` : 'Envoyer la demande'}
        </button>
      </footer>
      {nav}
      {quitOpen && (
        <QuitterSaisie
          title="Quitter la saisie ?"
          stayLabel="Continuer la saisie"
          leaveLabel="Quitter sans réserver"
          onStay={() => {
            setQuitOpen(false);
            garde.stay();
          }}
          onLeave={() => {
            setQuitOpen(false);
            garde.leave(leave);
          }}
        >
          La réservation ne sera pas envoyée.
        </QuitterSaisie>
      )}
    </div>
  );
}

/** Étapes 1 et 2 : pour qui (bénévole seulement), les dates, le site de retrait, le lieu. */
function Formulaire({
  draft,
  errors,
  staff,
  borrowers,
  sites,
  siteIds,
  set,
}: {
  draft: Draft;
  errors: Errors;
  staff: boolean;
  borrowers: readonly { id: string; firstName: string; lastName: string }[];
  sites: readonly { id: string; name: string }[];
  siteIds: readonly string[];
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
}) {
  const base = useId();
  const id = (key: keyof Draft | 'siteIdsAide') => `${base}-${key}`;
  const described = (key: keyof Draft) =>
    errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id(key)}-aide` } : {};
  const date = (key: 'startOn' | 'endOn') => ({
    id: id(key),
    type: 'date',
    value: draft[key],
    ...described(key),
    onChange: (e: { target: { value: string } }) => {
      set(key, e.target.value);
    },
  });
  return (
    <>
      {staff && (
        <Champ id={id('borrowerId')} label="Pour" error={errors.borrowerId}>
          <div className="ep-champ__boite">
            <UserRound className="ep-icone" aria-hidden="true" />
            <select
              id={id('borrowerId')}
              className="corps"
              value={draft.borrowerId}
              {...described('borrowerId')}
              onChange={(e) => {
                set('borrowerId', e.target.value);
              }}
            >
              <option value="">Choisir l&apos;adhérent</option>
              {borrowers.map((b) => (
                <option key={b.id} value={b.id}>
                  {`${b.firstName} ${b.lastName}`}
                </option>
              ))}
            </select>
          </div>
        </Champ>
      )}
      <div className="champs-deux">
        <Champ id={id('startOn')} label="Du" error={errors.startOn}>
          <div className="ep-champ__boite">
            <CalendarDays className="ep-icone" aria-hidden="true" />
            <input {...date('startOn')} />
          </div>
        </Champ>
        <Champ id={id('endOn')} label="Au" error={errors.endOn}>
          <div className="ep-champ__boite">
            <CalendarDays className="ep-icone" aria-hidden="true" />
            <input {...date('endOn')} />
          </div>
        </Champ>
      </div>
      <div className={`ep-champ${errors.siteIds ? ' ep-champ--erreur' : ''}`}>
        <p className="ep-champ__libelle legende sans-marge" id={id('siteIds')}>
          Sites de retrait
        </p>
        <div
          className="ep-puces ep-puces--defilement sortie-sites"
          role="group"
          aria-labelledby={id('siteIds')}
          aria-describedby={id('siteIdsAide')}
        >
          {sites.map((s) => (
            <button
              key={s.id}
              type="button"
              className="ep-puce"
              aria-pressed={siteIds.includes(s.id)}
              onClick={() => {
                set(
                  'siteIds',
                  siteIds.includes(s.id)
                    ? siteIds.filter((x) => x !== s.id)
                    : sites.filter((x) => x.id === s.id || siteIds.includes(x.id)).map((x) => x.id),
                );
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
        <p className="ep-champ__aide legende texte-doux sans-marge" id={id('siteIdsAide')}>
          Un ou plusieurs : le disponible est la somme sur les sites cochés.
        </p>
        {errors.siteIds && (
          <p className="ep-champ__aide legende sans-marge" role="alert">
            {errors.siteIds}
          </p>
        )}
      </div>
      <Champ id={id('outingPlace')} label="Lieu de la sortie" error={errors.outingPlace}>
        <div className="ep-champ__boite">
          <MapPin className="ep-icone" aria-hidden="true" />
          <input
            id={id('outingPlace')}
            type="text"
            autoComplete="off"
            value={draft.outingPlace}
            {...described('outingPlace')}
            onChange={(e) => {
              set('outingPlace', e.target.value);
            }}
          />
        </div>
      </Champ>
    </>
  );
}

/**
 * Étape 3 : un compteur par type prêtable en perso, avec ce qui est disponible sur la période et
 * les sites cochés, même 0 (décision du 12/12). Le compteur ne bloque pas au-delà : la ligne
 * signale le manque (design system, Compteur), et la demande part (Q71).
 */
function Quantites({
  items,
  quantities,
  onStep,
}: {
  items: readonly PersonalAvailabilityItem[];
  quantities: Readonly<Record<string, number>>;
  onStep: (item: PersonalAvailabilityItem, step: 1 | -1) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="corps sans-marge" role="status">
        Rien n&apos;est réservable pour une sortie perso sur ce site et cette période.
      </p>
    );
  }
  return (
    <ul className="liste-lignes" aria-label="Quantités à réserver">
      {items.map((item) => {
        const q = quantities[item.typeId] ?? 0;
        const name = typeName(item.typeName, 2);
        const short = q > item.available;
        return (
          <li key={item.typeId} className={`ep-ligne${short ? ' sortie-manque' : ''}`}>
            <span className="ep-ligne__textes">
              <span className="corps-fort">{name}</span>
              <span className={`legende${short ? ' sortie-manque__texte' : ' texte-doux'}`}>
                {short && <TriangleAlert className="ep-icone" aria-hidden="true" />}
                {availabilityText(item.available, q)}
              </span>
            </span>
            <span className="ep-compteur">
              <button
                type="button"
                aria-label={`${name}${COLON} retirer`}
                disabled={q === 0}
                onClick={() => {
                  onStep(item, -1);
                }}
              >
                <Minus className="ep-icone" />
              </button>
              <output aria-live="polite" aria-label={`${name} à réserver`}>
                {q}
              </output>
              <button
                type="button"
                aria-label={`${name}${COLON} ajouter`}
                onClick={() => {
                  onStep(item, 1);
                }}
              >
                <Plus className="ep-icone" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Étape 4 : la demande est partie, « En attente d'acceptation », avec le rappel de la cotisation
 * si elle n'est pas payée [VALIDÉ le 07/12] ; ou, pour qui a `reservation.write`, la réservation
 * acceptée d'office et l'email à l'adhérent.
 */
function ReservationEnvoyee({
  result,
  member,
}: {
  result: PersonalReservationCreated;
  member: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { reservation, notices } = result;
  const approved = notices.includes('approved');
  const detail = statusDetail(reservation);
  const finish = () => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void navigate(member ? COMPTE_HREF : FILE_SORTIES_HREF, { replace: true });
  };
  return (
    <div className="ecran">
      <EnTete title={approved ? 'Réservation acceptée' : 'Demande envoyée'} onBack={finish} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          {approved ? (
            <CircleCheckBig className="ep-icone pret-fait__icone" />
          ) : (
            <Clock className="ep-icone pret-fait__icone" />
          )}
          <h2 className="titre-ecran sans-marge">
            {approved ? 'Réservation acceptée' : AWAITING_APPROVAL}
          </h2>
          <p className="corps texte-doux sans-marge">
            {`${periodText(reservation.startOn, reservation.endOn)} · ${reservation.outingPlace}`}
          </p>
        </div>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Pour</dt>
            <dd className="ep-liste__valeur etiquette">{reservation.borrower.displayName}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Matériel</dt>
            <dd className="ep-liste__valeur etiquette">{linesText(reservation.lines)}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">
              {reservation.requestedSites.length > 1 ? 'Sites de retrait' : 'Site de retrait'}
            </dt>
            <dd className="ep-liste__valeur etiquette">{sitesText(reservation.requestedSites)}</dd>
          </div>
        </dl>
        {detail && <p className="corps sans-marge">{detail}</p>}
        {notices.includes('contribution_reminder') && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="corps sans-marge">{CONTRIBUTION_REMINDER}</p>
          </div>
        )}
        {reservation.email && <ApercuEmail title="Email à l'adhérent" email={reservation.email} />}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={finish}
        >
          {member ? 'Voir Mon compte' : 'Terminer'}
        </button>
      </footer>
    </div>
  );
}
