import type { InspectionTemplate } from '@app/contracts';
import { INSPECTION_ITEM_RESULTS, type InspectionItemResult } from '@app/domain';
import { Info } from 'lucide-react';
import { useId } from 'react';
import { ITEM_RESULT_LABELS, NBSP, countPoints } from './texte';

/** La réponse en cours de saisie pour un point : son résultat, et une précision facultative. */
export interface Reponse {
  readonly result: InspectionItemResult;
  readonly comment: string;
}

/**
 * OPS-07 · Contrôle : la grille (P7, étape 2), d'après la maquette ControleGrille. Chaque point de
 * la liste du type vaut conforme, à surveiller ou non conforme ; aucun n'a de valeur par défaut
 * (design system, Selecteur). On continue quand tous les points ont une réponse.
 */
export function EtapeGrille({
  code,
  modelName,
  template,
  answers,
  onAnswer,
  onComment,
  onContinue,
}: {
  code: string;
  modelName: string;
  template: InspectionTemplate;
  answers: Readonly<Record<number, Reponse>>;
  onAnswer: (order: number, result: InspectionItemResult) => void;
  onComment: (order: number, comment: string) => void;
  onContinue: () => void;
}) {
  const total = template.items.length;
  const answered = template.items.filter((i) => answers[i.order]).length;
  const complete = answered === total;

  return (
    <>
      <main className="ecran__contenu">
        <div>
          <p className="code texte-doux sans-marge">{code}</p>
          <h2 className="titre-ecran sans-marge">{modelName}</h2>
        </div>
        <p className="surtitre capitales texte-doux sans-marge">
          {`Étape 1 sur 2 · Grille, ${String(answered)} sur ${String(total)}`}
        </p>
        <p className="legende texte-doux sans-marge trace-ligne">
          <Info className="ep-icone" />
          <span>{`${template.sourceLabel}.`}</span>
        </p>
        {template.items.map((item) => (
          <Point
            key={item.order}
            label={item.label}
            answer={answers[item.order]}
            onAnswer={(result) => {
              onAnswer(item.order, result);
            }}
            onComment={(comment) => {
              onComment(item.order, comment);
            }}
          />
        ))}
      </main>
      <footer className="ecran__pied">
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={!complete}
          onClick={onContinue}
        >
          {complete ? 'Continuer' : `Répondre aux ${countPoints(total)} pour continuer`}
        </button>
      </footer>
    </>
  );
}

function Point({
  label,
  answer,
  onAnswer,
  onComment,
}: {
  label: string;
  answer: Reponse | undefined;
  onAnswer: (result: InspectionItemResult) => void;
  onComment: (comment: string) => void;
}) {
  const labelId = useId();
  const commentId = useId();
  return (
    <div className="ep-champ">
      <p id={labelId} className="corps-fort sans-marge">
        {label}
      </p>
      <div className="ep-selecteur ep-selecteur--compact" role="group" aria-labelledby={labelId}>
        {INSPECTION_ITEM_RESULTS.map((result) => (
          <button
            key={result}
            type="button"
            aria-pressed={answer?.result === result}
            onClick={() => {
              onAnswer(result);
            }}
          >
            {ITEM_RESULT_LABELS[result]}
          </button>
        ))}
      </div>
      {answer && answer.result !== 'compliant' && (
        <div className="ep-champ">
          <label className="ep-champ__libelle legende" htmlFor={commentId}>
            {`Précision sur «${NBSP}${label}${NBSP}» (facultatif)`}
          </label>
          <div className="ep-champ__boite">
            <input
              id={commentId}
              type="text"
              value={answer.comment}
              onChange={(e) => {
                onComment(e.target.value);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
