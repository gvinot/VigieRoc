import { modelText } from '../ui/NomInterne';
import {
  LoanRefusedProblemSchema,
  type LoanCreated,
  type PersonalLoanCreate,
} from '@app/contracts';
import { isIsoDate, type AccessMode } from '@app/domain';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, OctagonX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { borrowerQuery, createPersonalLoan, loanScanQuery } from '../api/queries';
import { countEquipment } from '../format';
import { VERDICT_LABELS } from '../labels';
import { readBasket } from '../panier/texte';
import { scanFailureText } from '../scanner/ScannerScreen';
import { refusalReason } from '../sortie/texte';
import { VueScan } from '../scanner/VueScan';
import { localToday } from '../today';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import {
  EMPTY_BORROWER,
  chosenBorrower,
  type BorrowerDraft,
  type FiscalInfo,
  type LoadedLine,
  type LoanLine,
} from './brouillon';
import { EtapeEmprunteur } from './EtapeEmprunteur';
import { EtapeMateriel } from './EtapeMateriel';
import { EtapeValidation } from './EtapeValidation';
import { AUCUN_LIEU, type LieuChoisi } from './LieuRetour';
import { PretEnregistre } from './PretEnregistre';
import { usePhotos } from '../ui/Photos';
import { QuitterPret } from './QuitterPret';

type Step = 'materiel' | 'emprunteur' | 'validation' | 'enregistre';

/** La réponse au dernier scan (design system, RetourScan) : elle reste jusqu'au scan suivant. */
interface Feedback {
  readonly kind: 'accepted' | 'refused';
  readonly title: string;
  readonly text: string;
}

/**
 * Ce que porte la navigation vers le prêt : le mode d'accès à la fiche, un scan à ouvrir, ou la
 * réservation perso acceptée à prêter, depuis sa fiche (Q78, [PROPOSITION de Guillaume, 08/12]).
 */
export interface PretState {
  readonly access?: AccessMode;
  readonly scan?: boolean;
  readonly reservation?: { readonly id: string; readonly borrowerId: string };
  /** Décision du 12/12 : « Prêter » depuis le panier, ses équipements dans son ordre. */
  readonly basket?: readonly string[];
}

function readState(state: unknown): PretState {
  if (typeof state !== 'object' || state === null) return {};
  const s: { access?: unknown; scan?: unknown; reservation?: unknown } = state;
  const basket = readBasket(state);
  const r: { id?: unknown; borrowerId?: unknown } =
    typeof s.reservation === 'object' && s.reservation !== null ? s.reservation : {};
  return {
    ...(s.access === 'scan' || s.access === 'swipe' ? { access: s.access } : {}),
    ...(s.scan === true ? { scan: true } : {}),
    ...(typeof r.id === 'string' && typeof r.borrowerId === 'string'
      ? { reservation: { id: r.id, borrowerId: r.borrowerId } }
      : {}),
    ...(basket ? { basket } : {}),
  };
}

export const pretHref = (code: string) => `/equipement/${code}/pret`;

/**
 * OPS-03 · Prêter pour une sortie perso (P5), en trois étapes : le matériel, l'emprunteur, la
 * validation. Tout est envoyé à la fin, en une opération (POST /loans) avec sa clé
 * d'idempotence. La barre du bas reste masquée pendant la saisie.
 *
 * Le matériel se scanne en rafale (décision du 07/12, [HYPOTHÈSE H150]) : la caméra reste ouverte,
 * chaque scan répond aussitôt avec le verdict de l'API pour un prêt perso (design system,
 * RetourScan), et « Voir le prêt » ramène à la liste. Un équipement refusé y entre avec sa raison,
 * puis en est retiré avant de continuer (H11), comme avant.
 *
 * Décision du 12/12 : « Prêter » depuis le panier reprend ses équipements, chacun avec son verdict
 * pour un prêt perso, choisis dans une liste (R22). Les refusés ne sont pas prêtés et restent dans
 * le panier ; les prêtés en sortent (`fromBasket`, [HYPOTHÈSE H199]).
 *
 * Quitter une saisie (validé le 02/12) : Retour revient à l'étape précédente ; à la première,
 * il demande confirmation dès qu'un équipement est dans le prêt. Le geste retour du téléphone
 * fait de même.
 */
