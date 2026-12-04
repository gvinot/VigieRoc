import type { OutingApproval } from '@app/contracts';
import { CalendarDays } from 'lucide-react';
import { useId, useState } from 'react';
import { approveOuting } from '../api/queries';
import { COLON } from '../controle/texte';
import { localToday } from '../today';
import { Feuille } from '../ui/Feuille';
import { Champ, useEnvoi } from './commun';

/**
 * Noter après coup la validation par le président (RM-19), pour une sortie créée sans elle :
 * mêmes champs « Par » et « Le » qu'à la création (maquette SortieCreer). L'API refuse une date
 * future (`outing.approval_in_future`) ; l'écran en montre le message.
 */
export function NoterValidation({
  outingId,
  title,
  onClose,
}: {
  outingId: string;
  title: string;
  onClose: () => void;
}) {
  const base = useId();
  const [by, setBy] = useState('');
  const [on, setOn] = useState<string>(localToday());
  const [errors, setErrors] = useState<{ by?: string; on?: string }>({});
  const envoi = useEnvoi(
    (body: OutingApproval, key: string) => approveOuting(outingId, body, key),
    "La validation n'a pas pu être enregistrée. Vérifiez la connexion, puis enregistrez de nouveau.",
  );

  const send = async () => {
    const name = by.trim();
    const next = {
      ...(name ? {} : { by: 'Saisissez qui a validé.' }),
      ...(on ? {} : { on: 'Choisissez la date.' }),
    };
    setErrors(next);
    if (next.by ?? next.on) return;
    if (
      await envoi.submit({ approvedByName: name, approvedOn: on as OutingApproval['approvedOn'] })
    )
      onClose();
  };
  const described = (key: 'by' | 'on') =>
    errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${base}-${key}-aide` } : {};

  return (
    <Feuille label="Noter la validation" onClose={onClose}>
      <h2 className="titre-section sans-marge">Noter la validation</h2>
      <div className="feuille__section">
        <p className="corps sans-marge">
          {`La validation de « ${title} » par le président${COLON} qui l'a donnée, et quand.`}
        </p>
        <div className="champs-deux">
          <Champ id={`${base}-by`} label="Par" error={errors.by}>
            <div className="ep-champ__boite">
              <input
                id={`${base}-by`}
                type="text"
                autoComplete="off"
                value={by}
                {...described('by')}
                onChange={(e) => {
                  setBy(e.target.value);
                }}
              />
            </div>
          </Champ>
          <Champ id={`${base}-on`} label="Le" error={errors.on}>
            <div className="ep-champ__boite">
              <CalendarDays className="ep-icone" aria-hidden="true" />
              <input
                id={`${base}-on`}
                type="date"
                value={on}
                {...described('on')}
                onChange={(e) => {
                  setOn(e.target.value);
                }}
              />
            </div>
          </Champ>
        </div>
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
          Enregistrer la validation
        </button>
      </div>
    </Feuille>
  );
}
