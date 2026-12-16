import type { EquipmentBatchCreated, EquipmentCreated } from '@app/contracts';
import { CREATION_QUANTITY_MAX } from '@app/domain';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, OctagonX, Plus, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import {
  createEquipment,
  createEquipmentBatch,
  useEquipmentTypes,
  useMe,
  useModels,
  useSites,
} from '../api/queries';
import { NBSP } from '../controle/texte';
import { controleHref } from '../controle/FileControles';
import type { ControleSerie } from '../controle/serie';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { ChoixModalite } from '../ui/ChoixModalite';
import { CarreLieu } from '../ui/Lieu';
import { useGardeSaisie } from '../ui/useGardeSaisie';
import { EquipementCree, UnitesCreees } from './EquipementCree';
import { NouveauModele } from './NouveauModele';
import { localToday } from '../today';
import {
  EMPTY_DRAFT,
  anotherIdentical,
  filterModels,
  formatMonthYear,
  isDirty,
  firstUsedError,
  manufacturedError,
  parseQuantity,
  toCreateBody,
  typeMonthYear,
  type Draft,
  type DraftErrors,
  type DraftField,
} from './saisie';

/** Les refus de l'API qui se disent sous un champ. */
const FIELD_OF_PROBLEM: Readonly<Record<string, DraftField>> = {
  'equipment.serial_duplicate': 'serial',
  'equipment.manufactured_in_future': 'manufactured',
  'equipment.first_use_in_future': 'firstUsedOn',
  'equipment.purchased_in_future': 'purchasedOn',
  'equipment.location_not_in_site': 'locationId',
  'equipment.quantity_invalid': 'quantity',
};

/**
 * Une création en quantité se garde dans l'entrée d'historique : revenu de « Modifier » (le n° de
 * série d'une unité), le récapitulatif est toujours là, avec la saisie pour « Créer un autre ».
 */
interface LotState {
  readonly lot: EquipmentBatchCreated;
  readonly draft: Draft;
}

const lotOf = (state: unknown): LotState | undefined =>
  typeof state === 'object' && state !== null && 'lot' in state && 'draft' in state
    ? (state as LotState)
    : undefined;

/** Un libellé visible, la boîte, puis l'aide ou l'erreur (design system, Champ). */
function Champ({
  id,
  label,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  help?: ReactNode;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
      <label htmlFor={id} className="ep-champ__libelle legende">
        {label}
      </label>
      {children}
      {(error ?? help) && (
        <p id={`${id}-aide`} className="ep-champ__aide legende sans-marge">
          {error ?? help}
        </p>
      )}
    </div>
  );
}

/**
 * INV-03 · Nouvel équipement sur téléphone (ajouté le 03/12), d'après EquipementNouveauMobile puis
 * EquipementCreeMobile, à partir d'un modèle du catalogue. Une quantité, 1 par défaut, jusqu'à 50
 * (décision du 12/12) : au-delà de 1, chaque unité reçoit son code, sans n° de série, saisi ensuite
 * unité par unité depuis le récapitulatif (`UnitesCreees`). Décision du
 * club du 06/12 (remplace « modèles sur ordinateur seulement » du 03/12) : un modèle absent se crée
 * ici, et son type s'il manque (`NouveauModele`). L'API attribue l'identifiant (D-24), refuse un
 * n° de série en double (RM-11) et fixe le statut (RM-26).
 *
 * Quitter une saisie (validé le 02/12) : dès qu'un champ est rempli, Retour, le geste retour du
 * téléphone ou un lien demandent confirmation. La barre du bas reste masquée.
 *
 * Le modèle se cherche par sa désignation, sa marque ou son type ([HYPOTHÈSE H63]) : la liste se
 * filtre pendant la frappe ; sans résultat, l'écran le dit et propose « Nouveau modèle »
 * (décision du club du 06/12).
 *
 * La fabrication se tape au clavier numérique, sans « / » : la barre vient seule après le mois.
 * Son erreur n'est dite qu'en quittant le champ, et seulement pour un mois hors de 1 à 12 ou une
 * date dans le futur ; une saisie inachevée l'est à l'envoi.
 */