export function PretScreen() {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const initial = readState(location.state);

  const [step, setStep] = useState<Step>('materiel');
  const fromBasket = initial.basket !== undefined;
  const [lines, setLines] = useState<LoanLine[]>(() =>
    initial.basket
      ? initial.basket.map((c) => ({ code: c, access: 'search' }))
      : // R22 : sans trace d'un scan, la fiche était « Non scannée ».
        code
        ? [{ code, access: initial.access === 'scan' ? 'scan' : 'swipe' }]
        : [],
  );
  const [scanning, setScanning] = useState(initial.scan === true);
  const [feedback, setFeedback] = useState<Feedback>();
  const [quitOpen, setQuitOpen] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [borrowerDraft, setBorrowerDraft] = useState<BorrowerDraft>(EMPTY_BORROWER);
  // Q78 : ouvert depuis la fiche d'une sortie perso, l'adhérent et sa réservation sont déjà
  // choisis à l'étape 2. L'API donne l'emprunteur, comme à la recherche.
  const preset = initial.reservation;
  const presetBorrower = useQuery({
    ...borrowerQuery(preset?.borrowerId ?? ''),
    enabled: preset !== undefined,
  }).data?.items[0];
  const [fiscal, setFiscal] = useState<FiscalInfo>();
  const [dueOn, setDueOn] = useState('');
  const [dueOnError, setDueOnError] = useState<string>();
  const [returnPlace, setReturnPlace] = useState<LieuChoisi>(AUCUN_LIEU);
  const photos = usePhotos();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<{ created: LoanCreated; borrowerName: string }>();
  /** La même opération renvoyée garde sa clé ; une autre en tire une nouvelle. */
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);

  // Le verdict de chaque équipement, calculé par l'API pour un prêt perso.
  const scans = useQueries({
    queries: lines.map((l) => loanScanQuery(l.code, 'personal')),
  });
  const loaded: LoadedLine[] = lines.map((line, i) => {
    const q = scans[i];
    return {
      ...line,
      ...(q?.data ? { data: q.data } : {}),
      ...(q?.error ? { error: scanFailureText(q.error, true) } : {}),
    };
  });
  const accepted = loaded.filter((l) => l.data?.equipment.verdict.loanable === true);
  const borrower = chosenBorrower(borrowerDraft);

  const leave = useRetour();

  /** Retour, ou le geste retour du téléphone : l'étape précédente, sinon quitter. */
  const goBack = (g: Garde) => {
    if (scanning) setScanning(false);
    else if (step === 'emprunteur') setStep('materiel');
    else if (step === 'validation') setStep('emprunteur');
    else if (lines.length > 0) {
      setQuitOpen(true);
      return;
    } else {
      g.leave(leave);
      return;
    }
    g.stay();
  };

  // Rien à perdre une fois l'emprunt enregistré, ni avant le premier équipement.
  const garde = useGardeSaisie(
    step !== 'enregistre' && (lines.length > 0 || scanning || step !== 'materiel'),
    (gesture, g) => {
      if (gesture) goBack(g);
      else if (lines.length > 0) setQuitOpen(true);
      else g.leave(leave);
    },
  );
  const back = () => {
    goBack(garde);
  };

  /**
   * Ajoute un équipement scanné, ou rend la raison pour laquelle il ne l'est pas. En rafale, la
   * caméra reste ouverte : la réponse s'affiche sous le viseur.
   */
  const addScanned = async (raw: string, typed: boolean): Promise<string | undefined> => {
    try {
      const data = await queryClient.query(loanScanQuery(raw, 'personal'));
      const eq = data.equipment;
      const scanned = eq.code;
      if (lines.some((l) => l.code === scanned)) {
        setFeedback({ kind: 'refused', title: `${scanned} refusé`, text: 'Déjà dans le prêt.' });
        return `${scanned} est déjà dans le prêt.`;
      }
      queryClient.setQueryData(loanScanQuery(scanned, 'personal').queryKey, data);
      // H7 : un code saisi à la main compte comme un scan.
      setLines([...lines, { code: scanned, access: 'scan' }]);
      setNotice(undefined);
      // H11 : refusé, il entre dans la liste avec sa raison, et n'est pas prêté.
      setFeedback(
        eq.verdict.loanable
          ? {
              kind: 'accepted',
              title: `${scanned} · ${VERDICT_LABELS[eq.verdict.title]}`,
              text: modelText(eq.modelName, eq.internalName),
            }
          : {
              kind: 'refused',
              title: `${scanned} refusé`,
              text: `${refusalReason(eq)} Il ne sera pas prêté.`,
            },
      );
      return undefined;
    } catch (error) {
      const text = scanFailureText(error, typed);
      setFeedback({ kind: 'refused', title: 'Code refusé', text });
      return text;
    }
  };

  const submit = async () => {
    if (!borrower) return;
    // RM-20 modifiée le 05/12 : la date de retour est obligatoire. La règle reste à l'API.
    if (!isIsoDate(dueOn)) {
      setDueOnError('Choisissez la date de retour.');
      return;
    }
    const body: PersonalLoanCreate = {
      kind: 'personal',
      borrower: borrower.body,
      ...(borrowerDraft.participation ? { participation: { paidOn: localToday() } } : {}),
      ...(borrower.reservationId ? { reservationId: borrower.reservationId } : {}),
      lines: accepted.flatMap((l) =>
        l.data ? [{ equipmentId: l.data.equipment.id, accessMode: l.access }] : [],
      ),
      dueOn,
      ...(returnPlace.siteId
        ? {
            returnPlace: {
              siteId: returnPlace.siteId,
              ...(returnPlace.locationId ? { locationId: returnPlace.locationId } : {}),
            },
          }
        : {}),
      ...(photos.attached.length > 0 ? { photos: photos.attached } : {}),
      ...(fromBasket ? { fromBasket: true as const } : {}),
    };
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      const created = await createPersonalLoan(body, attempt.current.key);
      setResult({ created, borrowerName: borrower.name });
      setStep('enregistre');
      // Les fiches et l'annuaire ont changé : emprunté, participation, nouvel adhérent.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      void queryClient.invalidateQueries({ queryKey: ['borrowers'] });
      void queryClient.invalidateQueries({ queryKey: ['basket'] });
    } catch (error) {
      const refusal =
        error instanceof ApiError ? LoanRefusedProblemSchema.safeParse(error.body) : undefined;
      if (refusal?.success) {
        // L'état a changé depuis le scan : on relit les fiches refusées et on revient au matériel.
        const codes = refusal.data.lines.map((l) => l.code);
        await Promise.all(
          codes.map((c) =>
            queryClient.invalidateQueries({ queryKey: loanScanQuery(c, 'personal').queryKey }),
          ),
        );
        setNotice(
          codes.length > 1
            ? `${codes.join(', ')} ne sont plus prêtables. Retirez-les de la liste pour continuer.`
            : `${codes.join('')} n'est plus prêtable. Retirez-le de la liste pour continuer.`,
        );
        setStep('materiel');
      } else {
        setFailure(
          error instanceof ApiError
            ? `${error.message}.`
            : "L'emprunt n'a pas pu être envoyé. Vérifiez la connexion, puis validez de nouveau.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  if (scanning) {
    return (
      <div className="ecran">
        <VueScan
          onBack={back}
          resolve={addScanned}
          pendingText="Verdict pour le prêt…"
          failureTitle="Équipement non ajouté"
          submitLabel="Ajouter au prêt"
          burst={{
            counter: lines.length > 0 ? countEquipment(lines.length) : undefined,
            feedback: feedback && (
              <div
                className={`ep-retour-scan${feedback.kind === 'refused' ? ' ep-retour-scan--refus' : ''}`}
                role={feedback.kind === 'refused' ? 'alert' : 'status'}
              >
                {feedback.kind === 'refused' ? (
                  <OctagonX className="ep-icone" />
                ) : (
                  <Check className="ep-icone" />
                )}
                <div className="ep-retour-scan__textes">
                  <p className="corps-fort sans-marge">{feedback.title}</p>
                  <p className="legende sans-marge">{feedback.text}</p>
                </div>
              </div>
            ),
            action: lines.length > 0 && (
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                onClick={() => {
                  setScanning(false);
                }}
              >
                {`Voir le prêt (${String(lines.length)})`}
              </button>
            ),
          }}
        />
      </div>
    );
  }

  return (
    <div className="ecran">
      <EnTete
        title={step === 'enregistre' ? 'Emprunt enregistré' : 'Nouvel emprunt'}
        onBack={step === 'enregistre' ? leave : back}
      />
      {step === 'materiel' && (
        <EtapeMateriel
          lines={loaded}
          notice={notice}
          fromBasket={fromBasket}
          onScan={() => {
            setFeedback(undefined);
            setScanning(true);
          }}
          onRemove={(removed) => {
            setLines(lines.filter((l) => l.code !== removed));
          }}
          onContinue={() => {
            // H11 : les équipements refusés ne sont pas prêtés.
            setLines(accepted.map(({ code: c, access }) => ({ code: c, access })));
            setNotice(undefined);
            if (preset && presetBorrower && borrowerDraft === EMPTY_BORROWER) {
              setBorrowerDraft({
                ...EMPTY_BORROWER,
                selected: presetBorrower,
                reservationId: preset.id,
              });
            }
            setStep('emprunteur');
          }}
        />
      )}
      {step === 'emprunteur' && (
        <EtapeEmprunteur
          draft={borrowerDraft}
          onChange={setBorrowerDraft}
          onContinue={(info) => {
            setFiscal(info);
            setStep('validation');
          }}
        />
      )}
      {step === 'validation' && borrower && fiscal && (
        <EtapeValidation
          equipment={accepted.flatMap((l) => (l.data ? [l.data.equipment] : []))}
          borrower={borrower}
          participation={borrowerDraft.participation}
          fiscal={fiscal}
          dueOn={dueOn}
          minDueOn={localToday()}
          dueOnError={dueOnError}
          returnPlace={returnPlace}
          onReturnPlaceChange={setReturnPlace}
          photos={photos}
          pending={pending}
          failure={failure}
          onDueOnChange={(value) => {
            setDueOn(value);
            setDueOnError(undefined);
          }}
          onSubmit={() => void submit()}
        />
      )}
      {step === 'enregistre' && result && (
        <PretEnregistre
          result={result.created}
          borrowerName={result.borrowerName}
          onNew={() => {
            const state: PretState = { scan: true };
            void navigate('/pret', { replace: true, state });
          }}
          onDone={leave}
        />
      )}
      {quitOpen && (
        <QuitterPret
          codes={lines.map((l) => l.code)}
          onStay={() => {
            setQuitOpen(false);
            garde.stay();
          }}
          onLeave={() => {
            setQuitOpen(false);
            garde.leave(leave);
          }}
        />
      )}
    </div>
  );
}
