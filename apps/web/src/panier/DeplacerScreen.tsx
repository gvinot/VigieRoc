import type { MovementRecorded } from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CircleCheckBig } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { basketQuery, recordMovements, useMe, useScan, useSites } from '../api/queries';
import { placeLabel } from '../format';
import { EnTete } from '../ui/EnTete';
import { CarreLieu, Lieu } from '../ui/Lieu';
import { COLON } from '../controle/texte';
import { useRetour } from '../ui/retour';
import { RefusesPanier } from './RefusesPanier';
import { basketSubset, countItems, moveRefusalText, PANIER_HREF } from './texte';

/**
 * OPS-10 · Déplacer, l'action groupée du panier (décision du 12/12) : le site, et un emplacement
 * de ce site si on veut, puis « Déplacer ». L'API déplace chaque équipement ou le refuse avec sa
 * raison (`moveRefusal`) ; les déplacés sortent du panier, les refusés y restent (H199). L'écran
 * affiche ce qu'elle répond. Avec `movement.write`. Depuis une sélection du sac (décision du
 * 16/12), seulement les équipements sélectionnés.
 */
export function DeplacerScreen() {
  const me = useMe().data;
  const canMove = me?.basketActions.includes('move') === true;
  const basket = useQuery({ ...basketQuery(), enabled: canMove });
  // Décision du 16/12 : seulement la sélection du sac, si elle est portée par la navigation.
  const codes = basketSubset(useLocation().state, basket.data?.items.map((i) => i.code) ?? []);
  return (
    <Deplacer
      codes={codes}
      canMove={me === undefined ? undefined : canMove}
      fromBasket
      intro={
        codes.length > 0
          ? `Les ${countItems(codes.length)} du sac, chacun avec son verdict${COLON} un équipement emprunté, rebuté ou rattaché à un ensemble n'est pas déplacé.`
          : 'Le sac est vide.'
      }
      parent={PANIER_HREF}
      doneLabel="Retour au sac"
    />
  );
}

/**
 * OPS-10 · Déplacer depuis la fiche (décision du 16/12), avec `movement.write` : le site, et un
 * emplacement si on veut, comme le mouvement groupé du sac. Mêmes règles (`moveRefusal`) : un
 * ensemble emmène ses composants (H198), tout site du registre reçoit du matériel (H202). L'action
 * n'apparaît sur la fiche que si l'API la permet (`move`).
 */
export function DeplacerEquipement() {
  const { code = '' } = useParams();
  const scan = useScan(code).data;
  const equipment = scan?.equipment;
  const place = equipment
    ? placeLabel({ siteName: equipment.siteName, locationName: equipment.locationName })
    : undefined;
  return (
    <Deplacer
      codes={[code]}
      canMove={scan === undefined ? undefined : scan.actions.includes('move')}
      fromBasket={false}
      intro={
        <>
          {place ? `${code}, aujourd'hui à ${place}.` : code}
          {equipment && equipment.components.length > 0
            ? ` Ses ${String(equipment.components.length)} composants le suivent.`
            : ''}
        </>
      }
      parent={`/fiche/${code}`}
      doneLabel="Voir la fiche"
    />
  );
}

/**
 * Le mouvement, du sac ou de la fiche : le site, et un emplacement de ce site si on veut, puis
 * « Déplacer ». L'API déplace chaque équipement ou le refuse avec sa raison ; l'écran affiche ce
 * qu'elle répond.
 */
