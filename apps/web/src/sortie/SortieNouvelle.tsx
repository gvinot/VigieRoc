import type {
  AvailabilityItem,
  Outing,
  OutingCreate,
  ReservationCreate,
  ReservationCreated,
} from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CircleCheckBig,
  Mail,
  MapPin,
  Minus,
  Plus,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { availabilityQuery, createOuting, leadersQuery, reserve, useMe } from '../api/queries';
import { Arret } from '../anomalie/commun';
import { countEquipment, formatDate, formatDateTime, formatTime } from '../format';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { Interrupteur } from '../ui/Interrupteur';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import { SortiePerso } from '../reservation/ReserverScreen';
import { RESERVER_HREF } from '../reservation/texte';
import { CaseOfficielle, Champ, useEnvoi } from './commun';
import {
  APPROVAL_PENDING,
  FILE_SORTIES_HREF,
  FROM_CREATION,
  availabilityText,
  elsewhereText,
  outingLine,
  periodText,
  reservedText,
  sortieHref,
  typeName,
} from './texte';

interface Draft {
  readonly title: string;
  readonly startOn: string;
  readonly endOn: string;
  readonly place: string;
  readonly leaderId: string;
  readonly approved: boolean;
  readonly approvedByName: string;
  readonly approvedOn: string;
}

const EMPTY: Draft = {
  title: '',
  startOn: '',
  endOn: '',
  place: '',
  leaderId: '',
  approved: false,
  approvedByName: '',
  approvedOn: '',
};

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

type Errors = Partial<Record<keyof Draft | 'quantities', string>>;

const lineKey = (siteId: string, typeId: string) => `${siteId}|${typeId}`;

/**
 * OPS-05, OPS-06 · Préparer une sortie officielle (P3), d'après SortieCreer, SortieReserver et
 * SortieReservee. Étape 1 : la sortie et sa validation par le président (RM-19). Étape 2 : des
 * quantités par type et par site ; la disponibilité sur la période vient de l'API, qui déduit les
 * réservations des autres sorties (RM-16, RM-27). « Réserver » enregistre la sortie puis sa
 * réservation, chacune avec sa clé d'idempotence ; l'API signale les manques et range le
 * récapitulatif au responsable de sortie.
 *
 * Quitter la saisie (validé le 02/12) : dès qu'un champ est rempli, Retour, le geste retour ou un
 * lien demandent confirmation ; à l'étape 2, Retour revient à l'étape 1 sans rien perdre.
 *
 * Décision du 08/12 [VALIDÉ le 08/12] : un seul bouton « Nouvelle sortie ». Avec `outing.write`, la
 * case « Sortie officielle » s'affiche ; décochée, ou sans `outing.write`, c'est une sortie perso
 * (P11), qui passe par l'acceptation sauf avec `reservation.write`.
 */
export function SortieNouvelle() {
  const me = useMe().data;
  const [official, setOfficial] = useState(true);
  if (!me) return null;
  // L'adhérent garde son entrée Réserver, inchangée.
  if (me.memberInterface) return <Navigate to={RESERVER_HREF} replace />;
  const showCase = me.permissions.includes('outing.write');
  const caseOfficielle = showCase && <CaseOfficielle checked={official} onChange={setOfficial} />;
  const personal = !showCase || !official;
  // Ni sortie officielle ni sortie perso : « Création impossible ».
  if (personal && me.permissions.includes('reservation.request')) {
    return <SortiePerso officielle={caseOfficielle} />;
  }
  return <SortieOfficielle officielle={caseOfficielle} />;
}

