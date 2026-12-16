import type { EquipmentDetail, EquipmentUpdated } from '@app/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheckBig, Hourglass, OctagonX } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { updateEquipment, useModels, useScan } from '../api/queries';
import { Arret, Attente, TitreEquipement } from '../anomalie/commun';
import { NBSP } from '../controle/texte';
import { Champ } from '../sortie/commun';
import { ChoixModalite } from '../ui/ChoixModalite';
import { EnTete } from '../ui/EnTete';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useRetour } from '../ui/retour';
import { useGardeSaisie } from '../ui/useGardeSaisie';
import { ChampDate } from './ChampDate';
import {
  FIELD_OF_PROBLEM,
  draftOf,
  toUpdateBody,
  type ModifDraft,
  type ModifErrors,
  type ModifField,
} from './modifier';
import { Verdict } from './Verdict';

/** La route de l'écran, depuis la fiche ou le récapitulatif d'une création en quantité. */
export const modifierHref = (code: string) => `/equipement/${code}/modifier`;

/** L'état d'historique posé par le récapitulatif d'une création en quantité. */
export const DEPUIS_LOT = { depuis: 'lot' } as const;

const isFromBatch = (state: unknown) =>
  typeof state === 'object' && state !== null && 'depuis' in state && state.depuis === 'lot';

/**
 * « Modifier l'équipement » sur téléphone (décision du 16/12 ; INV-03, manque relevé depuis la PR
 * #45), avec equipment.write : nom interne, n° de série, modèle, dates de fabrication, d'achat et
 * de mise en service avec leur précision (RM-32), modalité d'emprunt de l'équipement (vide : comme
 * le modèle). Le site et l'emplacement passent par « Déplacer » (OPS-10). Seuls les champs changés
 * partent ; l'API écrit chaque changement au journal, avant et après, et applique RM-34 : si une
 * fin de vie disparaît, l'équipement passe « À contrôler », jamais « Autorisé ». L'écran affiche
 * ensuite le verdict que l'API renvoie. Sans maquette : le formulaire suit « Nouvel équipement »
 * (EquipementNouveauMobile) ([HYPOTHÈSE H216]).
 */
export function ModifierScreen() {
  const { code = '' } = useParams();
  const scan = useScan(code);
  const back = useRetour();
  const [result, setResult] = useState<EquipmentUpdated>();
  if (result) return <EquipementModifie result={result} />;
  const header = <EnTete title="Modifier l'équipement" onBack={back} />;
  const data = scan.data;
  if (!data) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <Attente error={scan.error}>Chargement de l&apos;équipement…</Attente>
        </main>
      </div>
    );
  }
  if (!data.actions.includes('edit')) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <TitreEquipement code={data.equipment.code} modelName={data.equipment.modelName} />
          <Arret title="Modification impossible">
            {`Votre profil ne permet pas de modifier ${data.equipment.code}, ou il est rebuté.`}
          </Arret>
        </main>
      </div>
    );
  }
  return (
    <Formulaire
      key={`${data.equipment.id}-${String(data.equipment.version)}`}
      equipment={data.equipment}
      onDone={setResult}
    />
  );
}

