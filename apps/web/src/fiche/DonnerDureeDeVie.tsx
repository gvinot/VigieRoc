import type { TypeLifespanCreate } from '@app/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Hourglass } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, newIdempotencyKey } from '../api/client';
import { setTypeLifespan, useEquipmentTypes } from '../api/queries';
import { NBSP } from '../controle/texte';
import { Feuille } from '../ui/Feuille';
import { lifespanText, parseYears } from './dureeDeVie';

type Mode = 'like' | 'notice';

/**
 * Décision du 16/12 ([HYPOTHÈSE H217]) : un équipement dont le type, un EPI créé sur téléphone,
 * n'a aucune durée de vie reste « Non autorisé », date limite inconnue. Avec equipment.write, une
 * feuille lui en donne une : comme un type existant (les types EPI dont l'API donne la durée de
 * vie), ou un nombre d'années depuis la fabrication, d'après la notice du fabricant. La durée va
 * au type, donc à tous ses équipements. Écrire une règle complète reste sur ordinateur. La date
 * limite et le statut affichés ensuite sont ceux que l'API renvoie.
 */
export function DonnerDureeDeVie({ typeId, typeName }: { typeId: string; typeName: string }) {
  const queryClient = useQueryClient();
  const references = (useEquipmentTypes().data ?? []).filter(
    (t) => t.id !== typeId && t.referenceLifespan !== undefined,
  );
  // La feuille s'ouvre sur l'écran, pas dans la piste du glissement, qui défile et se déplace.
  const [open, setOpen] = useState<Element>();
  const [mode, setMode] = useState<Mode>('like');
  const [likeTypeId, setLikeTypeId] = useState('');
  const [years, setYears] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const attempt = useRef<{ body: string; key: string }>(undefined);
  const id = useId();
  const title = `Durée de vie du type ${typeName}`;

  const send = async () => {
    let body: TypeLifespanCreate;
    if (mode === 'like') {
      if (!likeTypeId) {
        setError('Choisissez un type.');
        return;
      }
      body = { likeTypeId };
    } else {
      const parsed = parseYears(years);
      if ('error' in parsed) {
        setError(parsed.error);
        return;
      }
      body = { fromManufactureYears: parsed.years, source: 'manufacturer_notice' };
    }
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      await setTypeLifespan(typeId, body, attempt.current.key);
      setOpen(undefined);
      // Tous les équipements du type changent : leurs fiches et l'inventaire se relisent.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment-types'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e) {
      setFailure(
        e instanceof ApiError
          ? `${e.message}.`
          : "La durée de vie n'a pas pu être enregistrée. Réessayez dans un instant.",
      );
    } finally {
      setPending(false);
    }
  };

  const choose = (next: Mode) => {
    setMode(next);
    setError(undefined);
  };

  return (
    <>
      <button
        type="button"
        className="ep-bouton ep-bouton--pleine corps-fort"
        onClick={(e) => {
          setError(undefined);
          setFailure(undefined);
          setOpen(e.currentTarget.closest('.ecran') ?? document.body);
        }}
      >
        <Hourglass className="ep-icone" />
        Donner une durée de vie
      </button>
      {open &&
        createPortal(
          <Feuille
            label={title}
            onClose={() => {
              if (!pending) setOpen(undefined);
            }}
          >
            <h2 className="titre-section sans-marge">{title}</h2>
            <div className="feuille__section">
              <p className="corps sans-marge">
                {`Le type ${typeName}, un EPI, n'a pas de durée de vie${NBSP}: la date limite de ses équipements est inconnue. La durée choisie vaut pour tous ses équipements.`}
              </p>
              <div className="ep-selecteur" role="group" aria-label="Origine de la durée de vie">
                <button
                  type="button"
                  aria-pressed={mode === 'like'}
                  onClick={() => {
                    choose('like');
                  }}
                >
                  Comme un type existant
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'notice'}
                  onClick={() => {
                    choose('notice');
                  }}
                >
                  D&apos;après la notice
                </button>
              </div>
              {mode === 'like' ? (
                <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
                  <label htmlFor={`${id}-type`} className="ep-champ__libelle legende">
                    Type
                  </label>
                  <div className="ep-champ__boite">
                    <select
                      id={`${id}-type`}
                      className="corps"
                      value={likeTypeId}
                      aria-describedby={`${id}-type-aide`}
                      {...(error ? { 'aria-invalid': true } : {})}
                      onChange={(e) => {
                        setLikeTypeId(e.target.value);
                        setError(undefined);
                      }}
                    >
                      <option value="">Choisir un type</option>
                      {references.map((t) =>
                        t.referenceLifespan ? (
                          <option key={t.id} value={t.id}>
                            {`${t.name} · ${lifespanText(t.referenceLifespan.durations)}`}
                          </option>
                        ) : null,
                      )}
                    </select>
                  </div>
                  <p id={`${id}-type-aide`} className="ep-champ__aide legende sans-marge">
                    {error ?? 'Parmi les types EPI du club qui ont une durée de vie.'}
                  </p>
                </div>
              ) : (
                <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
                  <label htmlFor={`${id}-annees`} className="ep-champ__libelle legende">
                    Années depuis la fabrication
                  </label>
                  <div className="ep-champ__boite">
                    <input
                      id={`${id}-annees`}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={years}
                      aria-describedby={`${id}-annees-aide`}
                      {...(error ? { 'aria-invalid': true } : {})}
                      onChange={(e) => {
                        setYears(e.target.value);
                        setError(undefined);
                      }}
                    />
                    <span aria-hidden="true">ans</span>
                  </div>
                  <p id={`${id}-annees-aide`} className="ep-champ__aide legende sans-marge">
                    {error ??
                      `Source${NBSP}: la notice du fabricant. Une règle complète (stockage, mise en service)${NBSP}: sur ordinateur.`}
                  </p>
                </div>
              )}
              {failure && (
                <div className="ep-message ep-message--stop" role="alert">
                  <p className="corps sans-marge">{failure}</p>
                </div>
              )}
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                disabled={pending}
                onClick={() => void send()}
              >
                {pending ? 'Enregistrement…' : 'Enregistrer la durée de vie'}
              </button>
              <button
                type="button"
                className="ep-bouton ep-bouton--pleine corps-fort"
                disabled={pending}
                onClick={() => {
                  setOpen(undefined);
                }}
              >
                Annuler
              </button>
            </div>
          </Feuille>,
          open,
        )}
    </>
  );
}