function SortieOfficielle({ officielle }: { officielle: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useMe().data;
  const leaders = useQuery(leadersQuery());
  const [step, setStep] = useState<'sortie' | 'materiel'>('sortie');
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [quantities, setQuantities] = useState<Readonly<Record<string, number>>>({});
  const [siteId, setSiteId] = useState<string>();
  const [quitOpen, setQuitOpen] = useState(false);
  const [result, setResult] = useState<ReservationCreated>();
  const fallback =
    "La sortie n'a pas pu être enregistrée. Vérifiez la connexion, puis recommencez.";
  const outingSend = useEnvoi(createOuting, fallback);
  const reserveSend = useEnvoi(reserve, fallback);
  const availability = useQuery({
    ...availabilityQuery(draft.startOn, draft.endOn),
    enabled: step === 'materiel',
  });

  const dirty =
    result === undefined &&
    (Object.entries(draft).some(([k, v]) => k !== 'approved' && v !== '') ||
      draft.approved ||
      Object.values(quantities).some((q) => q > 0));

  const leave = useRetour();
  const goBack = (g: Garde) => {
    if (step === 'materiel') {
      setStep('sortie');
      g.stay();
    } else if (dirty) setQuitOpen(true);
    else g.leave(leave);
  };
  const garde = useGardeSaisie(dirty, (gesture, g) => {
    if (gesture) goBack(g);
    else setQuitOpen(true);
  });

  const canCreate =
    me?.permissions.includes('outing.write') && me.permissions.includes('reservation.write');

  if (result) return <SortieCreee result={result} />;

  const header = (
    <EnTete
      title="Nouvelle sortie"
      onBack={() => {
        goBack(garde);
      }}
    />
  );
  if (me && !canCreate) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {officielle}
          <Arret title="Création impossible">
            Votre profil ne permet pas de créer une sortie ni de réserver du matériel.
          </Arret>
        </main>
      </div>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    // Mises à jour fonctionnelles : deux saisies avant le rendu suivant ne s'écrasent pas.
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const toMaterial = async () => {
    const next: Errors = {
      ...(draft.title.trim() ? {} : { title: 'Saisissez le nom de la sortie.' }),
      ...(draft.startOn ? {} : { startOn: 'Choisissez le premier jour.' }),
      ...(draft.endOn ? {} : { endOn: 'Choisissez le dernier jour.' }),
      ...(draft.place.trim() ? {} : { place: 'Saisissez le lieu.' }),
      ...(draft.leaderId ? {} : { leaderId: 'Choisissez le responsable de sortie.' }),
      ...(draft.approved && !draft.approvedByName.trim()
        ? { approvedByName: 'Saisissez qui a validé.' }
        : {}),
      ...(draft.approved && !draft.approvedOn ? { approvedOn: 'Choisissez la date.' } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      // La période se vérifie à l'API (phase C) : la disponibilité la refuse si elle est fausse.
      await queryClient.query(availabilityQuery(draft.startOn, draft.endOn));
      setStep('materiel');
    } catch (error) {
      setErrors({
        endOn: error instanceof ApiError ? `${error.message}.` : 'Période non vérifiée.',
      });
    }
  };

  const items = availability.data?.items ?? [];
  const sites = [...new Map(items.map((i) => [i.siteId, i.siteName])).entries()];
  const currentSite = siteId ?? sites[0]?.[0];
  const total = Object.values(quantities).reduce((n, q) => n + q, 0);

  const submit = async () => {
    if (total === 0) {
      setErrors({ quantities: 'Indiquez au moins une quantité.' });
      return;
    }
    const outingBody: OutingCreate = {
      title: draft.title.trim(),
      startOn: draft.startOn as OutingCreate['startOn'],
      endOn: draft.endOn as OutingCreate['endOn'],
      place: draft.place.trim(),
      leaderBorrowerId: draft.leaderId,
      ...(draft.approved
        ? {
            approval: {
              approvedByName: draft.approvedByName.trim(),
              approvedOn: draft.approvedOn as OutingCreate['startOn'],
            },
          }
        : {}),
    };
    const created = await outingSend.submit(outingBody);
    if (!created) return;
    const lines: ReservationCreate['lines'] = items
      .map((i) => ({
        typeId: i.typeId,
        siteId: i.siteId,
        quantity: quantities[lineKey(i.siteId, i.typeId)] ?? 0,
      }))
      .filter((l) => l.quantity > 0);
    const reserved = await reserveSend.submit({ outingId: created.outing.id, lines });
    if (reserved) setResult(reserved);
  };

  const quit = quitOpen && (
    <QuitterSaisie
      title="Quitter la saisie ?"
      stayLabel="Continuer la saisie"
      leaveLabel="Quitter sans créer"
      onStay={() => {
        setQuitOpen(false);
        garde.stay();
      }}
      onLeave={() => {
        setQuitOpen(false);
        garde.leave(leave);
      }}
    >
      La sortie et ses quantités ne seront pas enregistrées.
    </QuitterSaisie>
  );

  if (step === 'sortie') {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          {officielle}
          <EtapeSortie
            draft={draft}
            errors={errors}
            leaders={leaders.data?.items ?? []}
            set={set}
          />
        </main>
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void toMaterial()}
          >
            Continuer : réserver le matériel
          </button>
        </footer>
        {quit}
      </div>
    );
  }

  const leader = leaders.data?.items.find((b) => b.id === draft.leaderId);
  const failure = outingSend.failure ?? reserveSend.failure;
  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <p className="surtitre capitales texte-doux sans-marge">Étape 2 sur 2 · Le matériel</p>
        <div>
          <h2 className="titre-ecran sans-marge">{draft.title.trim()}</h2>
          <p className="legende texte-doux sans-marge">
            {outingLine({
              startOn: draft.startOn as Outing['startOn'],
              endOn: draft.endOn as Outing['endOn'],
              leader: {
                id: draft.leaderId,
                displayName: leader ? `${leader.firstName.charAt(0)}. ${leader.lastName}` : '',
                hasEmail: false,
              },
            })}
          </p>
        </div>
        {availability.error ? (
          <Arret title="Disponibilité non chargée">
            {availability.error instanceof ApiError
              ? `${availability.error.message}.`
              : 'Réessayez dans un instant.'}
          </Arret>
        ) : !availability.data ? (
          <p className="corps texte-doux sans-marge" role="status">
            Calcul de la disponibilité…
          </p>
        ) : (
          <EtapeMateriel
            items={items}
            sites={sites}
            siteId={currentSite}
            quantities={quantities}
            onSite={setSiteId}
            onStep={(item, step) => {
              const key = lineKey(item.siteId, item.typeId);
              setQuantities((q) => ({ ...q, [key]: Math.max(0, (q[key] ?? 0) + step) }));
              setErrors({});
            }}
          />
        )}
      </main>
      <footer className="ecran__pied">
        {(errors.quantities ?? failure) && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{errors.quantities ?? failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={outingSend.pending || reserveSend.pending || !availability.data}
          onClick={() => void submit()}
        >
          {`Réserver ${countEquipment(total)}`}
        </button>
      </footer>
      {quit}
    </div>
  );
}

/** Étape 1 (maquette SortieCreer) : la sortie, son responsable, sa validation. */
function EtapeSortie({
  draft,
  errors,
  leaders,
  set,
}: {
  draft: Draft;
  errors: Errors;
  leaders: readonly { id: string; firstName: string; lastName: string }[];
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
}) {
  const base = useId();
  const id = (key: keyof Draft) => `${base}-${key}`;
  const described = (key: keyof Draft) =>
    errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id(key)}-aide` } : {};
  const text = (key: 'title' | 'place' | 'approvedByName') => ({
    id: id(key),
    type: 'text',
    autoComplete: 'off',
    value: draft[key],
    ...described(key),
    onChange: (e: { target: { value: string } }) => {
      set(key, e.target.value);
    },
  });
  const date = (key: 'startOn' | 'endOn' | 'approvedOn') => ({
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
      <p className="surtitre capitales texte-doux sans-marge">Étape 1 sur 2 · La sortie</p>
      {/* Audit du club du 12/12 : « Nom de la sortie », avec un exemple, pour qu'on n'y tape pas
          son propre nom. */}
      <Champ
        id={id('title')}
        label="Nom de la sortie"
        help={`Par exemple${COLON} Falaise de Saint-Jouin`}
        error={errors.title}
      >
        <div className="ep-champ__boite">
          <input {...text('title')} aria-describedby={`${id('title')}-aide`} />
        </div>
      </Champ>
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
      <Champ id={id('place')} label="Lieu" error={errors.place}>
        <div className="ep-champ__boite">
          <MapPin className="ep-icone" aria-hidden="true" />
          <input {...text('place')} />
        </div>
      </Champ>
      <Champ id={id('leaderId')} label="Responsable de sortie" error={errors.leaderId}>
        <div className="ep-champ__boite">
          <UserRound className="ep-icone" aria-hidden="true" />
          <select
            id={id('leaderId')}
            className="corps"
            value={draft.leaderId}
            {...described('leaderId')}
            onChange={(e) => {
              set('leaderId', e.target.value);
            }}
          >
            <option value="">Choisir le responsable</option>
            {leaders.map((b) => (
              <option key={b.id} value={b.id}>
                {`${b.firstName} ${b.lastName}`}
              </option>
            ))}
          </select>
        </div>
      </Champ>
      <div className="sortie-validation">
        <Interrupteur
          title="Validée par le président"
          help="Une sortie officielle doit être validée pour recevoir du matériel."
          checked={draft.approved}
          onChange={(checked) => {
            set('approved', checked);
          }}
        />
        {draft.approved && (
          <div className="champs-deux">
            <Champ id={id('approvedByName')} label="Par" error={errors.approvedByName}>
              <div className="ep-champ__boite">
                <input {...text('approvedByName')} />
              </div>
            </Champ>
            <Champ id={id('approvedOn')} label="Le" error={errors.approvedOn}>
              <div className="ep-champ__boite">
                <input {...date('approvedOn')} />
              </div>
            </Champ>
          </div>
        )}
      </div>
    </>
  );
}

/**
 * Étape 2 (maquette SortieReserver) : un site à la fois, un compteur par type. Le compteur ne
 * bloque pas au-delà de la disponibilité : la carte signale le manque (design system, Compteur).
 */
function EtapeMateriel({
  items,
  sites,
  siteId,
  quantities,
  onSite,
  onStep,
}: {
  items: readonly AvailabilityItem[];
  sites: readonly [string, string][];
  siteId: string | undefined;
  quantities: Readonly<Record<string, number>>;
  onSite: (siteId: string) => void;
  onStep: (item: AvailabilityItem, step: 1 | -1) => void;
}) {
  const shown = items.filter((i) => i.siteId === siteId);
  const notes = shown.flatMap((i) => {
    const q = quantities[lineKey(i.siteId, i.typeId)] ?? 0;
    if (q <= i.available) return [];
    const text = elsewhereText(
      i.typeName,
      items
        .filter((o) => o.typeId === i.typeId && o.siteId !== i.siteId && o.available > 0)
        .map((o) => ({ siteName: o.siteName, available: o.available })),
    );
    return text ? [text] : [];
  });

  return (
    <>
      {sites.length > 1 && (
        // Une puce par site, son nom sur une ligne ; la rangée défile si elle ne tient pas
        // (demande du club du 06/12 : « Gonneville-la-Mallet » passait sur trois lignes).
        <div className="ep-puces ep-puces--defilement sortie-sites" role="group" aria-label="Site">
          {sites.map(([id, name]) => (
            <button
              key={id}
              type="button"
              className="ep-puce"
              aria-pressed={id === siteId}
              onClick={() => {
                onSite(id);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <ul className="liste-lignes" aria-label="Quantités à réserver">
        {shown.map((item) => {
          const q = quantities[lineKey(item.siteId, item.typeId)] ?? 0;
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
      {notes.map((n) => (
        <p key={n} className="legende texte-doux sans-marge">
          {n}
        </p>
      ))}
    </>
  );
}

/** OPS-05 · Sortie créée, matériel réservé (maquette SortieReservee). */
function SortieCreee({ result }: { result: ReservationCreated }) {
  const navigate = useNavigate();
  // La sortie existe : revenir mène à la file des sorties, comme « Terminer », jamais à une
  // saisie vide ni à l'écran d'avant la saisie (défaut signalé le 06/12, H123).
  const finish = () => void navigate(FILE_SORTIES_HREF, { replace: true });
  const { outing, email } = result;
  const createdAt = outing.createdAt;
  return (
    <div className="ecran">
      <EnTete title="Sortie créée" onBack={finish} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`${outing.title}, matériel réservé`}</h2>
          <p className="corps texte-doux sans-marge">{periodText(outing.startOn, outing.endOn)}</p>
        </div>
        <dl className="ep-liste">
          {outing.reservations.map((line) => (
            <div key={`${line.siteId}|${line.typeId}`} className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">
                {typeName(line.typeName, line.quantity)}
              </dt>
              <dd className="ep-liste__valeur etiquette">{reservedText(line)}</dd>
            </div>
          ))}
        </dl>
        <p className="legende sans-marge trace-ligne">
          <Mail className="ep-icone" />
          <span>
            {email
              ? `Récapitulatif envoyé à ${outing.leader.displayName} par email`
              : `Pas d'email connu pour ${outing.leader.displayName}${COLON} pas de récapitulatif`}
          </span>
        </p>
        {outing.createdBy && createdAt && (
          <p className="legende sans-marge trace-ligne">
            <UserRound className="ep-icone" />
            <span>
              <strong>{outing.createdBy.displayName}</strong>
              {` · sortie créée le ${formatDateTime(createdAt)} à ${formatTime(createdAt)}`}
            </span>
          </p>
        )}
        <p className="legende texte-doux sans-marge">
          {outing.approval
            ? `Validée par ${outing.approval.approvedByName}, président, le ${formatDate(outing.approval.approvedOn)}`
            : `${APPROVAL_PENDING}${COLON} la remise du matériel attend la validation du président.`}
        </p>
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() =>
            void navigate(sortieHref(outing.id), { replace: true, state: FROM_CREATION })
          }
        >
          Voir la sortie
        </button>
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={finish}>
          Terminer
        </button>
      </footer>
    </div>
  );
}
