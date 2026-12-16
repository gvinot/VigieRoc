import type { EquipmentUpdated, EquipmentUpdate, EquipmentDetail } from '@app/contracts';
import type { LoanMode } from '@app/domain';
import { CircleCheckBig } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { updateEquipment, useScan } from '../api/queries';
import { Arret, Attente, TitreEquipement, useEnvoi } from '../anomalie/commun';
import { ChoixModalite } from '../ui/ChoixModalite';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { ChampDate, isoOf, type DateSaisie } from './ChampDate';
import { Verdict } from './Verdict';

type Field = NonNullable<EquipmentDetail['completion']>['fields'][number];

const FIELD_LABELS: Readonly<Record<Field, string>> = {
  manufacture_date: 'Date de fabrication',
  first_use_date: 'Date de mise en service',
};

/**
 * Compléter une fiche « À compléter » (demande du club du 06/12, [HYPOTHÈSE H124]) : depuis la
 * trace automatique du verdict, avec equipment.write. Les dates qui manquent sont celles que l'API
 * nomme (`completion`), chacune avec sa précision (RM-32). L'enregistrement est une
 * « Modification » de l'historique ; le verdict montré ensuite est celui que l'API renvoie.
 * [PROPOSITION du 07/12, à valider] La modalité d'emprunt de l'équipement s'y choisit aussi.
 */
export function CompleterScreen() {
  const { code = '' } = useParams();
  const scan = useScan(code);
  const back = useRetour();
  // L'envoi vit ici : après l'enregistrement, la fiche relue n'a plus rien à compléter, et la
  // confirmation doit rester.
  const envoi = useEnvoi(
    ({ id, body }: { id: string; body: EquipmentUpdate }, key: string) =>
      updateEquipment(id, body, key),
    "La fiche n'a pas pu être enregistrée. Vérifiez la connexion, puis enregistrez de nouveau.",
  );
  if (envoi.result) return <FicheCompletee result={envoi.result} />;
  const header = <EnTete title="Compléter la fiche" onBack={back} />;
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
  const { equipment } = data;
  if (!equipment.completion) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
          <Arret title="Rien à compléter">
            {`La fiche de ${equipment.code} n'a pas de date à compléter, ou votre profil ne permet pas de la modifier.`}
          </Arret>
        </main>
      </div>
    );
  }
  return (
    <Saisie
      key={equipment.id}
      equipment={equipment}
      fields={equipment.completion.fields}
      header={header}
      envoi={envoi}
    />
  );
}

function Saisie({
  equipment,
  fields,
  header,
  envoi,
}: {
  equipment: EquipmentDetail;
  fields: readonly Field[];
  header: ReactNode;
  envoi: {
    submit: (input: { id: string; body: EquipmentUpdate }) => Promise<void>;
    pending: boolean;
    failure: string | undefined;
  };
}) {
  const base = useId();
  const [saisies, setSaisies] = useState<Partial<Record<Field, DateSaisie>>>(() =>
    Object.fromEntries(fields.map((f) => [f, { precision: 'month', value: '' }])),
  );
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const initialMode = equipment.loanModeOverride ?? '';
  const [loanMode, setLoanMode] = useState<LoanMode | ''>(initialMode);
  const set = (field: Field, next: Partial<DateSaisie>) => {
    setSaisies((s) => ({
      ...s,
      [field]: { ...(s[field] ?? { precision: 'month', value: '' }), ...next },
    }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const send = async () => {
    const dates = Object.fromEntries(
      fields.map((f) => [f, saisies[f] ? isoOf(saisies[f]) : undefined]),
    ) as Partial<Record<Field, string>>;
    const next = Object.fromEntries(
      fields.filter((f) => !dates[f]).map((f) => [f, 'Saisissez la date, à la précision choisie.']),
    );
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const at = (f: Field) => saisies[f]?.precision ?? 'month';
    const body = {
      version: equipment.version,
      ...(dates.manufacture_date
        ? {
            manufacturedOn: dates.manufacture_date,
            manufacturedOnPrecision: at('manufacture_date'),
          }
        : {}),
      ...(dates.first_use_date
        ? { firstUsedOn: dates.first_use_date, firstUsedOnPrecision: at('first_use_date') }
        : {}),
      // Seulement si elle change ; null : comme le modèle.
      ...(loanMode !== initialMode ? { loanMode: loanMode || null } : {}),
    } as EquipmentUpdate;
    await envoi.submit({ id: equipment.id, body });
  };

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement code={equipment.code} modelName={equipment.modelName} />
        <p className="corps sans-marge">
          {fields.length > 1
            ? 'Ces dates manquent à la fiche. Saisissez-les à la précision connue.'
            : 'Cette date manque à la fiche. Saisissez-la à la précision connue.'}
        </p>
        {fields.map((f) => (
          <ChampDate
            key={f}
            id={`${base}-${f}`}
            legend={FIELD_LABELS[f]}
            saisie={saisies[f] ?? { precision: 'month', value: '' }}
            error={errors[f]}
            onChange={(next) => {
              set(f, next);
            }}
          />
        ))}
        <ChoixModalite
          id={`${base}-loanMode`}
          value={loanMode}
          modelMode={equipment.modelLoanMode}
          onChange={setLoanMode}
        />
      </main>
      <footer className="ecran__pied">
        {/* Un refus de l'API (date future, fiche changée entre-temps) : son message. */}
        {envoi.failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{envoi.failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={envoi.pending}
          onClick={() => void send()}
        >
          Enregistrer
        </button>
      </footer>
    </div>
  );
}

/** La confirmation : le verdict que l'API renvoie. */
function FicheCompletee({ result }: { result: EquipmentUpdated }) {
  const navigate = useNavigate();
  const { equipment } = result;
  const fiche = () => void navigate(`/fiche/${equipment.code}`, { replace: true });
  return (
    <div className="ecran">
      <EnTete title="Fiche complétée" onBack={fiche} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">{`${equipment.code} est complété`}</h2>
          <p className="corps texte-doux sans-marge">{equipment.modelName}</p>
        </div>
        <Verdict
          equipment={equipment}
          afterScan={false}
          historyHref={`/equipement/${equipment.code}/historique`}
        />
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={fiche}
        >
          Voir la fiche
        </button>
      </footer>
    </div>
  );
}
