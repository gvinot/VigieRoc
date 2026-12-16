import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Backpack, Check, OctagonX } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../api/client';
import { addToBasket, basketQuery, scanQuery, useMe } from '../api/queries';
import { ficheHref, type FicheState } from '../fiche/FicheRapideScreen';
import { VERDICT_LABELS } from '../labels';
import { countItems, PANIER_HREF } from '../panier/texte';
import { BarreNavigation } from '../ui/BarreNavigation';
import { useRetour } from '../ui/retour';
import { ModeScan, type ScanMode } from './ModeScan';
import { signalScan } from './signal';
import { VueScan } from './VueScan';

/** La raison d'un code refusé, au scan comme à la saisie. */
export function scanFailureText(error: unknown, typed: boolean): string {
  if (error instanceof ApiError && error.code === 'scan.unknown_code') {
    return `${error.message}. Vérifiez le code sur l'étiquette.`;
  }
  if (error instanceof ApiError && error.code === 'scan.invalid_code') {
    return typed
      ? `${error.message}. Saisissez le code de l'étiquette, par exemple BAU-00142.`
      : "Ce QR n'est pas une étiquette du club.";
  }
  if (error instanceof ApiError && error.code === 'auth.forbidden') {
    return "Votre profil ne permet pas d'ouvrir les fiches.";
  }
  return "La fiche n'a pas pu être chargée. Réessayez dans un instant.";
}

/** La réponse au dernier scan en rafale (design system, RetourScan) : elle reste jusqu'au suivant. */
interface Feedback {
  readonly kind: 'accepted' | 'refused';
  readonly title: string;
  readonly text: string;
}

/** Le mode du scanner, dans l'adresse : il se retrouve en revenant du panier. */
const MODE_PARAM = 'mode';

/**
 * OPS-01 : scanner un QR du club, ou saisir le code, pour ouvrir la fiche rapide : le scan simple
 * reste le geste pour ouvrir une fiche. Depuis le 07/12, l'application s'ouvre sur l'Accueil ; le
 * scanner reste le bouton central de la barre du bas.
 *
 * Décision du 12/12 (« Panier ») : « En rafale » ajoute chaque équipement scanné au panier, avec
 * la réponse habituelle du scan, son verdict, un son et une vibration ([HYPOTHÈSE H207]), puis
 * « Voir le panier ». Il ne mène plus au retour, qui part d'Opérations, de la fiche ou du panier.
 * Le sélecteur « Unitaire / En rafale » s'affiche pour qui a au moins une action groupée
 * (`basketActions`), plus seulement avec `loan.write` (modifie H168).
 */
export function ScannerScreen() {
  const navigate = useNavigate();
  const me = useMe().data;
  const [params, setParams] = useSearchParams();
  // Demande du 06/12 (H99) : le scanner a Retour ; ouvert directement, il mène à l'Accueil, ou à
  // l'Inventaire pour un adhérent sans autre rôle, dont la barre n'a pas d'Accueil (H168).
  const back = useRetour(me?.memberInterface ? '/inventaire' : undefined);
  const hasBasket = (me?.basketActions.length ?? 0) > 0;
  const mode: ScanMode = hasBasket && params.get(MODE_PARAM) === 'rafale' ? 'rafale' : 'unitaire';
  const queryClient = useQueryClient();
  const basket = useQuery({ ...basketQuery(), enabled: mode === 'rafale' }).data;
  const [feedback, setFeedback] = useState<Feedback>();

  /** Ouvre la fiche, ou rend la raison du refus. */
  const resolve = async (raw: string, typed: boolean): Promise<string | undefined> => {
    try {
      // Un scan veut l'état de maintenant : pas de réponse en cache.
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      const code = data.equipment.code;
      queryClient.setQueryData(scanQuery(code).queryKey, data);
      const state: FicheState = { access: 'scan' };
      void navigate(ficheHref(code), { state });
      return undefined;
    } catch (error) {
      return scanFailureText(error, typed);
    }
  };

  /** En rafale : ajoute l'équipement au panier, ou rend la raison du refus. */
  const addScanned = async (raw: string, typed: boolean): Promise<string | undefined> => {
    try {
      const data = await queryClient.query({ ...scanQuery(raw), staleTime: 0 });
      const eq = data.equipment;
      const added = await addToBasket([eq.code], newIdempotencyKey());
      queryClient.setQueryData(basketQuery().queryKey, added.basket);
      signalScan('accepted');
      setFeedback({
        kind: 'accepted',
        title: `${eq.code} · ${VERDICT_LABELS[eq.verdict.title]}`,
        text: added.alreadyIn.includes(eq.code)
          ? `${eq.modelName} · déjà dans le sac`
          : eq.modelName,
      });
      return undefined;
    } catch (error) {
      const text = scanFailureText(error, typed);
      signalScan('refused');
      setFeedback({ kind: 'refused', title: 'Code refusé', text });
      return text;
    }
  };

  const selector = hasBasket && (
    <ModeScan
      mode={mode}
      onChange={(next) => {
        setFeedback(undefined);
        setParams(next === 'rafale' ? { [MODE_PARAM]: 'rafale' } : {}, { replace: true });
      }}
    />
  );
  const count = basket?.items.length ?? 0;

  return (
    <div className="ecran">
      {mode === 'unitaire' ? (
        <VueScan
          onBack={back}
          resolve={resolve}
          pendingText="Ouverture de la fiche…"
          failureTitle="Fiche non ouverte"
          submitLabel="Ouvrir la fiche"
          mode={selector}
        />
      ) : (
        <VueScan
          onBack={back}
          resolve={addScanned}
          pendingText="Ajout au sac…"
          failureTitle="Équipement non ajouté"
          submitLabel="Ajouter au sac"
          mode={selector}
          burst={{
            counter: count > 0 ? `${countItems(count)} dans le sac` : undefined,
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
            action: count > 0 && (
              <button
                type="button"
                className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
                onClick={() => void navigate(PANIER_HREF)}
              >
                <Backpack className="ep-icone" />
                {`Voir le sac (${String(count)})`}
              </button>
            ),
          }}
        />
      )}
      <BarreNavigation />
    </div>
  );
}
