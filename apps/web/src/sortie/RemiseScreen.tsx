import {
  LoanRefusedProblemSchema,
  type OfficialLoanCreate,
  type OfficialLoanCreated,
  type Outing,
} from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Check, CircleCheckBig, Mail, OctagonX, UserRound } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import {
  createOfficialLoan,
  handoverPreviewQuery,
  loanScanQuery,
  outingQuery,
  useMe,
} from '../api/queries';
import { Arret, failureText } from '../anomalie/commun';
import { countEquipment, formatDate, formatDateTime, formatTime, placeLabel } from '../format';
import { VERDICT_LABELS } from '../labels';
import { Codes } from '../pret/Codes';
import { AUCUN_LIEU, LieuRetour, type LieuChoisi } from '../pret/LieuRetour';
import { scanFailureText } from '../scanner/ScannerScreen';
import { VueScan } from '../scanner/VueScan';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { Lieu } from '../ui/Lieu';
import { DateLimiteAvantRetour, endOfLifeWarnings } from '../pret/DateLimiteAvantRetour';
import { PrisePhotos, VignettesPhotos, photosText, usePhotos, type Photos } from '../ui/Photos';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useGardeSaisie, type Garde } from '../ui/useGardeSaisie';
import { Avancement, Champ, useEnvoi } from './commun';
import {
  FILE_SORTIES_HREF,
  handoverShortageText,
  progressCount,
  refusalReason,
  remainingText,
  shortagesText,
  sortieHref,
} from './texte';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

type Step = 'scan' | 'valider' | 'enregistree';

/** La réponse au dernier scan (design system, RetourScan) : elle reste jusqu'au scan suivant. */
type Feedback =
  | { readonly kind: 'accepted'; readonly title: string; readonly text: string }
  | {
      readonly kind: 'refused';
      readonly title: string;
      readonly text: string;
      readonly alternative?: string;
    };

/** Un équipement refusé au scan, pour « Remise enregistrée ». */
interface Refused {
  readonly code: string;
  readonly label: string;
}

/**
 * P4 · Remettre le matériel d'une sortie officielle : le scan en rafale (OPS-01, maquettes
 * RemiseRafale et RemiseRefus), la validation (OPS-03, RemiseValider), puis « Remise
 * enregistrée ». Chaque code scanné reçoit le verdict que l'API calcule pour une sortie
 * officielle ; un refus dit combien d'unités prêtables du même type restent sur le site. L'écran
 * ne juge rien et ne compte rien : il affiche ce que l'API répond. À la validation, Q34 avertit
 * d'une date limite avant le retour, et le matériel remis se photographie ([HYPOTHÈSE H54]).
 *
 * Une remise complémentaire ([PROPOSITION] H52) suit le même parcours, tant que du matériel
 * manque : l'avancement de l'API compte alors les remises déjà validées.
 *
 * Quitter la saisie (validé le 02/12) : dès qu'un scan serait perdu, Retour et le geste retour
 * demandent confirmation ; depuis la validation, ils reviennent au scan sans rien perdre, comme
 * « Continuer la remise » (audit du club du 12/12).
 */
