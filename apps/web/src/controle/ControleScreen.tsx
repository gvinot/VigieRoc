import type { InspectionAnswer, InspectionCreate, InspectionRecorded } from '@app/contracts';
import {
  isIsoDate,
  type AccessMode,
  type AnomalyNature,
  type AnomalySeverity,
  type PhysicalCondition,
} from '@app/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import {
  inspectionPreviewQuery,
  inspectionTemplateQuery,
  inspectionsDueQuery,
  recordInspection,
  useMe,
  useScan,
} from '../api/queries';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import { ControleEnregistre } from './ControleEnregistre';
import { usePhotos } from '../ui/Photos';
import { EtapeGrille, type Reponse } from './EtapeGrille';
import { EtapeResultat, type ErreursResultat } from './EtapeResultat';
import { FILE_HREF, controleHref } from './FileControles';
import { progressText, readSerie, remainingAfter, RETURN_LABELS } from './serie';
import { countPoints } from './texte';
import { localToday } from '../today';
import { NomInterne } from '../ui/NomInterne';

type Step = 'grille' | 'resultat' | 'enregistre';

/**
 * R22 : le mode d'accès suit le contrôle. Depuis une fiche, c'est le sien (scan ou glissement) ;
 * depuis la file ou un lien, l'équipement a été choisi dans une liste, sans scan.
 */
export function readAccess(state: unknown): AccessMode {
  if (typeof state === 'object' && state !== null && 'access' in state) {
    if (state.access === 'scan' || state.access === 'swipe') return state.access;
  }
  return 'search';
}

/** P8 : le contrôle d'une remise en service, lié à l'anomalie, et l'écran où revenir. */
export interface ControleAnomalie {
  readonly id: string;
  readonly returnTo: string;
}

function readAnomaly(state: unknown): ControleAnomalie | undefined {
  if (typeof state !== 'object' || state === null || !('anomaly' in state)) return undefined;
  const a = state.anomaly;
  if (typeof a !== 'object' || a === null || !('id' in a) || !('returnTo' in a)) return undefined;
  return typeof a.id === 'string' && typeof a.returnTo === 'string'
    ? { id: a.id, returnTo: a.returnTo }
    : undefined;
}

/** La raison d'un échec de l'API, terminée par un point. */
const failureText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? `${error.message}.` : fallback;

/**
 * P7 · Contrôler un équipement (OPS-07) : la grille, puis l'état et le résultat, puis « Contrôle
 * enregistré ». L'API donne la liste de points ou la raison d'un refus (Q22, H6, H20), calcule le
 * résultat avant l'enregistrement (POST /inspections/preview) et l'enregistre en une opération
 * (POST /inspections) avec sa clé d'idempotence. La barre du bas reste masquée pendant la saisie.
 *
 * Quitter une saisie (validé le 02/12) : dès qu'une réponse serait perdue, Retour, le geste retour
 * du téléphone ou un lien demandent confirmation. Depuis le résultat, Retour revient à la grille
 * sans rien perdre. Les photos du résultat sont jointes au contrôle (P7, étape 3 ; [HYPOTHÈSE H57]).
 *
 * P8 : ouvert depuis « Remettre en service », le contrôle est lié à l'anomalie ([HYPOTHÈSE H43]) ;
 * une fois enregistré, il revient à l'écran de la remise en service.
 */