function Deplacer({
  codes,
  canMove,
  fromBasket,
  intro,
  parent,
  doneLabel,
}: {
  codes: readonly string[];
  /** Inconnu tant que l'API n'a pas répondu. */
  canMove: boolean | undefined;
  fromBasket: boolean;
  intro: ReactNode;
  parent: string;
  doneLabel: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sites = useSites().data ?? [];
  const [siteId, setSiteId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<MovementRecorded>();
  const attempt = useRef<{ body: string; key: string } | undefined>(undefined);
  const ids = { site: useId(), location: useId(), error: useId() };
  const site = sites.find((s) => s.id === siteId);
  const leave = useRetour(parent);

  const submit = async () => {
    if (!siteId) {
      setError('Choisissez le site.');
      return;
    }
    const body = {
      codes: [...codes],
      to: { siteId, ...(locationId ? { locationId } : {}) },
      ...(fromBasket ? { fromBasket: true as const } : {}),
    };
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) {
      attempt.current = { body: serialized, key: newIdempotencyKey() };
    }
    setPending(true);
    setFailure(undefined);
    try {
      setResult(await recordMovements(body, attempt.current.key));
      void queryClient.invalidateQueries({ queryKey: ['basket'] });
      void queryClient.invalidateQueries({ queryKey: ['equipment'] });
      void queryClient.invalidateQueries({ queryKey: ['scan'] });
    } catch (e) {
      setFailure(
        e instanceof ApiError
          ? `${e.message}.`
          : "Le mouvement n'a pas pu être envoyé. Vérifiez la connexion, puis réessayez.",
      );
    } finally {
      setPending(false);
    }
  };

  if (result) {
    return (
      <div className="ecran">
        <EnTete title="Mouvement enregistré" onBack={leave} />
        <main className="ecran__contenu">
          {result.moved.length > 0 && (
            <div className="ep-message ep-message--info" role="status">
              <p className="ep-message__titre corps-fort sans-marge">
                <CircleCheckBig className="ep-icone" />
                {`${result.moved.length > 1 ? `${countItems(result.moved.length)} déplacés` : `${result.moved[0]?.code ?? ''} déplacé`} vers ${placeLabel(result.to)}`}
              </p>
              <ul className="resultat-groupe corps">
                {result.moved.map((m) => (
                  <li key={m.code}>{`${m.code}, depuis ${placeLabel(m.from)}`}</li>
                ))}
              </ul>
            </div>
          )}
          <RefusesPanier
            refused={result.refused.map((r) => ({ code: r.code, text: moveRefusalText(r) }))}
          />
        </main>
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(parent, { replace: true })}
          >
            {doneLabel}
          </button>
        </footer>
      </div>
    );
  }

  return (
    <div className="ecran">
      <EnTete title="Déplacer" onBack={leave} />
      <main className="ecran__contenu">
        {canMove === false ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">Votre profil ne permet pas de déplacer du matériel.</p>
          </div>
        ) : (
          <>
            <p className="corps sans-marge">{intro}</p>
            <div className={`ep-champ${error ? ' ep-champ--erreur' : ''}`}>
              <label htmlFor={ids.site} className="ep-champ__libelle legende">
                Site
              </label>
              <div className="ep-champ__boite">
                {site && <CarreLieu color={site.color} />}
                <select
                  id={ids.site}
                  className="corps"
                  value={siteId}
                  aria-invalid={error ? true : undefined}
                  {...(error ? { 'aria-describedby': ids.error } : {})}
                  onChange={(e) => {
                    setSiteId(e.target.value);
                    setLocationId('');
                    setError(undefined);
                  }}
                >
                  <option value="">Choisir</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              {error && (
                <p id={ids.error} className="ep-champ__aide legende sans-marge">
                  {error}
                </p>
              )}
            </div>
            <div className="ep-champ">
              <label htmlFor={ids.location} className="ep-champ__libelle legende">
                Emplacement (facultatif)
              </label>
              <div className="ep-champ__boite">
                <select
                  id={ids.location}
                  className="corps"
                  value={locationId}
                  disabled={!site || site.locations.length === 0}
                  onChange={(e) => {
                    setLocationId(e.target.value);
                  }}
                >
                  <option value="">Sans emplacement</option>
                  {(site?.locations ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {site && (
              <Lieu
                color={site.locations.find((l) => l.id === locationId)?.color ?? site.color}
                className="legende texte-doux"
              >
                {`Vers ${placeLabel({
                  siteName: site.name,
                  locationName: site.locations.find((l) => l.id === locationId)?.name,
                })}`}
              </Lieu>
            )}
          </>
        )}
      </main>
      {canMove && (
        <footer className="ecran__pied">
          {failure && (
            <div className="ep-message ep-message--stop" role="alert">
              <p className="corps sans-marge">{failure}</p>
            </div>
          )}
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            disabled={pending || codes.length === 0}
            onClick={() => void submit()}
          >
            <ArrowRightLeft className="ep-icone" />
            {fromBasket ? `Déplacer ${countItems(codes.length)}` : 'Déplacer'}
          </button>
        </footer>
      )}
    </div>
  );
}