export function RemiseScreen() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const outing = useQuery(outingQuery(id));
  const me = useMe().data;
  const [step, setStep] = useState<Step>('scan');
  const [codes, setCodes] = useState<string[]>([]);
  const [refused, setRefused] = useState<Refused[]>([]);
  const [feedback, setFeedback] = useState<Feedback>();
  const [quitOpen, setQuitOpen] = useState(false);
  const [pickedUp, setPickedUp] = useState<string>();
  const [dueOn, setDueOn] = useState<string>();
  const [returnPlace, setReturnPlace] = useState<LieuChoisi>(AUCUN_LIEU);
  const [notice, setNotice] = useState<string>();
  const [result, setResult] = useState<OfficialLoanCreated>();
  const photos = usePhotos();
  const send = useEnvoi(
    createOfficialLoan,
    "La remise n'a pas pu être envoyée. Vérifiez la connexion, puis validez de nouveau.",
  );
  const preview = useQuery({ ...handoverPreviewQuery(id, codes), enabled: codes.length > 0 });

  const leave = useRetour();
  const goBack = (g: Garde) => {
    if (step === 'valider') {
      setStep('scan');
      g.stay();
    } else if (codes.length > 0 && step === 'scan') setQuitOpen(true);
    else g.leave(leave);
  };
  const garde = useGardeSaisie(step !== 'enregistree' && codes.length > 0, (gesture, g) => {
    if (gesture) goBack(g);
    else setQuitOpen(true);
  });
  const back = () => {
    goBack(garde);
  };

  const o = outing.data;
  if (result) return <RemiseEnregistree result={result} refused={refused} />;

  const title = o ? `Remise · ${o.title}` : 'Remise';
  const blocked =
    !o || !me
      ? undefined
      : !me.permissions.includes('loan.write')
        ? 'Votre profil ne permet pas de remettre du matériel.'
        : !o.approval
          ? `${o.title} n'est pas validée par le président${COLON} elle ne reçoit pas de matériel.`
          : o.handovers.length > 0 && o.shortages.length === 0
            ? `Le matériel de ${o.title} est déjà remis, sans manque.`
            : undefined;
  if (!o || blocked) {
    return (
      <div className="ecran">
        <EnTete title={title} onBack={back} />
        <main className="ecran__contenu">
          {blocked ? (
            <Arret title="Remise impossible">{blocked}</Arret>
          ) : outing.error ? (
            <Arret title="Sortie non chargée">
              {failureText(outing.error, 'Réessayez dans un instant.')}
            </Arret>
          ) : (
            <p className="corps texte-doux sans-marge" role="status">
              Chargement de la sortie…
            </p>
          )}
        </main>
      </div>
    );
  }

  const progress = codes.length > 0 && preview.data ? preview.data.progress : o.progress;

  /** Ajoute un code scanné à la remise, ou rend la raison pour laquelle il ne l'est pas. */
  const addScanned = async (raw: string, typed: boolean): Promise<string | undefined> => {
    const refuse = (f: Extract<Feedback, { kind: 'refused' }>) => {
      setFeedback(f);
      return f.text;
    };
    try {
      // Un scan veut l'état de maintenant : le verdict pour une sortie officielle.
      const scan = await queryClient.query({
        ...loanScanQuery(raw, 'official_outing'),
        staleTime: 0,
      });
      const code = scan.equipment.code;
      if (codes.includes(code)) {
        return refuse({ kind: 'refused', title: `${code} refusé`, text: 'Déjà dans la remise.' });
      }
      const next = [...codes, code];
      const answer = await queryClient.query(handoverPreviewQuery(id, next));
      const item = answer.items.find((i) => i.code === code);
      if (!item) return refuse({ kind: 'refused', title: 'Code refusé', text: 'Code non lu.' });
      if (!item.verdict.loanable) {
        setRefused([
          ...refused.filter((r) => r.code !== code),
          { code, label: VERDICT_LABELS[item.verdict.title].toLowerCase() },
        ]);
        return refuse({
          kind: 'refused',
          title: `${code} refusé`,
          text: refusalReason(scan.equipment),
          alternative: remainingText(item.typeName, item.remainingOnSite ?? 0, item.siteName),
        });
      }
      const typeProgress = answer.progress.find((p) => p.typeId === item.typeId);
      setCodes(next);
      setNotice(undefined);
      setFeedback({
        kind: 'accepted',
        title: `${code} · ${VERDICT_LABELS[item.verdict.title]}`,
        text: `${item.modelName}${typeProgress ? ` · ${progressCount(typeProgress)}` : ''}`,
      });
      return undefined;
    } catch (error) {
      return refuse({ kind: 'refused', title: 'Code refusé', text: scanFailureText(error, typed) });
    }
  };

  const submit = async () => {
    const items = preview.data?.items ?? [];
    const who = (pickedUp ?? '').trim();
    const body: OfficialLoanCreate = {
      kind: 'official_outing',
      outingId: o.id,
      lines: codes.flatMap((c) => {
        const item = items.find((i) => i.code === c);
        return item ? [{ equipmentId: item.equipmentId, accessMode: 'scan' as const }] : [];
      }),
      ...(who && who !== o.leader.displayName ? { pickedUpByName: who } : {}),
      ...(dueOn && dueOn !== o.endOn ? { dueOn: dueOn as Outing['endOn'] } : {}),
      ...(returnPlace.siteId
        ? {
            returnPlace: {
              siteId: returnPlace.siteId,
              ...(returnPlace.locationId ? { locationId: returnPlace.locationId } : {}),
            },
          }
        : {}),
      ...(photos.attached.length > 0 ? { photos: photos.attached } : {}),
    };
    setNotice(undefined);
    const created = await send.submit(body, onRefused);
    if (created) {
      setResult(created);
      setStep('enregistree');
    }
  };

  // Un équipement devenu non prêtable entre-temps : l'API le refuse, il sort de la remise.
  const onRefused = (error: unknown): boolean => {
    const problem =
      error instanceof ApiError ? LoanRefusedProblemSchema.safeParse(error.body) : undefined;
    if (!problem?.success) return false;
    const gone = problem.data.lines.map((l) => l.code);
    setCodes(codes.filter((c) => !gone.includes(c)));
    setNotice(
      `${gone.join(', ')} ${gone.length > 1 ? 'ne sont plus prêtables' : "n'est plus prêtable"}${COLON} ${gone.length > 1 ? 'retirés' : 'retiré'} de la remise. Vérifiez, puis validez de nouveau.`,
    );
    return true;
  };

  const quit = quitOpen && (
    <QuitterSaisie
      title="Quitter la remise ?"
      stayLabel="Continuer la remise"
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
          title={title}
          onBack={back}
          resolve={addScanned}
          pendingText="Verdict pour la sortie…"
          failureTitle="Équipement non ajouté"
          submitLabel="Ajouter à la remise"
          burst={{
            feedback:
              feedback?.kind === 'refused' ? (
                <div className="ep-retour-scan ep-retour-scan--refus" role="alert">
                  <OctagonX className="ep-icone" />
                  <div className="ep-retour-scan__textes">
                    <p className="corps-fort sans-marge">{feedback.title}</p>
                    <p className="legende sans-marge">{feedback.text}</p>
                    {feedback.alternative && (
                      <p className="legende sans-marge">{feedback.alternative}</p>
                    )}
                  </div>
                </div>
              ) : (
                feedback && (
                  <div className="ep-retour-scan" role="status">
                    <Check className="ep-icone" />
                    <div className="ep-retour-scan__textes">
                      <p className="corps-fort sans-marge">{feedback.title}</p>
                      <p className="legende sans-marge">{feedback.text}</p>
                    </div>
                  </div>
                )
              ),
            // Audit du club du 12/12 : la liste du matériel remis défile au-dessus du bouton, qui
            // reste entier en bas de l'écran, quelle que soit sa longueur.
            action: (
              <>
                <div
                  className="viseur__defile"
                  role="region"
                  aria-label="Avancement de la remise"
                  tabIndex={0}
                >
                  <Avancement label="Matériel remis" progress={progress} />
                </div>
                <button
                  type="button"
                  className="ep-bouton ep-bouton--pleine corps-fort"
                  disabled={codes.length === 0}
                  onClick={() => {
                    setStep('valider');
                  }}
                >
                  Terminer les scans
                </button>
              </>
            ),
          }}
        />
        {quit}
      </div>
    );
  }

  return (
    <div className="ecran">
      <EnTete title={title} onBack={back} />
      <EtapeValider
        outing={o}
        progress={progress}
        count={codes.length}
        // Q34 : la date limite des équipements acceptés, telle que l'API la donne.
        accepted={(preview.data?.items ?? []).filter((i) => i.verdict.loanable)}
        photos={photos}
        pickedUp={pickedUp ?? o.leader.displayName}
        dueOn={dueOn ?? o.endOn}
        returnPlace={returnPlace}
        notice={notice}
        failure={send.failure}
        pending={send.pending || preview.isFetching}
        onPickedUp={setPickedUp}
        onDueOn={setDueOn}
        onReturnPlace={setReturnPlace}
        onSubmit={() => {
          void submit();
        }}
        onContinue={() => {
          setStep('scan');
        }}
      />
      {quit}
    </div>
  );
}

