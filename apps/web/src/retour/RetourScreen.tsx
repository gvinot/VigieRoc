import {
  ReturnRefusedProblemSchema,
  type ReturnCreate,
  type ReturnItem,
  type ReturnProblem,
  type ReturnRecorded,
} from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { recordReturn, returnPreviewQuery, scanQuery } from '../api/queries';
import { Codes } from '../pret/Codes';
import { ModeScan, RETOUR_HREF } from '../scanner/ModeScan';
import { scanFailureText } from '../scanner/ScannerScreen';
import { VueScan } from '../scanner/VueScan';
import { EnTete } from '../ui/EnTete';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import { RecapRetour } from './RecapRetour';
import { RetourEnregistre } from './RetourEnregistre';
import { SignalerProbleme } from './SignalerProbleme';
import type { PhotoPrise } from '../ui/Photos';
import { countWith, loanShort, refusalText } from './texte';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

type Step = 'scan' | 'recap' | 'enregistre';

/** La réponse au dernier scan refusé : elle reste jusqu'au scan suivant (design system). */
interface Refusal {
  readonly code?: string;
  readonly text: string;
}

/** R22 : sans trace d'un scan, la fiche d'origine était « Non scannée ». */
function scannedFromFiche(state: unknown): boolean {
  return (
    typeof state === 'object' && state !== null && 'access' in state && state.access === 'scan'
  );
}

/**
 * P6 · Enregistrer un retour : le scan en rafale (OPS-01), le récapitulatif « ce qui revient, ce
 * qui manque » (OPS-04) avec le signalement d'un problème (OPS-08), puis « Retour enregistré ».
 * L'API rattache chaque code à son emprunt ; tout est envoyé à la validation, en une opération
 * (POST /returns) avec sa clé d'idempotence. La barre du bas reste masquée pendant la saisie.
 *
 * Quitter une saisie (validé le 02/12) : dès qu'un scan serait perdu, Retour, le geste retour du
 * téléphone ou le passage au mode unitaire demandent confirmation. Depuis le récapitulatif, Retour
 * revient au scan sans rien perdre.
 */