function Formulaire({
  equipment,
  onDone,
}: {
  equipment: EquipmentDetail;
  onDone: (result: EquipmentUpdated) => void;
}) {
  const queryClient = useQueryClient();
  const id = useId();
  const leave = useRetour();
  // Un modèle du même type, hors ensembles ([HYPOTHÈSE H216]) ; le modèle actuel reste choisi.
  const models = (useModels().data ?? []).filter(
    (m) => m.id === equipment.modelId || (m.typeId === equipment.typeId && !m.isSet),
  );
  const currentModel = models.find((m) => m.id === equipment.modelId);
  const [draft, setDraft] = useState<ModifDraft>(() => draftOf(equipment));
  const [errors, setErrors] = useState<ModifErrors>({});
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);

  const changed = 'body' in toUpdateBody(equipment, draft);
  const dirty = changed || JSON.stringify(draft) !== JSON.stringify(draftOf(equipment));
  const garde = useGardeSaisie(dirty, () => {
    setQuitOpen(true);
  });

  const set = <K extends ModifField>(key: K, value: ModifDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setNotice(undefined);
  };
  const field = (key: ModifField) => `${id}-${key}`;
  const described = (key: ModifField, help: boolean) =>
    errors[key] || help ? { 'aria-describedby': `${field(key)}-aide` } : {};

  const submit = async () => {
    const out = toUpdateBody(equipment, draft);
    if ('errors' in out) {
      setErrors(out.errors);
      return;
    }
    if ('unchanged' in out) {
      setNotice("Rien n'a changé.");
      return;
    }
    setErrors({});
    const serialized = JSON.stringify(out.body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      const done = await updateEquipment(equipment.id, out.body, attempt.current.key);
      // La fiche, l'inventaire, l'historique et l'accueil ont changé.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onDone(done);
    } catch (error) {
      const target = error instanceof ApiError ? FIELD_OF_PROBLEM[error.code] : undefined;
      if (target && error instanceof ApiError) {
        setErrors({ [target]: `${error.message}.` });
      } else {
        setFailure(
          error instanceof ApiError
            ? `${error.message}.`
            : "La fiche n'a pas pu être enregistrée. Vérifiez la connexion, puis enregistrez de nouveau.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="ecran">
      <EnTete
        title="Modifier l'équipement"
        onBack={() => {
          if (dirty) setQuitOpen(true);
          else leave();
        }}
      />
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        <Champ
          id={field('internalName')}
          label="Nom interne (facultatif)"
          help="Un nom que le club lui donne ; l'identifiant ne change jamais."
        >
          <div className="ep-champ__boite">
            <input
              id={field('internalName')}
              type="text"
              autoComplete="off"
              maxLength={80}
              value={draft.internalName}
              {...described('internalName', true)}
              onChange={(e) => {
                set('internalName', e.target.value);
              }}
            />
          </div>
        </Champ>
        <Champ
          id={field('modelId')}
          label="Modèle"
          error={errors.modelId}
          help={`Un autre modèle du type ${equipment.typeName}${NBSP}: type, notice et durées de vie viennent du modèle.`}
        >
          <div className="ep-champ__boite">
            <select
              id={field('modelId')}
              className="corps"
              value={draft.modelId}
              disabled={currentModel?.isSet === true}
              {...described('modelId', true)}
              onChange={(e) => {
                set('modelId', e.target.value);
              }}
            >
              {models.length === 0 && (
                <option value={equipment.modelId}>{equipment.modelName}</option>
              )}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.name} · ${m.manufacturerName}`}
                </option>
              ))}
            </select>
          </div>
        </Champ>
        <Champ
          id={field('serial')}
          label="N° de série"
          error={errors.serial}
          {...(equipment.serialMissingReason === 'to_enter' ? { help: 'À saisir.' } : {})}
        >
          <div className="ep-champ__boite">
            <input
              id={field('serial')}
              type="text"
              autoComplete="off"
              value={draft.serial}
              disabled={draft.serialNotProvided}
              {...described('serial', equipment.serialMissingReason === 'to_enter')}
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
              setErrors((errs) => ({ ...errs, serial: undefined }));
            }}
          />
          Non fourni par le fabricant
        </label>
        <ChampDate
          id={field('manufactured')}
          legend="Date de fabrication"
          saisie={draft.manufactured}
          error={errors.manufactured}
          onChange={(next) => {
            set('manufactured', next);
          }}
        />
        <ChampDate
          id={field('firstUsed')}
          legend="Date de mise en service"
          saisie={draft.firstUsed}
          error={errors.firstUsed}
          {...(equipment.firstUseStatus === 'never_used'
            ? { help: 'Vide : au premier prêt.' }
            : {})}
          onChange={(next) => {
            set('firstUsed', next);
          }}
        />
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
        <ChoixModalite
          id={field('loanMode')}
          value={draft.loanMode}
          modelMode={
            draft.modelId === equipment.modelId
              ? equipment.modelLoanMode
              : models.find((m) => m.id === draft.modelId)?.loanMode
          }
          onChange={(mode) => {
            set('loanMode', mode);
          }}
        />
        <p className="legende texte-doux sans-marge">
          {`Site et emplacement${NBSP}: « Déplacer », depuis la fiche.`}
        </p>
        {notice && (
          <div className="ep-message ep-message--info" role="status">
            <p className="corps sans-marge">{notice}</p>
          </div>
        )}
        {failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              Modification impossible
            </p>
            <p className="corps sans-marge">{failure}</p>
          </div>
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={pending}
          onClick={() => void submit()}
        >
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </footer>
      {quitOpen && (
        <QuitterSaisie
          title="Quitter la modification ?"
          stayLabel="Continuer la modification"
          leaveLabel="Quitter sans enregistrer"
          onStay={() => {
            setQuitOpen(false);
            garde.stay();
          }}
          onLeave={() => {
            setQuitOpen(false);
            garde.leave(leave);
          }}
        >
          Les changements ne seront pas enregistrés.
        </QuitterSaisie>
      )}
    </div>
  );
}

/**
 * La confirmation : le verdict que l'API renvoie et, si une fin de vie a été levée (RM-34),
 * l'événement qu'elle a écrit, son motif et sa phrase.
 */
function EquipementModifie({ result }: { result: EquipmentUpdated }) {
  const navigate = useNavigate();
  const back = useRetour();
  // Ouvert depuis le récapitulatif d'une création en quantité : on y revient, unité suivante.
  const fromBatch = isFromBatch(useLocation().state);
  const { equipment } = result;
  const lifted = result.events.find((e) => e.eventType === 'end_of_life_recalculated');
  return (
    <div className="ecran">
      <EnTete title="Équipement modifié" onBack={back} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`${equipment.code} est modifié`}</h2>
          <p className="corps texte-doux sans-marge">
            {equipment.internalName ?? equipment.modelName}
          </p>
        </div>
        {lifted && (
          <div className="ep-message ep-message--attente" role="status">
            <p className="ep-message__titre corps-fort sans-marge">
              <Hourglass className="ep-icone" />
              {lifted.reason ?? 'Date limite recalculée'}
            </p>
            {lifted.summary && <p className="corps sans-marge">{lifted.summary}</p>}
          </div>
        )}
        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
      </main>
      <footer className="ecran__pied">
        {fromBatch && (
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={back}
          >
            Revenir aux équipements créés
          </button>
        )}
        <button
          type="button"
          className={`ep-bouton ep-bouton--pleine ${fromBatch ? 'corps-fort' : 'ep-bouton--principal bouton'}`}
          onClick={() => void navigate(`/fiche/${equipment.code}`, { replace: true })}
        >
          Voir la fiche
        </button>
      </footer>
    </div>
  );
}