export function ControleScreen() {
  const { code = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const access = readAccess(location.state);
  /** Une série : sélection de l'inventaire (H30), panier ou file (12/12) ; sinon la file. */
  const series = readSerie(location.state);
  const anomaly = readAnomaly(location.state);

  const scan = useScan(code);
  const equipment = scan.data?.equipment;
  const template = useQuery({
    ...inspectionTemplateQuery(equipment?.id ?? '', anomaly?.id),
    enabled: equipment !== undefined,
  });
  const me = useMe().data;

  const [step, setStep] = useState<Step>('grille');
  const [answers, setAnswers] = useState<Readonly<Record<number, Reponse>>>({});
  const [chosenCondition, setCondition] = useState<PhysicalCondition>();
  /** Décision du 05/12 : aujourd'hui par défaut, modifiable vers le passé. */
  const [inspectedOn, setInspectedOn] = useState<string>(() => localToday());
  /** Les points cochés par « Tout conforme », tant qu'on ne les a pas changés (05/12). */
  const [bulk, setBulk] = useState<ReadonlySet<number>>(new Set());
  const pointPhotos = usePhotos();
  const [notes, setNotes] = useState('');
  const [nature, setNature] = useState<AnomalyNature>();
  const [severity, setSeverity] = useState<AnomalySeverity>();
  const photos = usePhotos();
  const [errors, setErrors] = useState<ErreursResultat>({});
  const [quitOpen, setQuitOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<InspectionRecorded>();
  /** La même opération renvoyée garde sa clé ; une autre en tire une nouvelle. */
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);

  const items = template.data?.items ?? [];
  const answerList: InspectionAnswer[] = items.flatMap((item) => {
    const a = answers[item.order];
    if (!a) return [];
    const comment = a.result === 'compliant' ? '' : a.comment.trim();
    return [{ order: item.order, result: a.result, ...(comment ? { comment } : {}) }];
  });
  const previewBody = {
    equipmentId: equipment?.id ?? '',
    templateId: template.data?.id ?? '',
    answers: answerList,
    ...(anomaly ? { anomalyId: anomaly.id } : {}),
    ...(isIsoDate(inspectedOn) ? { inspectedOn } : {}),
  };
  const previewKey = JSON.stringify(previewBody);
  const preview = useQuery({
    // Q69, répondue le 07/12 : les états permis suivent la nature de l'anomalie à ouvrir.
    ...inspectionPreviewQuery({ ...previewBody, ...(nature && !anomaly ? { nature } : {}) }),
    // Changer de nature ne change que les états permis : le résultat reste affiché pendant ce
    // temps, sans « Calcul du résultat… » qui ferait disparaître les puces sous le doigt.
    placeholderData: (previous, previousQuery) => {
      if (!previousQuery) return undefined;
      // Le corps précédent, sans sa nature : le même contrôle, ou un autre ?
      const before = JSON.stringify(previousQuery.queryKey[2], (key: string, value: unknown) =>
        key === 'nature' ? undefined : value,
      );
      return before === previewKey ? previous : undefined;
    },
    enabled: step === 'resultat' && items.length > 0 && answerList.length === items.length,
  });
  // L'état choisi ne vaut que s'il reste permis pour ce résultat (réponse du club du 05/12).
  const condition =
    chosenCondition && preview.data?.physicalConditions.includes(chosenCondition)
      ? chosenCondition
      : undefined;
  const due = useQuery({
    ...inspectionsDueQuery(),
    enabled: step === 'enregistre' && series === undefined && anomaly === undefined,
  });
  const answeredCount = Object.keys(answers).length;

  const leave = useRetour(anomaly?.returnTo);

  /** Retour, ou le geste retour du téléphone : revenir à la grille, sinon quitter. */
  const goBack = (g: Garde) => {
    if (step === 'resultat') {
      setStep('grille');
      g.stay();
    } else if (answeredCount > 0) {
      setQuitOpen(true);
    } else {
      g.leave(leave);
    }
  };
  const garde = useGardeSaisie(step !== 'enregistre' && answeredCount > 0, (gesture, g) => {
    if (gesture) goBack(g);
    else setQuitOpen(true);
  });
  const back = () => {
    goBack(garde);
  };

  const submit = async () => {
    const outcome = preview.data;
    if (!outcome || preview.isPlaceholderData) return;
    // Lié à une anomalie, un contrôle non conforme n'en ouvre pas d'autre (H43).
    const nonCompliant = outcome.result === 'non_compliant' && anomaly === undefined;
    const next: ErreursResultat = {
      ...(condition ? {} : { condition: "Choisissez l'état physique." }),
      ...(nonCompliant && !nature ? { nature: 'Choisissez la nature.' } : {}),
      ...(nonCompliant && !severity ? { severity: 'Choisissez la gravité.' } : {}),
    };
    setErrors(next);
    if (!condition || (nonCompliant && (!nature || !severity))) return;
    if (photos.sending || pointPhotos.sending) return;
    const text = notes.trim();
    // Les photos d'un point ne partent que s'il est non conforme (05/12).
    const answersWithPhotos = answerList.map((a) => {
      const own = a.result === 'non_compliant' ? pointPhotos.attachedTo(a.order) : [];
      return own.length > 0 ? { ...a, photos: own } : a;
    });
    const bulkCompliant = answerList
      .filter((a) => a.result === 'compliant' && bulk.has(a.order))
      .map((a) => a.order);
    const body: InspectionCreate = {
      ...previewBody,
      answers: answersWithPhotos,
      ...(bulkCompliant.length > 0 ? { bulkCompliant } : {}),
      accessMode: access,
      physicalCondition: condition,
      ...(text ? { notes: text } : {}),
      ...(nonCompliant && nature && severity ? { nature, severity } : {}),
      ...(photos.attached.length > 0 ? { photos: photos.attached } : {}),
      // Décision du 12/12 : contrôlé depuis le panier, l'équipement en sort ([HYPOTHÈSE H199]).
      ...(series?.source === 'basket' ? { fromBasket: true as const } : {}),
    };
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      const recorded = await recordInspection(body, attempt.current.key);
      // Les fiches et les files ont changé.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      void queryClient.invalidateQueries({ queryKey: ['inspections'] });
      void queryClient.invalidateQueries({ queryKey: ['anomalies'] });
      void queryClient.invalidateQueries({ queryKey: ['basket'] });
      if (anomaly) {
        // Retour à la remise en service, qui relit l'anomalie et son dernier contrôle.
        garde.leave(() => {
          if (location.key === 'default') void navigate(anomaly.returnTo, { replace: true });
          else void navigate(-1);
        });
        return;
      }
      setResult(recorded);
      setStep('enregistre');
    } catch (error) {
      setFailure(
        failureText(
          error,
          "Le contrôle n'a pas pu être envoyé. Vérifiez la connexion, puis enregistrez de nouveau.",
        ),
      );
    } finally {
      setPending(false);
    }
  };

  const quit = quitOpen && (
    <QuitterSaisie
      title="Quitter le contrôle ?"
      stayLabel="Continuer le contrôle"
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
      {answeredCount > 1
        ? `Les réponses à ${countPoints(answeredCount)} de ${code} seront perdues.`
        : `La réponse à 1 point de ${code} sera perdue.`}
    </QuitterSaisie>
  );

  const header = (
    <EnTete
      title={step === 'enregistre' ? 'Contrôle enregistré' : 'Contrôle'}
      onBack={step === 'enregistre' ? leave : back}
    />
  );

  const remaining = series
    ? remainingAfter(series, code)
    : // Un rebut en attente n'ouvre pas le contrôle (H68) : il n'est pas le suivant.
      due.data?.items.filter((i) => i.code !== code && !i.disposalProposed).map((i) => i.code);
  const nextCode = remaining?.[0];
  const goNext = nextCode
    ? () => {
        void navigate(controleHref(nextCode), {
          replace: true,
          state: { access: 'search', ...(series ? { series } : {}) },
        });
      }
    : undefined;
  const queueLabel = series ? RETURN_LABELS[series.source ?? 'selection'] : 'Retour à la file';
  const goQueue = () => {
    void navigate(series?.returnTo ?? FILE_HREF, { replace: true });
  };
  /**
   * Décision du 12/12 : la progression dans la série et « Passer », qui ouvre la fiche suivante
   * sans rien enregistrer ; l'équipement passé reste dans le panier ou dans la file. Après le
   * dernier, on revient à l'écran d'où part la série. Une saisie commencée demande confirmation.
   */
  const progress = series && step !== 'enregistre' ? progressText(series, code) : undefined;
  const band = progress && (
    <div className="serie-progression">
      <p className="corps-fort sans-marge" aria-live="polite">{`Contrôle ${progress}`}</p>
      <button type="button" className="ep-bouton corps-fort" onClick={goNext ?? goQueue}>
        Passer
      </button>
    </div>
  );

  // L'équipement, puis sa liste de points : chargement, ou la raison du refus.
  const blocked = scan.error ?? template.error;
  if (!equipment || !template.data) {
    return (
      <div className="ecran">
        {header}
        {band}
        <main className="ecran__contenu">
          {equipment && (
            <div>
              <p className="code texte-doux sans-marge">{equipment.code}</p>
              <h2 className="titre-ecran sans-marge">{equipment.modelName}</h2>
              <NomInterne name={equipment.internalName} bloc />
            </div>
          )}
          {blocked ? (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="ep-message__titre corps-fort sans-marge">
                <OctagonX className="ep-icone" />
                Contrôle impossible
              </p>
              <p className="corps sans-marge">
                {failureText(
                  blocked,
                  "Le contrôle n'a pas pu être ouvert. Réessayez dans un instant.",
                )}
              </p>
            </div>
          ) : (
            <p className="corps texte-doux sans-marge" role="status">
              Chargement de la liste de points…
            </p>
          )}
        </main>
        {blocked && series && (
          <footer className="ecran__pied">
            {goNext && remaining && (
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                onClick={goNext}
              >
                {`Contrôle suivant · ${String(remaining.length)} restant${remaining.length > 1 ? 's' : ''}`}
              </button>
            )}
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={goQueue}
            >
              {queueLabel}
            </button>
          </footer>
        )}
      </div>
    );
  }

  return (
    <div className="ecran">
      {header}
      {band}
      {step === 'grille' && (
        <EtapeGrille
          code={equipment.code}
          modelName={equipment.modelName}
          internalName={equipment.internalName}
          template={template.data}
          answers={answers}
          pointPhotos={pointPhotos}
          onAnswer={(order, value) => {
            setAnswers({
              ...answers,
              [order]: { result: value, comment: answers[order]?.comment ?? '' },
            });
            // Un point changé à la main n'est plus « coché d'un coup ».
            if (bulk.has(order)) setBulk(new Set([...bulk].filter((o) => o !== order)));
          }}
          onAllCompliant={(orders) => {
            const next = { ...answers };
            for (const order of orders) {
              if (!next[order]) next[order] = { result: 'compliant', comment: '' };
            }
            setAnswers(next);
            setBulk(new Set([...bulk, ...orders]));
          }}
          onComment={(order, comment) => {
            const a = answers[order];
            if (a) setAnswers({ ...answers, [order]: { ...a, comment } });
          }}
          onContinue={() => {
            setFailure(undefined);
            setStep('resultat');
          }}
        />
      )}
      {step === 'resultat' && (
        <EtapeResultat
          code={equipment.code}
          modelName={equipment.modelName}
          internalName={equipment.internalName}
          inspectorName={me?.displayName}
          inspectedOn={inspectedOn}
          maxInspectedOn={localToday()}
          onInspectedOn={setInspectedOn}
          preview={preview.data}
          previewFailure={
            preview.error
              ? failureText(preview.error, "Le résultat n'a pas pu être calculé. Réessayez.")
              : undefined
          }
          condition={condition}
          onCondition={(c) => {
            setCondition(c);
            setErrors({
              ...(errors.nature ? { nature: errors.nature } : {}),
              ...(errors.severity ? { severity: errors.severity } : {}),
            });
          }}
          notes={notes}
          onNotes={setNotes}
          nature={nature}
          onNature={(n) => {
            setNature(n);
            setErrors({
              ...(errors.condition ? { condition: errors.condition } : {}),
              ...(errors.severity ? { severity: errors.severity } : {}),
            });
          }}
          severity={severity}
          onSeverity={(s) => {
            setSeverity(s);
            setErrors({
              ...(errors.condition ? { condition: errors.condition } : {}),
              ...(errors.nature ? { nature: errors.nature } : {}),
            });
          }}
          errors={errors}
          failure={failure}
          pending={pending}
          onSubmit={() => void submit()}
          photos={photos}
          forAnomaly={anomaly !== undefined}
        />
      )}
      {step === 'enregistre' && result && (
        <ControleEnregistre
          result={result}
          remaining={remaining?.length}
          onNext={goNext}
          queueLabel={queueLabel}
          onQueue={goQueue}
        />
      )}
      {quit}
    </div>
  );
}
