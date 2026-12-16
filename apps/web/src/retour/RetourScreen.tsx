import {
  ReturnRefusedProblemSchema,
  type ReturnCreate,
  type ReturnItem,
  type ReturnProblem,
  type ReturnRecorded,
  type ReturnRefusal,
} from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { recordReturn, returnPreviewQuery, scanQuery } from '../api/queries';
import { Codes } from '../pret/Codes';
import { RefusesPanier } from '../panier/RefusesPanier';
import { PANIER_HREF, readBasket } from '../panier/texte';
import { RETOUR_HREF } from '../scanner/ModeScan';
import { scanFailureText } from '../scanner/ScannerScreen';
import { VueScan } from '../scanner/VueScan';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import { RecapRetour } from './RecapRetour';
import { RetourEnregistre } from './RetourEnregistre';
import { SignalerProbleme } from './SignalerProbleme';
import type { PhotoPrise } from '../ui/Photos';
import { countWith, loanShort, outingCounter, readSortie, refusalText } from './texte';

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
 * Quitter une saisie (validé le 02/12) : dès qu'un scan serait perdu, Retour ou le geste retour du
 * téléphone demandent confirmation. Depuis le récapitulatif, Retour revient au scan sans rien perdre.
 *
 * Décision du 12/12 : le scanner en rafale ne mène plus ici, il remplit le panier ; le retour part
 * d'Opérations, de la fiche, ou du panier (« Enregistrer le retour »). Depuis le panier, l'écran
 * s'ouvre sur le récapitulatif de ses équipements rattachés à leurs emprunts ; ceux que l'API
 * refuse (pas empruntés, composant d'un ensemble) restent dans le panier avec leur raison, les
 * rendus en sortent (`fromBasket`, [HYPOTHÈSE H199]). Quitter ne perd alors que les problèmes
 * signalés : le panier reste tel quel.
 *
 * Q94 ([PROPOSITION de Guillaume, 15/12]) : depuis la fiche d'une sortie, l'écran s'ouvre sur le
 * scan de ses équipements, avec son titre et le compte « 3 sur 14 scannés » (`sortie`). Chacun se
 * scanne (RM-21) ; le récapitulatif dit ensuite, d'après l'API, ce qui manque ([HYPOTHÈSE H219]).
 */
export function RetourScreen() {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const basket = readBasket(location.state);
  const sortie = readSortie(location.state);
  // RM-21 : un retour se fait par scan. Depuis une fiche scannée, son équipement est déjà lu ;
  // depuis une fiche ouverte par glissement, on le scanne.
  const [codes, setCodes] = useState<string[]>(() =>
    code && scannedFromFiche(location.state) ? [code] : [],
  );
  const [step, setStep] = useState<Step>(basket ? 'recap' : 'scan');
  /** Depuis le panier : ses équipements que l'API refuse, connus à la première lecture. */
  const [basketRefused, setBasketRefused] = useState<readonly ReturnRefusal[]>();
  const basketPlan = useQuery({
    ...returnPreviewQuery(basket ?? []),
    enabled: basket !== undefined && basketRefused === undefined,
  });
  if (basket && basketRefused === undefined && basketPlan.data) {
    const refused = basketPlan.data.refused;
    setBasketRefused(refused);
    setCodes(basket.filter((c) => !refused.some((r) => r.code === c)));
  }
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

  const leave = useRetour();

  /** Retour, ou le geste retour du téléphone : fermer la feuille, revenir au scan, sinon quitter. */
  const goBack = (g: Garde) => {
    if (reporting) setReporting(undefined);
    else if (step === 'recap' && !basket) setStep('scan');
    else if (basket && Object.keys(problems).length === 0) {
      g.leave(leave);
      return;
    } else if (codes.length > 0) {
      setQuitOpen(true);
      return;
    } else {
      g.leave(leave);
      return;
    }
    g.stay();
  };

  // Depuis le panier, rien ne se perd tant qu'aucun problème n'est signalé.
  const guarded = basket ? Object.keys(problems).length > 0 : codes.length > 0;
  const garde = useGardeSaisie(step !== 'enregistre' && guarded, (gesture, g) => {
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
      ...(basket ? { fromBasket: true as const } : {}),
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
      void queryClient.invalidateQueries({ queryKey: ['basket'] });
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
        if (gone.length === codes.length && !basket) setStep('scan');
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
      {basket ? (
        'Les problèmes signalés seront perdus. Le sac reste tel quel.'
      ) : codes.length === 1 ? (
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
          {...(sortie ? { title: `Retour · ${sortie.title}` } : {})}
          onBack={back}
          resolve={addScanned}
          pendingText="Rattachement à son emprunt…"
          failureTitle="Équipement non ajouté"
          submitLabel="Ajouter au retour"
          burst={{
            counter: sortie
              ? outingCounter(codes, sortie.codes)
              : codes.length > 0
                ? countWith(codes.length, 'scanné')
                : undefined,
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

  const basketAside = basketRefused && (
    <RefusesPanier refused={basketRefused.map((r) => ({ code: r.code, text: refusalText(r) }))} />
  );

  // Depuis le panier, rien à rendre : chaque équipement est refusé et y reste.
  if (basket && basketRefused && codes.length === 0 && step === 'recap') {
    return (
      <div className="ecran">
        <EnTete title="Retour" onBack={leave} />
        <main className="ecran__contenu">
          <p className="corps sans-marge">Aucun équipement du sac n&apos;est à rendre.</p>
          {basketAside}
        </main>
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(PANIER_HREF, { replace: true })}
          >
            Retour au sac
          </button>
        </footer>
      </div>
    );
  }

  return (
    <div className="ecran">
      <EnTete
        title={step === 'enregistre' ? 'Retour enregistré' : 'Retour'}
        onBack={step === 'enregistre' ? leave : back}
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
          aside={basketAside}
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
