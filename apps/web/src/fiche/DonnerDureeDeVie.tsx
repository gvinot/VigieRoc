import { useQueryClient } from '@tanstack/react-query';
import { Hourglass } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, newIdempotencyKey } from '../api/client';
import { setTypeLifespan, useEquipmentTypes } from '../api/queries';
import { NBSP } from '../controle/texte';
import { Feuille } from '../ui/Feuille';
import { ChampsDureeDeVie } from './ChampsDureeDeVie';
import { EMPTY_LIFESPAN, lifespanBody, withoutErrors, type LifespanErrors } from './dureeDeVie';

/**
 * Décision du 16/12 ([HYPOTHÈSE H217]) : un équipement dont le type, un EPI créé sur téléphone,
 * n'a aucune durée de vie reste « Non autorisé », date limite inconnue. Avec equipment.write, une
 * feuille lui en donne une : comme un type existant (les types EPI dont l'API donne la durée de
 * vie), ou d'après la notice du fabricant, depuis la fabrication, depuis la première utilisation,
 * ou les deux ([VALIDÉ le 16/12, Q99]). La durée va au type, donc à tous ses équipements. Écrire une règle complète reste sur ordinateur. La date
 * limite et le statut affichés ensuite sont ceux que l'API renvoie.
 */
export function DonnerDureeDeVie({ typeId, typeName }: { typeId: string; typeName: string }) {
  const queryClient = useQueryClient();
  const references = (useEquipmentTypes().data ?? []).filter(
    (t) => t.id !== typeId && t.referenceLifespan !== undefined,
  );
  // La feuille s'ouvre sur l'écran, pas dans la piste du glissement, qui défile et se déplace.
  const [open, setOpen] = useState<Element>();
  const [draft, setDraft] = useState(EMPTY_LIFESPAN);
  const [errors, setErrors] = useState<LifespanErrors>({});
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const attempt = useRef<{ body: string; key: string }>(undefined);
  const id = useId();
  const title = `Durée de vie du type ${typeName}`;

  const send = async () => {
    const result = lifespanBody(draft, false);
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    const { body } = result;
    if (!body) return;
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

  return (
    <>
      <button
        type="button"
        className="ep-bouton ep-bouton--pleine corps-fort"
        onClick={(e) => {
          setErrors({});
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
              <ChampsDureeDeVie
                idBase={id}
                draft={draft}
                errors={errors}
                references={references}
                onChange={(next, touched) => {
                  setDraft(next);
                  setErrors((e) => withoutErrors(e, touched));
                }}
              />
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