/** OPS-03 · Valider la remise (maquette RemiseValider). */
function EtapeValider({
  outing,
  progress,
  count,
  accepted,
  photos,
  pickedUp,
  dueOn,
  returnPlace,
  notice,
  failure,
  pending,
  onPickedUp,
  onDueOn,
  onReturnPlace,
  onSubmit,
  onContinue,
}: {
  outing: Outing;
  progress: Parameters<typeof Avancement>[0]['progress'];
  count: number;
  /** Les équipements acceptés, avec leur date limite (Q34). */
  accepted: Parameters<typeof endOfLifeWarnings>[1];
  photos: Photos;
  pickedUp: string;
  dueOn: string;
  returnPlace: LieuChoisi;
  notice: string | undefined;
  failure: string | undefined;
  pending: boolean;
  onPickedUp: (value: string) => void;
  onDueOn: (value: string) => void;
  onReturnPlace: (value: LieuChoisi) => void;
  onSubmit: () => void;
  /** Audit du club du 12/12 : revenir au scan sans rien perdre. */
  onContinue: () => void;
}) {
  const base = useId();
  const shortage = handoverShortageText(progress, outing.reservations);
  const warnings = endOfLifeWarnings(dueOn, accepted);
  return (
    <>
      <main className="ecran__contenu">
        <Avancement label="Matériel remis" progress={progress} />
        {shortage && <p className="legende texte-doux sans-marge">{shortage}</p>}
        <Champ
          id={`${base}-qui`}
          label="Personne qui retire"
          help={
            pickedUp.trim() === outing.leader.displayName || !pickedUp.trim()
              ? 'Le responsable de sortie.'
              : `Le matériel reste emprunté au nom de ${outing.leader.displayName}, responsable de sortie.`
          }
        >
          <div className="ep-champ__boite">
            <UserRound className="ep-icone" aria-hidden="true" />
            <input
              id={`${base}-qui`}
              type="text"
              autoComplete="off"
              value={pickedUp}
              aria-describedby={`${base}-qui-aide`}
              onChange={(e) => {
                onPickedUp(e.target.value);
              }}
            />
          </div>
        </Champ>
        <Champ
          id={`${base}-retour`}
          label="Date de retour"
          help={dueOn === outing.endOn ? 'Fin de la sortie.' : undefined}
        >
          <div className="ep-champ__boite">
            <CalendarDays className="ep-icone" aria-hidden="true" />
            <input
              id={`${base}-retour`}
              type="date"
              value={dueOn}
              {...(dueOn === outing.endOn ? { 'aria-describedby': `${base}-retour-aide` } : {})}
              onChange={(e) => {
                onDueOn(e.target.value);
              }}
            />
          </div>
        </Champ>
        <DateLimiteAvantRetour warnings={warnings} closing="La remise reste possible." />
        <LieuRetour value={returnPlace} onChange={onReturnPlace} />
        <PrisePhotos label="Photographier le matériel remis" photos={photos} />
      </main>
      <footer className="ecran__pied">
        {(notice ?? failure) && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{notice ?? failure}</p>
          </div>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={pending || count === 0 || photos.sending}
          onClick={onSubmit}
        >
          {photos.sending ? 'Envoi de la photo…' : `Valider la remise de ${countEquipment(count)}`}
        </button>
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          disabled={pending}
          onClick={onContinue}
        >
          Continuer la remise
        </button>
      </footer>
    </>
  );
}

/** OPS-03 · Remise enregistrée (maquette RemiseEnregistree). */
function RemiseEnregistree({
  result,
  refused,
}: {
  result: OfficialLoanCreated;
  refused: readonly Refused[];
}) {
  const navigate = useNavigate();
  const back = useRetour();
  const { outing, loan, email } = result;
  const handover = outing.handovers.find((h) => h.loanId === loan.id);
  const n = loan.lines.length;
  return (
    <div className="ecran">
      <EnTete title="Remise enregistrée" onBack={back} />
      <main className="ecran__contenu">
        <div className="pret-fait">
          <CircleCheckBig className="ep-icone pret-fait__icone" />
          <h2 className="titre-ecran sans-marge">
            {`${countEquipment(n)} remis à ${loan.pickedUpByName ?? outing.leader.displayName}`}
          </h2>
          {loan.dueOn && (
            <p className="corps texte-doux sans-marge">{`Retour prévu le ${formatDate(loan.dueOn)}`}</p>
          )}
        </div>
        <dl className="ep-liste">
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Sortie</dt>
            <dd className="ep-liste__valeur etiquette">{outing.title}</dd>
          </div>
          <div className="ep-liste__ligne">
            <dt className="ep-liste__libelle legende">Emprunts</dt>
            <dd className="ep-liste__valeur etiquette">{`${String(n)}, rattachés à la sortie`}</dd>
          </div>
          {loan.returnPlace && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Lieu de retour</dt>
              <dd className="ep-liste__valeur etiquette">
                <Lieu color={loan.returnPlace.placeColor}>{placeLabel(loan.returnPlace)}</Lieu>
              </dd>
            </div>
          )}
          {outing.shortages.length > 0 && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Manquent</dt>
              <dd className="ep-liste__valeur etiquette">{shortagesText(outing.shortages)}</dd>
            </div>
          )}
          {loan.photos.length > 0 && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Photos</dt>
              <dd className="ep-liste__valeur etiquette">
                {photosText(loan.photos.length, "à l'emprunt")}
              </dd>
            </div>
          )}
          {refused.length > 0 && (
            <div className="ep-liste__ligne">
              <dt className="ep-liste__libelle legende">Refusé au scan</dt>
              <dd className="ep-liste__valeur etiquette">
                {refused.map((r) => `${r.code}, ${r.label}`).join(' ; ')}
              </dd>
            </div>
          )}
        </dl>
        <VignettesPhotos photos={loan.photos} label="Photos du matériel remis" />
        {handover && (
          <p className="legende sans-marge trace-ligne">
            <UserRound className="ep-icone" />
            <span>
              <strong>{handover.handedOverBy.displayName}</strong>
              {` · remise enregistrée le ${formatDateTime(handover.recordedAt)} à ${formatTime(handover.recordedAt)}`}
            </span>
          </p>
        )}
        {email && (
          <p className="legende sans-marge trace-ligne">
            <Mail className="ep-icone" />
            <span>{`Liste du matériel envoyée à ${outing.leader.displayName} par email`}</span>
          </p>
        )}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          onClick={() => void navigate(sortieHref(outing.id), { replace: true })}
        >
          Voir la sortie
        </button>
        <button
          type="button"
          className="ep-bouton ep-bouton--pleine corps-fort"
          onClick={() => void navigate(FILE_SORTIES_HREF, { replace: true })}
        >
          Terminer
        </button>
      </footer>
    </div>
  );
}