export function EquipementNouveau() {
  const navigate = useNavigate();
  const location = useLocation();
  /** Le lot créé, gardé dans l'entrée d'historique une fois la saisie libérée de son garde. */
  const [justCreated, setJustCreated] = useState<LotState>();
  const kept = lotOf(location.state) ?? justCreated;
  const queryClient = useQueryClient();
  const me = useMe().data;
  const canCreate = me?.permissions.includes('equipment.write');
  const canInspect = me?.permissions.includes('inspection.record') ?? false;
  const models = (useModels().data ?? []).filter((m) => !m.isSet);
  const types = useEquipmentTypes().data ?? [];
  const sites = useSites().data ?? [];

  const [draft, setDraft] = useState<Draft>(kept?.draft ?? EMPTY_DRAFT);
  /** La recherche du modèle : elle filtre la liste et n'est pas une saisie à perdre. */
  const [modelQuery, setModelQuery] = useState('');
  const [errors, setErrors] = useState<DraftErrors>({});
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<EquipmentCreated>();
  const [quitOpen, setQuitOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [newModelOpen, setNewModelOpen] = useState(false);
  /** La même création renvoyée garde sa clé ; une autre en tire une nouvelle. */
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);
  const id = useId();

  const model = models.find((m) => m.id === draft.modelId);
  const found = filterModels(models, modelQuery);
  // Le modèle choisi reste dans la liste, même s'il ne répond plus à la recherche.
  const shownModels = model && !found.includes(model) ? [model, ...found] : found;
  const searching = modelQuery.trim() !== '';
  const modelType = types.find((t) => t.id === model?.typeId);
  const inspectionRequired = modelType?.inspectionRequired;
  // [PROPOSITION de Guillaume du 06/12, H118] Comme l'API le marque : un type EPI sans liste.
  const checklistMissing = modelType?.checklistMissing;
  const locations = sites.find((s) => s.id === draft.siteId)?.locations ?? [];

  const leave = useRetour();
  useEffect(() => {
    if (justCreated && !lotOf(location.state)) {
      void navigate(location.pathname, { replace: true, state: justCreated });
    }
  }, [justCreated, location, navigate]);
  const dirty = created === undefined && kept === undefined && isDirty(draft);
  const several = (parseQuantity(draft.quantity) ?? 1) > 1;
  const garde = useGardeSaisie(dirty, () => {
    setQuitOpen(true);
  });

  const clearError = (key: DraftField) => {
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)));
  };
  const set = <K extends DraftField>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    clearError(key);
  };

  const submit = async () => {
    const result = toCreateBody(draft);
    if ('errors' in result) {
      setErrors(result.errors);
      if (result.errors.price) setPurchaseOpen(true);
      return;
    }
    setErrors({});
    const serialized = JSON.stringify(result);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      if ('batch' in result) {
        const lot = await createEquipmentBatch(result.batch, attempt.current.key);
        setJustCreated({ lot, draft });
      } else {
        setCreated(await createEquipment(result.body, attempt.current.key));
      }
      // L'inventaire et l'accueil ont changé.
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (error) {
      const field = error instanceof ApiError ? FIELD_OF_PROBLEM[error.code] : undefined;
      if (field && error instanceof ApiError) {
        setErrors({ [field]: `${error.message}.` });
        if (field === 'purchasedOn') setPurchaseOpen(true);
      } else {
        setFailure(
          error instanceof ApiError
            ? `${error.message}.`
            : "L'équipement n'a pas pu être créé. Vérifiez la connexion, puis réessayez.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  if (kept) {
    return (
      <div className="ecran">
        <EnTete title="Nouvel équipement" onBack={leave} />
        <UnitesCreees
          result={kept.lot}
          canInspect={canInspect}
          onInspect={(codes) => {
            // [HYPOTHÈSE H222] Jamais de contrôle groupé : une file, comme depuis le sac. Elle
            // revient à l'Inventaire ; le retour du téléphone ramène au récapitulatif.
            const [first] = codes;
            if (!first) return;
            const series: ControleSerie = { codes, returnTo: '/inventaire', source: 'selection' };
            void navigate(controleHref(first), { state: { access: 'search', series } });
          }}
          onAnother={() => {
            setDraft(anotherIdentical(kept.draft));
            setJustCreated(undefined);
            attempt.current = undefined;
            void navigate(location.pathname, { replace: true, state: null });
          }}
        />
      </div>
    );
  }

  if (created) {
    return (
      <div className="ecran">
        <EnTete title="Nouvel équipement" onBack={leave} />
        <EquipementCree
          result={created}
          canInspect={canInspect}
          onInspect={() => {
            void navigate(controleHref(created.equipment.code), {
              replace: true,
              state: { access: 'search' },
            });
          }}
          onAnother={() => {
            setDraft(anotherIdentical(draft));
            setCreated(undefined);
            attempt.current = undefined;
          }}
        />
      </div>
    );
  }

  const field = (key: DraftField) => `${id}-${key}`;
  const described = (key: DraftField, help: boolean) =>
    errors[key] || help ? { 'aria-describedby': `${field(key)}-aide` } : {};

  return (
    <div className="ecran">
      <EnTete
        title="Nouvel équipement"
        onBack={() => {
          if (dirty) setQuitOpen(true);
          else leave();
        }}
      />
      {canCreate === false ? (
        <main className="ecran__contenu">
          <div className="ep-message ep-message--neutre" role="status">
            <p className="corps sans-marge">Votre profil ne permet pas de créer un équipement.</p>
          </div>
        </main>
      ) : (
        <>
          <main className="ecran__contenu">
            <Champ
              id={`${id}-recherche-modele`}
              label="Chercher un modèle"
              help={
                <span role="status">
                  {searching && found.length === 0
                    ? `Aucun modèle ne correspond à «${NBSP}${modelQuery.trim()}${NBSP}». Créez-le ci-dessous.`
                    : 'Désignation, marque ou type.'}
                </span>
              }
            >
              <div className="ep-champ__boite">
                <Search className="ep-icone" aria-hidden="true" />
                <input
                  id={`${id}-recherche-modele`}
                  type="search"
                  autoComplete="off"
                  value={modelQuery}
                  aria-describedby={`${id}-recherche-modele-aide`}
                  onChange={(e) => {
                    setModelQuery(e.target.value);
                  }}
                />
              </div>
            </Champ>
            {searching && found.length === 0 && (
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                onClick={() => {
                  setNewModelOpen(true);
                }}
              >
                <Plus className="ep-icone" aria-hidden="true" />
                Nouveau modèle
              </button>
            )}
            <Champ
              id={field('modelId')}
              label="Modèle"
              error={errors.modelId}
              help={
                <>
                  Type, notice et durées de vie viennent du modèle. Modèle absent du catalogue :
                  cherchez-le, puis créez-le.
                </>
              }
            >
              <div className="ep-champ__boite">
                <select
                  id={field('modelId')}
                  className="corps"
                  value={draft.modelId}
                  {...described('modelId', true)}
                  onChange={(e) => {
                    set('modelId', e.target.value);
                  }}
                >
                  <option value="">
                    {!searching
                      ? 'Choisir un modèle'
                      : found.length === 0
                        ? 'Aucun modèle trouvé'
                        : `Choisir parmi ${String(found.length)} modèle${found.length > 1 ? 's' : ''}`}
                  </option>
                  {shownModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {`${m.name} · ${m.manufacturerName}`}
                    </option>
                  ))}
                </select>
              </div>
            </Champ>

            <Champ
              id={field('quantity')}
              label="Quantité"
              error={errors.quantity}
              help={
                several
                  ? 'Chaque unité reçoit son code et son étiquette ; les n° de série se saisissent ensuite.'
                  : `De 1 à ${String(CREATION_QUANTITY_MAX)}`
              }
            >
              <div className="ep-champ__boite">
                <input
                  id={field('quantity')}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.quantity}
                  {...described('quantity', true)}
                  onChange={(e) => {
                    set('quantity', e.target.value);
                    clearError('serial');
                  }}
                />
              </div>
            </Champ>

            {!several && (
              <>
                <Champ id={field('serial')} label="N° de série" error={errors.serial}>
                  <div className="ep-champ__boite">
                    <input
                      id={field('serial')}
                      type="text"
                      autoComplete="off"
                      value={draft.serial}
                      disabled={draft.serialNotProvided}
                      {...described('serial', false)}
                      onChange={(e) => {
                        set('serial', e.target.value);
                      }}
                    />
                  </div>
                </Champ>
                <label className="case-a-cocher corps">
                  <input
                    type="checkbox"
                    checked={draft.serialNotProvided}
                    onChange={(e) => {
                      set('serialNotProvided', e.target.checked);
                      clearError('serial');
                    }}
                  />
                  Non fourni par le fabricant
                </label>
              </>
            )}

            <div className="champs-deux">
              <Champ
                id={field('manufactured')}
                label="Fabrication"
                help="Au mois près"
                error={errors.manufactured}
              >
                <div className="ep-champ__boite">
                  <CalendarDays className="ep-icone" aria-hidden="true" />
                  <input
                    id={field('manufactured')}
                    type="text"
                    inputMode="numeric"
                    placeholder="MM/AAAA"
                    autoComplete="off"
                    value={draft.manufactured}
                    {...described('manufactured', true)}
                    onChange={(e) => {
                      const typed = e.target.value;
                      setDraft((d) => ({
                        ...d,
                        manufactured: typeMonthYear(d.manufactured, typed),
                      }));
                      clearError('manufactured');
                    }}
                    onBlur={(e) => {
                      const typed = e.target.value;
                      const error = manufacturedError(typed, localToday());
                      if (error) setErrors((errs) => ({ ...errs, manufactured: error }));
                      const shown = formatMonthYear(typed);
                      if (shown !== typed) setDraft((d) => ({ ...d, manufactured: shown }));
                    }}
                  />
                </div>
              </Champ>
              <Champ
                id={field('firstUsedOn')}
                label="Mise en service"
                help="Au mois près ; vide : au premier prêt"
                error={errors.firstUsedOn}
              >
                <div className="ep-champ__boite">
                  <CalendarDays className="ep-icone" aria-hidden="true" />
                  <input
                    id={field('firstUsedOn')}
                    type="text"
                    inputMode="numeric"
                    placeholder="MM/AAAA"
                    autoComplete="off"
                    value={draft.firstUsedOn}
                    {...described('firstUsedOn', true)}
                    onChange={(e) => {
                      const typed = e.target.value;
                      setDraft((d) => ({
                        ...d,
                        firstUsedOn: typeMonthYear(d.firstUsedOn, typed),
                      }));
                      clearError('firstUsedOn');
                    }}
                    onBlur={(e) => {
                      const typed = e.target.value;
                      const error = firstUsedError(typed, localToday());
                      if (error) setErrors((errs) => ({ ...errs, firstUsedOn: error }));
                      const shown = formatMonthYear(typed);
                      if (shown !== typed) setDraft((d) => ({ ...d, firstUsedOn: shown }));
                    }}
                  />
                </div>
              </Champ>
            </div>

            <div className="champs-deux">
              <Champ id={field('siteId')} label="Site" error={errors.siteId}>
                <div className="ep-champ__boite">
                  {draft.siteId && (
                    <CarreLieu color={sites.find((s) => s.id === draft.siteId)?.color} />
                  )}
                  <select
                    id={field('siteId')}
                    className="corps"
                    value={draft.siteId}
                    {...described('siteId', false)}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, siteId: e.target.value, locationId: '' }));
                      clearError('siteId');
                    }}
                  >
                    <option value="">Choisir</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </Champ>
              <Champ id={field('locationId')} label="Emplacement" error={errors.locationId}>
                <div className="ep-champ__boite">
                  <select
                    id={field('locationId')}
                    className="corps"
                    value={draft.locationId}
                    {...described('locationId', false)}
                    onChange={(e) => {
                      set('locationId', e.target.value);
                    }}
                  >
                    <option value="">Non précisé</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </Champ>
            </div>

            <ChoixModalite
              id={field('loanMode')}
              value={draft.loanMode}
              modelMode={model?.loanMode}
              onChange={(mode) => {
                set('loanMode', mode);
              }}
            />

            <details
              className="achat"
              open={purchaseOpen}
              onToggle={(e) => {
                setPurchaseOpen(e.currentTarget.open);
              }}
            >
              <summary className="corps-fort">Achat : date et prix (facultatif)</summary>
              <div className="champs-deux">
                <Champ id={field('purchasedOn')} label="Date d'achat" error={errors.purchasedOn}>
                  <div className="ep-champ__boite">
                    <input
                      id={field('purchasedOn')}
                      type="date"
                      value={draft.purchasedOn}
                      {...described('purchasedOn', false)}
                      onChange={(e) => {
                        set('purchasedOn', e.target.value);
                      }}
                    />
                  </div>
                </Champ>
                <Champ id={field('price')} label="Prix d'achat" error={errors.price}>
                  <div className="ep-champ__boite">
                    <input
                      id={field('price')}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={draft.price}
                      {...described('price', false)}
                      onChange={(e) => {
                        set('price', e.target.value);
                      }}
                    />
                    <span aria-hidden="true">€</span>
                  </div>
                </Champ>
              </div>
            </details>

            {failure && (
              <div className="ep-message ep-message--stop" role="alert">
                <p className="ep-message__titre corps-fort sans-marge">
                  <OctagonX className="ep-icone" />
                  Création impossible
                </p>
                <p className="corps sans-marge">{failure}</p>
              </div>
            )}
          </main>
          <footer className="ecran__pied">
            {checklistMissing ? (
              <p className="legende texte-doux sans-marge note-icone">
                <TriangleAlert className="ep-icone" aria-hidden="true" />
                {`L'équipement sera «${NBSP}À compléter${NBSP}»${NBSP}: son type, un EPI, n'a pas de liste de contrôle.`}
              </p>
            ) : (
              inspectionRequired && (
                <p className="legende texte-doux sans-marge note-icone">
                  <TriangleAlert className="ep-icone" aria-hidden="true" />
                  {`L'équipement sera «${NBSP}À contrôler${NBSP}» jusqu'à son contrôle de mise en service.`}
                </p>
              )
            )}
            <button
              type="button"
              className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
              disabled={pending}
              onClick={() => void submit()}
            >
              {several
                ? `Créer les ${String(parseQuantity(draft.quantity) ?? '')} équipements`
                : "Créer l'équipement"}
            </button>
          </footer>
        </>
      )}
      {newModelOpen && (
        <NouveauModele
          initialName={modelQuery}
          onCreated={(created) => {
            set('modelId', created.id);
            setModelQuery('');
            setNewModelOpen(false);
          }}
          onClose={() => {
            setNewModelOpen(false);
          }}
        />
      )}
      {quitOpen && (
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
          L&apos;équipement saisi ne sera pas créé.
        </QuitterSaisie>
      )}
    </div>
  );
}
