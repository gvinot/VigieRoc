import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, newIdempotencyKey } from '../api/client';
import { chooseTypeChecklist, useInspectionTemplates } from '../api/queries';
import { NBSP } from '../controle/texte';
import { Feuille } from '../ui/Feuille';

/**
 * Demande du 07/12 : un équipement dont la ligne Sécurité dit « Liste de contrôle manquante » (son
 * type, un EPI, n'en a pas), avec equipment.write. Une feuille propose les listes existantes ; la
 * liste choisie va au type, donc à tous ses équipements. Écrire les points d'une nouvelle liste
 * reste sur ordinateur. Le statut affiché ensuite est celui que l'API renvoie.
 */
export function ChoisirListe({ typeId, typeName }: { typeId: string; typeName: string }) {
  const queryClient = useQueryClient();
  const templates = useInspectionTemplates().data ?? [];
  // La feuille s'ouvre sur l'écran, pas dans la piste du glissement, qui défile et se déplace.
  const [open, setOpen] = useState<Element>();
  const [templateId, setTemplateId] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const attempt = useRef<{ templateId: string; key: string }>(undefined);
  const id = useId();
  const title = `Liste de contrôle du type ${typeName}`;

  const send = async () => {
    if (!templateId) {
      setError('Choisissez une liste.');
      return;
    }
    if (attempt.current?.templateId !== templateId) {
      attempt.current = { templateId, key: newIdempotencyKey() };
    }
    setPending(true);
    setError(undefined);
    try {
      await chooseTypeChecklist(typeId, { inspectionTemplateId: templateId }, attempt.current.key);
      setOpen(undefined);
      // Tous les équipements du type changent : leurs fiches et l'inventaire se relisent.
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment-types'] });
    } catch (e) {
      setError(
        e instanceof ApiError
          ? `${e.message}.`
          : "La liste n'a pas pu être enregistrée. Réessayez dans un instant.",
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
          setError(undefined);
          setOpen(e.currentTarget.closest('.ecran') ?? document.body);
        }}
      >
        <ClipboardList className="ep-icone" />
        Choisir la liste de contrôle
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
                {`Le type ${typeName}, un EPI, n'a pas de liste de contrôle. La liste choisie vaut pour tous ses équipements.`}
              </p>
              <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
                <label htmlFor={id} className="ep-champ__libelle legende">
                  Liste de contrôle
                </label>
                <div className="ep-champ__boite">
                  <select
                    id={id}
                    className="corps"
                    value={templateId}
                    aria-describedby={`${id}-aide`}
                    {...(error ? { 'aria-invalid': true } : {})}
                    onChange={(e) => {
                      setTemplateId(e.target.value);
                      setError(undefined);
                    }}
                  >
                    <option value="">Choisir une liste</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {`${t.name} · ${String(t.itemCount)} points`}
                      </option>
                    ))}
                  </select>
                </div>
                <p id={`${id}-aide`} className="ep-champ__aide legende sans-marge">
                  {error ??
                    `Parmi les listes existantes. Écrire les points d'une nouvelle liste${NBSP}: sur ordinateur.`}
                </p>
              </div>
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                disabled={pending}
                onClick={() => void send()}
              >
                {pending ? 'Enregistrement…' : 'Enregistrer la liste'}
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
