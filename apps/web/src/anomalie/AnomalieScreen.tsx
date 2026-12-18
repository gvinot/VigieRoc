import type { AnomalyDecision } from '@app/domain';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { anomalyQuery, useMe, useScan } from '../api/queries';
import { DerniersEvenements } from '../historique/DerniersEvenements';
import { AllerPlusBas } from '../ui/AllerPlusBas';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { Arret, Attente, CarteAnomalie, TitreEquipement } from './commun';
import {
  anomalieHref,
  awaitingDisposalText,
  decidedLine,
  decisionChoices,
  rebutHref,
} from './texte';

/**
 * OPS-09 · Traiter une anomalie : choisir la suite (P8, étape 2), d'après la maquette
 * AnomalieDecision. Sous l'anomalie, les derniers événements de l'équipement et le lien vers son
 * historique (P8, étape 1). Chaque décision n'apparaît qu'avec sa permission ; une suite sans objet est
 * expliquée en une ligne (design system, Choix). Les photos du signalement suivent sa description.
 * Un rebut en attente bloque toute décision ([HYPOTHÈSE H55]) : l'anomalie le dit en haut, avec sa
 * raison, et aucune suite n'est proposée. Pour qui valide les rebuts, le message y mène (H69).
 * Quand la question « Que faire de … ? » est sous le bas de l'écran, une flèche flottante au-dessus
 * de « Continuer » y mène (audit du club du 12/12, H178).
 */
export function AnomalieScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const anomaly = useQuery(anomalyQuery(id));
  const me = useMe().data;
  const [choice, setChoice] = useState<AnomalyDecision>();
  const [error, setError] = useState<string>();
  const [question, setQuestion] = useState<HTMLHeadingElement | null>(null);
  const questionId = useId();
  const errorId = useId();

  const back = useRetour();
  const header = <EnTete title="Anomalie" onBack={back} />;
  const detail = anomaly.data;
  if (!detail || !me) {
    return (
      <div className="ecran">
        {header}
        <main className="ecran__contenu">
          <Attente error={anomaly.error}>Chargement de l&apos;anomalie…</Attente>
        </main>
      </div>
    );
  }

  const { equipment } = detail;
  const decided = decidedLine(detail);
  const awaiting = decided ? undefined : awaitingDisposalText(detail);
  const { choices, notes } = decisionChoices(detail, me.permissions);
  const selected = choices.find((c) => c.decision === choice);

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        <TitreEquipement
          code={equipment.code}
          modelName={equipment.modelName}
          internalName={equipment.internalName}
        />
        {awaiting && (
          <Arret
            title="Décision en attente du rebut"
            action={
              detail.awaitingDisposal &&
              me.permissions.includes('disposal.approve') && (
                <Link className="lien-action corps-fort" to={rebutHref(detail.awaitingDisposal.id)}>
                  Valider ou refuser le rebut
                  <ChevronRight className="ep-icone" />
                </Link>
              )
            }
          >
            {awaiting}
          </Arret>
        )}
        <CarteAnomalie detail={detail} />
        <DerniersEvenements equipment={equipment} />
        {decided ? (
          <p className="corps sans-marge" role="status">
            {decided}
          </p>
        ) : awaiting ? null : choices.length === 0 ? (
          <Arret title="Décision impossible">
            Votre profil ne permet pas de décider de la suite d&apos;une anomalie.
          </Arret>
        ) : (
          <>
            <h3
              ref={setQuestion}
              id={questionId}
              tabIndex={-1}
              className="surtitre capitales texte-doux sans-marge"
            >
              {`Que faire de ${equipment.code} ?`}
            </h3>
            <div
              className="liste-choix"
              role="radiogroup"
              aria-labelledby={questionId}
              aria-describedby={error ? errorId : undefined}
            >
              {choices.map((c) => (
                <label key={c.decision} className="ep-choix">
                  <input
                    type="radio"
                    name="decision"
                    checked={choice === c.decision}
                    onChange={() => {
                      setChoice(c.decision);
                      setError(undefined);
                    }}
                  />
                  <span className="ep-choix__textes">
                    <span className="corps-fort">{c.label}</span>
                    <span className="ep-choix__aide legende">{c.help}</span>
                  </span>
                </label>
              ))}
            </div>
            {error && (
              <div className="ep-champ ep-champ--erreur">
                <p id={errorId} className="ep-champ__aide legende sans-marge" role="alert">
                  {error}
                </p>
              </div>
            )}
            {notes.map((n) => (
              <p key={n} className="legende texte-doux sans-marge">
                {n}
              </p>
            ))}
          </>
        )}
      </main>
      {!decided && choices.length > 0 && (
        <footer className="ecran__pied pied--ancre">
          {/* Audit du club du 12/12 : la question loin en bas, une flèche y mène. */}
          <AllerPlusBas target={question} label="Aller à la décision" />
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => {
              if (selected) void navigate(`${anomalieHref(detail.id)}/${selected.path}`);
              else setError('Choisissez la suite à donner.');
            }}
          >
            Continuer
          </button>
        </footer>
      )}
    </div>
  );
}

/**
 * « Traiter l'anomalie » depuis la fiche (phase B, fiche équipement) : l'anomalie ouverte de
 * l'équipement, la plus ancienne ([HYPOTHÈSE H48]).
 */
export function AnomalieDepuisFiche() {
  const { code = '' } = useParams();
  const scan = useScan(code);
  const open = scan.data?.equipment.openAnomalies[0];
  const back = useRetour();
  if (open) return <Navigate to={anomalieHref(open.id)} replace />;
  return (
    <div className="ecran">
      <EnTete title="Anomalie" onBack={back} />
      <main className="ecran__contenu">
        {scan.data ? (
          <p className="corps sans-marge" role="status">
            {`${code} n'a pas d'anomalie ouverte.`}
          </p>
        ) : (
          <Attente error={scan.error}>Chargement de la fiche…</Attente>
        )}
      </main>
    </div>
  );
}
