import type { EquipmentTypeCreate, Model, ModelCreate } from '@app/contracts';
import type { LoanMode } from '@app/domain';
import { useQueryClient } from '@tanstack/react-query';
import { Info, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { ApiError } from '../api/client';
import {
  createEquipmentType,
  createModel,
  useCategories,
  useEquipmentTypes,
  useInspectionTemplates,
} from '../api/queries';
import { NBSP } from '../controle/texte';
import { ChampsDureeDeVie } from '../fiche/ChampsDureeDeVie';
import {
  EMPTY_LIFESPAN,
  lifespanBody,
  withoutErrors,
  type LifespanErrors,
} from '../fiche/dureeDeVie';
import { LOAN_MODE_LABELS } from '../labels';
import { Champ, useEnvoi } from '../sortie/commun';
import { Feuille } from '../ui/Feuille';

/** Demande du 07/12 : ce que dit le bouton i de « Marge avant une sortie (jours) ». */
const MARGIN_HELP = `Nombre de jours à laisser entre le retour prévu d'un emprunt et le début d'une sortie qui a réservé ce matériel. Vide${NBSP}: la marge du club.`;

/** Les refus de l'API qui se disent sous un champ. */
const MODEL_FIELD_OF_PROBLEM: Readonly<Record<string, ModelField>> = {
  'model.duplicate': 'reference',
};
const TYPE_FIELD_OF_PROBLEM: Readonly<Record<string, TypeField>> = {
  'type.code_invalid': 'code',
  'type.code_duplicate': 'code',
};

type ModelField = 'manufacturerName' | 'reference' | 'name' | 'typeId' | 'margin';
type TypeField = 'name' | 'categoryId' | 'code' | 'isPpe' | 'loanMode';

const errorText = (error: unknown) => (error instanceof ApiError ? `${error.message}.` : undefined);

/**
 * INV-03 · Créer un modèle sur téléphone (décision du club du 06/12, qui remplace « modèles sur
 * ordinateur seulement » du 03/12) : fabricant, référence, nom et type ; la marge avant une sortie
 * propre au modèle, vide par défaut (la marge du club). Si le type manque, « Nouveau type » le crée
 * dans la même feuille, puis revient au modèle avec ce type choisi. L'API vérifie tout : le code
 * du type (D-24), le doublon de modèle ([HYPOTHÈSE H116], H117).
 */
export function NouveauModele({
  initialName,
  onCreated,
  onClose,
}: {
  initialName: string;
  onCreated: (model: Model) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const types = useEquipmentTypes().data ?? [];
  const [step, setStep] = useState<'modele' | 'type'>('modele');
  const [draft, setDraft] = useState({
    manufacturerName: '',
    reference: '',
    name: initialName.trim(),
    typeId: '',
    margin: '',
  });
  const [errors, setErrors] = useState<Partial<Record<ModelField, string>>>({});
  // L'explication de la marge est repliée à l'ouverture, comme la consigne du verdict.
  const [marginHelp, setMarginHelp] = useState(false);
  const envoi = useEnvoi(
    createModel,
    "Le modèle n'a pas pu être créé. Vérifiez la connexion, puis réessayez.",
  );
  const base = useId();
  const id = (key: ModelField) => `${base}-${key}`;
  const described = (key: ModelField) =>
    errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id(key)}-aide` } : {};
  const set = (key: ModelField, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  if (step === 'type') {
    return (
      <NouveauType
        onCreated={(typeId) => {
          set('typeId', typeId);
          setStep('modele');
        }}
        onBack={() => {
          setStep('modele');
        }}
        onClose={onClose}
      />
    );
  }

  const send = async () => {
    const margin = draft.margin.trim();
    const days = margin === '' ? undefined : Number(margin);
    const next: Partial<Record<ModelField, string>> = {
      ...(draft.manufacturerName.trim() ? {} : { manufacturerName: 'Saisissez le fabricant.' }),
      ...(draft.reference.trim() ? {} : { reference: 'Saisissez la référence.' }),
      ...(draft.name.trim() ? {} : { name: 'Saisissez le nom du modèle.' }),
      ...(draft.typeId ? {} : { typeId: 'Choisissez le type, ou créez-le.' }),
      ...(days === undefined || (Number.isInteger(days) && days >= 0 && days <= 365)
        ? {}
        : { margin: 'Un nombre de jours, de 0 à 365, ou rien pour la marge du club.' }),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    const body: ModelCreate = {
      manufacturerName: draft.manufacturerName.trim(),
      reference: draft.reference.trim(),
      name: draft.name.trim(),
      typeId: draft.typeId,
      ...(days === undefined ? {} : { outingMarginDays: days }),
    };
    const result = await envoi.submit(body, (error) => {
      const field = error instanceof ApiError ? MODEL_FIELD_OF_PROBLEM[error.code] : undefined;
      if (!field) return false;
      setErrors({ [field]: errorText(error) });
      return true;
    });
    if (!result) return;
    await queryClient.invalidateQueries({ queryKey: ['models'] });
    onCreated(result.model);
  };

  return (
    <Feuille label="Nouveau modèle" onClose={onClose}>
      <h2 className="titre-section sans-marge">Nouveau modèle</h2>
      <div className="feuille__defilement">
        <div className="feuille__section">
          <Champ id={id('manufacturerName')} label="Fabricant" error={errors.manufacturerName}>
            <div className="ep-champ__boite">
              <input
                id={id('manufacturerName')}
                type="text"
                autoComplete="off"
                value={draft.manufacturerName}
                {...described('manufacturerName')}
                onChange={(e) => {
                  set('manufacturerName', e.target.value);
                }}
              />
            </div>
          </Champ>
          <Champ id={id('reference')} label="Référence" error={errors.reference}>
            <div className="ep-champ__boite">
              <input
                id={id('reference')}
                type="text"
                autoComplete="off"
                value={draft.reference}
                {...described('reference')}
                onChange={(e) => {
                  set('reference', e.target.value);
                }}
              />
            </div>
          </Champ>
          <Champ id={id('name')} label="Nom" error={errors.name}>
            <div className="ep-champ__boite">
              <input
                id={id('name')}
                type="text"
                autoComplete="off"
                value={draft.name}
                {...described('name')}
                onChange={(e) => {
                  set('name', e.target.value);
                }}
              />
            </div>
          </Champ>
          <Champ
            id={id('typeId')}
            label="Type"
            error={errors.typeId}
            help="Type absent de la liste : créez-le."
          >
            <div className="ep-champ__boite">
              <select
                id={id('typeId')}
                className="corps"
                value={draft.typeId}
                aria-describedby={`${id('typeId')}-aide`}
                {...(errors.typeId ? { 'aria-invalid': true } : {})}
                onChange={(e) => {
                  set('typeId', e.target.value);
                }}
              >
                <option value="">Choisir un type</option>
                {[...types]
                  .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {`${t.name} · ${t.code}`}
                    </option>
                  ))}
              </select>
            </div>
          </Champ>
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            onClick={() => {
              setStep('type');
            }}
          >
            <Plus className="ep-icone" aria-hidden="true" />
            Nouveau type
          </button>
          <div className={`ep-champ${errors.margin ? ' ep-champ--erreur' : ''}`}>
            <div className="champ__tete">
              <label htmlFor={id('margin')} className="ep-champ__libelle legende">
                Marge avant une sortie (jours)
              </label>
              {/* Demande du 07/12 : le bouton i du composant Verdict explique la marge. */}
              <button
                type="button"
                className="ep-verdict__info champ__info"
                aria-expanded={marginHelp}
                aria-controls={`${id('margin')}-explication`}
                aria-label={
                  marginHelp
                    ? 'Masquer l’explication de la marge avant une sortie'
                    : 'Afficher l’explication de la marge avant une sortie'
                }
                onClick={() => {
                  setMarginHelp(!marginHelp);
                }}
              >
                <span className="ep-verdict__info-cercle">
                  <Info className="ep-icone" />
                </span>
              </button>
            </div>
            <p id={`${id('margin')}-explication`} className="corps sans-marge" hidden={!marginHelp}>
              {MARGIN_HELP}
            </p>
            <div className="ep-champ__boite">
              <input
                id={id('margin')}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={draft.margin}
                aria-describedby={`${id('margin')}-aide`}
                {...(errors.margin ? { 'aria-invalid': true } : {})}
                onChange={(e) => {
                  set('margin', e.target.value);
                }}
              />
            </div>
            <p id={`${id('margin')}-aide`} className="ep-champ__aide legende sans-marge">
              {errors.margin ?? `Facultative. Vide${NBSP}: la marge du club.`}
            </p>
          </div>
          {envoi.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{envoi.failure}</p>
            </div>
          )}
        </div>
      </div>
      <button
        type="button"
        className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
        disabled={envoi.pending}
        onClick={() => void send()}
      >
        Créer le modèle
      </button>
    </Feuille>
  );
}

/**
 * Un type absent (décision du club du 06/12) : nom, catégorie, code de 3 lettres choisi (D-24),
 * EPI oui ou non (obligatoire), modalité d'emprunt (RM-17) et liste de contrôle parmi les
 * existantes. [PROPOSITION de Guillaume, H118] Un EPI sans liste : ses équipements sont
 * « À compléter » jusqu'à ce qu'une liste lui soit donnée. [VALIDÉ le 16/12, Q99] Un EPI reçoit
 * aussi sa durée de vie, comme « Donner une durée de vie » sur la fiche ; [HYPOTHÈSE H221]
 * facultative, ses équipements restent alors « Non autorisé », date limite inconnue.
 */
function NouveauType({
  onCreated,
  onBack,
  onClose,
}: {
  onCreated: (typeId: string) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const categories = useCategories().data ?? [];
  const templates = useInspectionTemplates().data ?? [];
  const references = (useEquipmentTypes().data ?? []).filter(
    (t) => t.referenceLifespan !== undefined,
  );
  const [lifespan, setLifespan] = useState(EMPTY_LIFESPAN);
  const [lifespanErrors, setLifespanErrors] = useState<LifespanErrors>({});
  const [draft, setDraft] = useState({
    name: '',
    categoryId: '',
    code: '',
    isPpe: undefined as boolean | undefined,
    loanMode: '' as LoanMode | '',
    templateId: '',
  });
  const [errors, setErrors] = useState<Partial<Record<TypeField, string>>>({});
  const envoi = useEnvoi(
    createEquipmentType,
    "Le type n'a pas pu être créé. Vérifiez la connexion, puis réessayez.",
  );
  const base = useId();
  const id = (key: TypeField | 'templateId') => `${base}-${key}`;
  const described = (key: TypeField, help = false) =>
    errors[key] || help
      ? {
          ...(errors[key] ? { 'aria-invalid': true } : {}),
          'aria-describedby': `${id(key)}-aide`,
        }
      : {};
  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const send = async () => {
    const next: Partial<Record<TypeField, string>> = {
      ...(draft.name.trim() ? {} : { name: 'Saisissez le nom du type.' }),
      ...(draft.categoryId ? {} : { categoryId: 'Choisissez la catégorie.' }),
      ...(draft.code.trim() ? {} : { code: 'Saisissez le code de 3 lettres.' }),
      ...(draft.isPpe === undefined ? { isPpe: 'Dites si le type est un EPI.' } : {}),
    };
    setErrors(next);
    // Un type qui n'est pas un EPI n'a pas de durée de vie à donner (Q42).
    const life = draft.isPpe ? lifespanBody(lifespan, true) : { body: undefined };
    setLifespanErrors('errors' in life ? life.errors : {});
    if (Object.values(next).some(Boolean) || draft.isPpe === undefined || 'errors' in life) return;
    const body: EquipmentTypeCreate = {
      name: draft.name.trim(),
      categoryId: draft.categoryId,
      code: draft.code.trim(),
      isPpe: draft.isPpe,
      // [PROPOSITION du 07/12, à valider] Facultative : la valeur par défaut des modèles et des
      // équipements du type.
      ...(draft.loanMode ? { loanMode: draft.loanMode } : {}),
      ...(draft.templateId ? { inspectionTemplateId: draft.templateId } : {}),
      ...(life.body ? { lifespan: life.body } : {}),
    };
    const result = await envoi.submit(body, (error) => {
      const field = error instanceof ApiError ? TYPE_FIELD_OF_PROBLEM[error.code] : undefined;
      if (!field) return false;
      setErrors({ [field]: errorText(error) });
      return true;
    });
    if (!result) return;
    await queryClient.invalidateQueries({ queryKey: ['equipment-types'] });
    onCreated(result.type.id);
  };

  return (
    <Feuille label="Nouveau type" onClose={onClose}>
      <h2 className="titre-section sans-marge">Nouveau type</h2>
      <div className="feuille__defilement">
        <div className="feuille__section">
          <Champ id={id('name')} label="Nom" error={errors.name}>
            <div className="ep-champ__boite">
              <input
                id={id('name')}
                type="text"
                autoComplete="off"
                value={draft.name}
                {...described('name')}
                onChange={(e) => {
                  set('name', e.target.value);
                }}
              />
            </div>
          </Champ>
          <Champ id={id('categoryId')} label="Catégorie" error={errors.categoryId}>
            <div className="ep-champ__boite">
              <select
                id={id('categoryId')}
                className="corps"
                value={draft.categoryId}
                {...described('categoryId')}
                onChange={(e) => {
                  set('categoryId', e.target.value);
                }}
              >
                <option value="">Choisir une catégorie</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </Champ>
          <Champ
            id={id('code')}
            label="Code"
            error={errors.code}
            help={`3 lettres, uniques : le début des identifiants («${NBSP}BAU-00042${NBSP}»). Il ne change plus ensuite.`}
          >
            <div className="ep-champ__boite">
              <input
                id={id('code')}
                type="text"
                className="code"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={3}
                value={draft.code}
                {...described('code', true)}
                onChange={(e) => {
                  set('code', e.target.value.toUpperCase());
                }}
              />
            </div>
          </Champ>
          <fieldset
            className={`ep-champ champ-groupe${errors.isPpe ? ' ep-champ--erreur' : ''}`}
            {...(errors.isPpe ? { 'aria-describedby': `${id('isPpe')}-aide` } : {})}
          >
            <legend className="ep-champ__libelle legende">EPI</legend>
            <div className="ep-selecteur">
              {[
                [true, 'Oui'],
                [false, 'Non'],
              ].map(([value, label]) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={draft.isPpe === value}
                  onClick={() => {
                    set('isPpe', value as boolean);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {errors.isPpe && (
              <p id={`${id('isPpe')}-aide`} className="ep-champ__aide legende sans-marge">
                {errors.isPpe}
              </p>
            )}
          </fieldset>
          <Champ
            id={id('loanMode')}
            label="Modalité d'emprunt (facultatif)"
            help={`La valeur par défaut des modèles et des équipements du type, qui peuvent en choisir une autre. Sans modalité${NBSP}: non empruntable.`}
            error={errors.loanMode}
          >
            <div className="ep-champ__boite">
              <select
                id={id('loanMode')}
                className="corps"
                value={draft.loanMode}
                {...described('loanMode', true)}
                onChange={(e) => {
                  set('loanMode', e.target.value as LoanMode | '');
                }}
              >
                <option value="">Aucune</option>
                {(Object.keys(LOAN_MODE_LABELS) as LoanMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {LOAN_MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            </div>
          </Champ>
          <Champ
            id={id('templateId')}
            label="Liste de contrôle"
            help={`Parmi les listes existantes. Un EPI sans liste${NBSP}: ses équipements restent «${NBSP}À compléter${NBSP}» jusqu'à ce qu'une liste lui soit donnée.`}
          >
            <div className="ep-champ__boite">
              <select
                id={id('templateId')}
                className="corps"
                value={draft.templateId}
                aria-describedby={`${id('templateId')}-aide`}
                onChange={(e) => {
                  set('templateId', e.target.value);
                }}
              >
                <option value="">Aucune liste</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {`${t.name} · ${String(t.itemCount)} points`}
                  </option>
                ))}
              </select>
            </div>
          </Champ>
          {draft.isPpe && (
            <fieldset className="ep-champ champ-groupe">
              <legend className="ep-champ__libelle legende">Durée de vie (facultatif)</legend>
              <ChampsDureeDeVie
                idBase={`${base}-duree`}
                draft={lifespan}
                errors={lifespanErrors}
                references={references}
                onChange={(next, touched) => {
                  setLifespan(next);
                  setLifespanErrors((e) => withoutErrors(e, touched));
                }}
              />
              <p className="legende texte-doux sans-marge">
                {`Sans durée de vie, ses équipements restent «${NBSP}Non autorisé${NBSP}», date limite inconnue, jusqu'à ce que leur fiche la donne.`}
              </p>
            </fieldset>
          )}
          {envoi.failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{envoi.failure}</p>
            </div>
          )}
        </div>
      </div>
      <div className="feuille__actions">
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onBack}>
          Revenir au modèle
        </button>
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={envoi.pending}
          onClick={() => void send()}
        >
          Créer le type
        </button>
      </div>
    </Feuille>
  );
}