export function RetourScreen() {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // RM-21 : un retour se fait par scan. Depuis une fiche scannée, son équipement est déjà lu ;
  // depuis une fiche ouverte par glissement, on le scanne.
  const [codes, setCodes] = useState<string[]>(() =>
    code && scannedFromFiche(location.state) ? [code] : [],
  );
  const [step, setStep] = useState<Step>('scan');
  const [refusal, setRefusal] = useState<Refusal>();
  const [problems, setProblems] = useState<Readonly<Record<string, ReturnProblem>>>({});
  /** Les vignettes des photos de chaque signalement, pour le rouvrir. */
  const [problemPhotos, setProblemPhotos] = useState<
    Readonly<Record<string, readonly PhotoPrise[]>>
  >({});
  const [reporting, setReporting] = useState<ReturnItem>();
  const [quitOpen, setQuitOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [result, setResult] = useState<ReturnRecorded>();
  /** La même opération renvoyée garde sa clé ; une autre en tire une nouvelle. */
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);

  const preview = useQuery({ ...returnPreviewQuery(codes), enabled: codes.length > 0 });
  const plan = codes.length > 0 ? preview.data : undefined;

  const leave = () => {
    if (location.key === 'default') void navigate('/scanner');
    else void navigate(-1);
  };

  /** Retour, ou le geste retour du téléphone : fermer la feuille, revenir au scan, sinon quitter. */
  const goBack = (g: Garde) => {
    if (reporting) setReporting(undefined);
    else if (step === 'recap') setStep('scan');
    else if (codes.length > 0) {
      setQuitOpen(true);
      return;
    } else {
      g.leave(leave);
      return;
    }
    g.stay();
  };

  const garde = useGardeSaisie(step !== 'enregistre' && codes.length > 0, (gesture, g) => {
    if (gesture) goBack(g);
    else setQuitOpen(true);
  });
  const back = () => {
    goBack(garde);
  };

  /** Ajoute un code scanné au retour, ou rend la raison pour laquelle il ne l'est pas. */
  const addScanned = async (raw: string, typed: boolean): Promise<string | undefined> => {
    const refuse = (r: Refusal) => {
      setRefusal(r);
      return r.text;
    };
    try {
      // Un scan veut l'état de maintenant : pas de réponse en cache.
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      const scanned = data.equipment.code;
      if (codes.includes(scanned)) {
        return refuse({ code: scanned, text: `${scanned} est déjà dans le retour.` });
      }
      const next = [...codes, scanned];
      const rattachement = await queryClient.query(returnPreviewQuery(next));
      const refused = rattachement.refused.find((r) => r.code === scanned);
      if (refused) return refuse({ code: scanned, text: refusalText(refused) });
      setCodes(next);
      setRefusal(undefined);
      return undefined;
    } catch (error) {
      return refuse({ text: scanFailureText(error, typed) });
    }
  };

  const submit = async () => {
    const body: ReturnCreate = {
      lines: codes.map((c) => {
        const problem = problems[c];
        return problem ? { code: c, problem } : { code: c };
      }),
    };
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      const recorded = await recordReturn(body, attempt.current.key);
      setResult(recorded);
      setStep('enregistre');
      // Les fiches ont changé : disponibles, anomalies, emprunts clos.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
    } catch (error) {
      const refused =
        error instanceof ApiError ? ReturnRefusedProblemSchema.safeParse(error.body) : undefined;
      if (refused?.success) {
        // Un autre bénévole a enregistré un retour entre-temps : ces codes sont retirés.
        const gone = refused.data.lines.map((l) => l.code);
        setCodes(codes.filter((c) => !gone.includes(c)));
        setProblems(
          Object.fromEntries(Object.entries(problems).filter(([c]) => !gone.includes(c))),
        );
        setNotice(
          `${gone.join(', ')} ${gone.length > 1 ? 'ne sont plus empruntés' : "n'est plus emprunté"}${COLON} ${gone.length > 1 ? 'retirés' : 'retiré'} du retour. Vérifiez la liste, puis validez de nouveau.`,
        );
        if (gone.length === codes.length) setStep('scan');
      } else {
        setFailure(
          error instanceof ApiError
            ? `${error.message}.`
            : "Le retour n'a pas pu être envoyé. Vérifiez la connexion, puis validez de nouveau.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  const last = codes.at(-1);
  const lastLoan = plan?.loans.find((l) => l.returned.some((i) => i.code === last));
  const lastItem = lastLoan?.returned.find((i) => i.code === last);

  const quit = quitOpen && (
    <QuitterSaisie
      title="Quitter le retour ?"
      stayLabel="Continuer le retour"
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
      {codes.length === 1 ? (
        <>
          Le scan de <Codes codes={codes} /> sera perdu.
        </>
      ) : (
        <>
          Les {codes.length} scans seront perdus{COLON} <Codes codes={codes} separator=", " />.
        </>
      )}
    </QuitterSaisie>
  );

  if (step === 'scan') {
    return (
      <div className="ecran">
        <VueScan
          onBack={back}
          resolve={addScanned}
          readyText="Scannez chaque équipement rendu, dans n'importe quel ordre."
          pendingText="Rattachement à son emprunt…"
          failureTitle="Équipement non ajouté"
          submitLabel="Ajouter au retour"
          mode={
            <ModeScan
              mode="rafale"
              onChange={() => {
                void navigate('/scanner', { replace: true });
              }}
            />
          }
          burst={{
            counter: codes.length > 0 ? countWith(codes.length, 'scanné') : undefined,
            feedback: refusal ? (
              <div className="ep-retour-scan ep-retour-scan--refus" role="alert">
                <OctagonX className="ep-icone" />
                <div className="ep-retour-scan__textes">
                  <p className="corps-fort sans-marge">
                    {refusal.code ? `${refusal.code} refusé` : 'Code refusé'}
                  </p>
                  <p className="legende sans-marge">{refusal.text}</p>
                </div>
              </div>
            ) : (
              lastItem &&
              lastLoan && (
                <div className="ep-retour-scan" role="status">
                  <Check className="ep-icone" />
                  <div className="ep-retour-scan__textes">
                    <p className="code sans-marge">{lastItem.code}</p>
                    <p className="corps-fort sans-marge">
                      {`${lastItem.typeName} · ${loanShort(lastLoan)}`}
                    </p>
                  </div>
                </div>
              )
            ),
            action: codes.length > 0 && (
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                onClick={() => {
                  setNotice(undefined);
                  setStep('recap');
                }}
              >
                {`Voir le retour (${String(codes.length)})`}
              </button>
            ),
          }}
        />
        {quit}
      </div>
    );
  }

  return (
    <div className="ecran">
      <EnTete
        title={step === 'enregistre' ? 'Retour enregistré' : 'Retour'}
        {...(step === 'enregistre' ? {} : { onBack: back })}
      />
      {step === 'recap' && (
        <RecapRetour
          scanned={codes.length}
          preview={plan}
          problems={problems}
          notice={notice}
          failure={failure}
          pending={pending}
          onReport={setReporting}
          onSubmit={() => void submit()}
        />
      )}
      {step === 'enregistre' && result && (
        <RetourEnregistre
          result={result}
          onNew={() => {
            void navigate(RETOUR_HREF, { replace: true });
          }}
          onDone={leave}
        />
      )}
      {reporting && (
        <SignalerProbleme
          item={reporting}
          initial={problems[reporting.code]}
          initialPhotos={problemPhotos[reporting.code]}
          onSave={(problem, photos) => {
            setProblems({ ...problems, [reporting.code]: problem });
            setProblemPhotos({ ...problemPhotos, [reporting.code]: photos });
            setReporting(undefined);
          }}
          onRemove={() => {
            setProblems(
              Object.fromEntries(Object.entries(problems).filter(([c]) => c !== reporting.code)),
            );
            setReporting(undefined);
          }}
          onClose={() => {
            setReporting(undefined);
          }}
        />
      )}
      {quit}
    </div>
  );
}
