/**
 * Ce que partagent les écrans des sorties officielles (P3, P4) : le champ de saisie, l'avancement
 * de la remise (design system, Avancement) et l'envoi d'une écriture avec sa clé d'idempotence.
 */
import type { HandoverProgress } from '@app/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { newIdempotencyKey } from '../api/client';
import { failureText } from '../anomalie/commun';
import type { OutingState } from '@app/domain';
import {
  OUTING_STATE_LABELS,
  OUTING_STATE_TONES,
  progressCount,
  progressTitle,
  typeName,
} from './texte';

/** Décision du 12/12 : la pastille d'état d'une sortie, celui que l'API a calculé. */
export function PastilleEtat({ state }: { state: OutingState }) {
  return (
    <span className={`ep-pastille${OUTING_STATE_TONES[state]}`}>{OUTING_STATE_LABELS[state]}</span>
  );
}

/** Un champ du formulaire, avec son libellé et son aide ou son erreur (design system, Champ). */
export function Champ({
  id,
  label,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  help?: ReactNode;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
      <label htmlFor={id} className="ep-champ__libelle legende">
        {label}
      </label>
      {children}
      {(error ?? help) && (
        <p id={`${id}-aide`} className="ep-champ__aide legende sans-marge">
          {error ?? help}
        </p>
      )}
    </div>
  );
}

/**
 * Décision du 08/12 [VALIDÉ le 08/12] : la case « Sortie officielle » de « Nouvelle sortie »,
 * visible seulement avec `outing.write`. Décochée, la sortie est une sortie perso ([HYPOTHÈSE
 * H175] : cochée par défaut, et changer de case repart d'un formulaire vide).
 */
export function CaseOfficielle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="ep-ligne">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      <span className="ep-ligne__textes">
        <span className="corps-fort">Sortie officielle</span>
        <span className="legende texte-doux">
          {checked
            ? 'Décochez pour une sortie perso, pour un adhérent.'
            : 'Sortie perso : la réservation d’un adhérent.'}
        </span>
      </span>
    </label>
  );
}

/** Où en est la remise, type par type : « 4 sur 6 », une barre, une coche quand tout y est. */
export function Avancement({
  label,
  progress,
  done: doneWord = 'remis',
}: {
  /** « Matériel à remettre », « Matériel remis », « Matériel prêté ». */
  label: string;
  progress: readonly HandoverProgress[];
  /** Le mot d'un type remis sans être réservé : « 3 remis, non réservés », « 3 prêtés… ». */
  done?: 'prêtés' | 'remis';
}) {
  const titleId = useId();
  const done = progress.reduce((n, p) => n + Math.min(p.handedOver, p.reserved), 0);
  const total = progress.reduce((n, p) => n + p.reserved, 0);
  return (
    <section className="sortie-section" aria-labelledby={titleId}>
      <h3 id={titleId} className="surtitre capitales texte-doux sans-marge">
        {progressTitle(label, done, total)}
      </h3>
      <div className="ep-avancement">
        {progress.map((p) => {
          const name = typeName(p.typeName, 2);
          const complete = p.reserved > 0 && p.handedOver >= p.reserved;
          return (
            <div
              key={p.typeId}
              className={`ep-avancement__ligne${complete ? ' ep-avancement__ligne--fini' : ''}`}
            >
              <div className="ep-avancement__tete">
                <span className="corps-fort">{name}</span>
                <span className="ep-avancement__compte corps-fort">
                  {complete && <Check className="ep-icone" aria-hidden="true" />}
                  {progressCount(p, doneWord)}
                </span>
              </div>
              <progress
                aria-label={`${name} : ${progressCount(p, doneWord)}`}
                max={Math.max(p.reserved, 1)}
                value={Math.min(p.handedOver, Math.max(p.reserved, 1))}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Une écriture : la même opération renvoyée garde sa clé d'idempotence, une autre en tire une
 * nouvelle (phase D). Les lectures des sorties et des fiches sont relues ensuite.
 */
export function useEnvoi<B, R>(send: (body: B, key: string) => Promise<R>, fallback: string) {
  const queryClient = useQueryClient();
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  /** `handled` reçoit l'échec d'abord : vrai s'il le traite lui-même, sans message d'échec. */
  const submit = async (
    body: B,
    handled: (error: unknown) => boolean = () => false,
  ): Promise<R | undefined> => {
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      const result = await send(body, attempt.current.key);
      for (const key of [
        'outings',
        'availability',
        'scan',
        'equipment',
        'dashboard',
        'personal-reservations',
        'members',
        'tasks',
        'loans',
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      return result;
    } catch (error) {
      if (!handled(error)) setFailure(failureText(error, fallback));
      return undefined;
    } finally {
      setPending(false);
    }
  };
  return { submit, pending, failure };
}
