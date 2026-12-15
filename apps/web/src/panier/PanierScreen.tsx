import type { BasketAction } from '@app/domain';
import type { EquipmentSummary } from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  ClipboardCheck,
  HandHelping,
  Printer,
  Trash2,
  Undo2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { basketQuery, clearBasket, removeFromBasket, useMe } from '../api/queries';
import { controleHref } from '../controle/FileControles';
import type { ControleSerie } from '../controle/serie';
import { etiquettesHref } from '../etiquettes/EtiquettesScreen';
import type { FicheState } from '../fiche/FicheRapideScreen';
import { VerdictIcone } from '../inventaire/InventaireScreen';
import { placeText } from '../inventaire/filtres';
import { VERDICT_LABELS } from '../labels';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { Lieu } from '../ui/Lieu';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useRetour } from '../ui/retour';
import {
  BASKET_ACTION_LABELS,
  countItems,
  PANIER_DEPLACER_HREF,
  PANIER_HREF,
  PANIER_REMISE_HREF,
  type PanierState,
} from './texte';

const ACTION_ICONS: Readonly<Record<BasketAction, LucideIcon>> = {
  loan: HandHelping,
  return: Undo2,
  hand_over: Users,
  move: ArrowRightLeft,
  print_labels: Printer,
  inspect: ClipboardCheck,
};

/**
 * Décisions du 08/12 et du 12/12 (phase B, fin de la section 11, « Panier ») [VALIDÉ le 12/12] :
 * l'écran Panier liste les équipements de la sélection enregistrée, chacun avec son verdict, tel
 * que l'API le donne ; on en retire un, ou on vide tout. Les actions groupées en partent, chacune
 * selon ses permissions (`basketActions` de l'API) : prêter (P5), enregistrer le retour (P6),
 * remettre pour une sortie (P4), déplacer (OPS-10), imprimer les étiquettes (INV-07) et contrôler
 * en file (P7). Chaque équipement garde son verdict : l'action s'applique un par un, ce qui est
 * refusé l'est avec sa raison et reste dans le panier ; ce qui est traité en sort (H199).
 */
export function PanierScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe().data;
  const actions = me?.basketActions ?? [];
  const basket = useQuery({ ...basketQuery(), enabled: actions.length > 0 });
  const items = basket.data?.items;
  const codes = items?.map((i) => i.code) ?? [];
  const [clearing, setClearing] = useState(false);
  const [failure, setFailure] = useState<string>();
  const titleId = useId();
  const leave = useRetour('/inventaire');

  const update = (next: Promise<{ items: EquipmentSummary[] }>) => {
    setFailure(undefined);
    next
      .then((b) => {
        queryClient.setQueryData(basketQuery().queryKey, b);
      })
      .catch(() => {
        setFailure("Le panier n'a pas pu être modifié. Réessayez dans un instant.");
      });
  };

  const run = (action: BasketAction) => {
    const state: PanierState = { basket: codes };
    switch (action) {
      case 'loan':
        void navigate('/pret', { state });
        return;
      case 'return':
        void navigate('/retour', { state });
        return;
      case 'hand_over':
        void navigate(PANIER_REMISE_HREF);
        return;
      case 'move':
        void navigate(PANIER_DEPLACER_HREF);
        return;
      case 'print_labels':
        void navigate(etiquettesHref(codes, true));
        return;
      case 'inspect': {
        // Décision du 12/12 : jamais de contrôle groupé, une file de fiches.
        const [first] = codes;
        if (!first) return;
        const series: ControleSerie = { codes, returnTo: PANIER_HREF, source: 'basket' };
        void navigate(controleHref(first), { state: { access: 'search', series } });
        return;
      }
    }
  };

  return (
    <div className="ecran">
      <EnTete title="Panier" onBack={leave} />
      <main className="ecran__contenu">
        {me && actions.length === 0 ? (
          <p className="corps sans-marge" role="status">
            Votre profil n&apos;a pas de panier&nbsp;: il ne permet aucune action groupée.
          </p>
        ) : basket.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              Le panier n&apos;a pas pu être chargé. Réessayez dans un instant.
            </p>
          </div>
        ) : items === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement du panier…
          </p>
        ) : items.length === 0 ? (
          <div className="pile">
            <p className="corps-fort sans-marge" role="status">
              Le panier est vide.
            </p>
            <p className="corps texte-doux sans-marge">
              Ajoutez des équipements depuis la sélection de l&apos;Inventaire, une fiche, ou le
              scanner en rafale.
            </p>
          </div>
        ) : (
          <>
            <div className="compte-tri">
              <h2 id={titleId} className="surtitre capitales texte-doux sans-marge">
                {countItems(items.length)}
              </h2>
              <button
                type="button"
                className="ep-bouton corps-fort"
                onClick={() => {
                  setClearing(true);
                }}
              >
                <Trash2 className="ep-icone" />
                Tout vider
              </button>
            </div>
            {failure && (
              <div className="ep-message ep-message--stop" role="alert">
                <p className="corps sans-marge">{failure}</p>
              </div>
            )}
            <ul className="liste-groupee" aria-labelledby={titleId}>
              {items.map((item) => (
                <li key={item.id} className="ligne-panier">
                  <Link
                    className="ep-ligne ligne-inventaire"
                    to={`/fiche/${item.code}`}
                    state={{ access: 'swipe' } satisfies FicheState}
                  >
                    <span className="ep-ligne__textes">
                      <span className="ligne-inventaire__tete">
                        <span className="ep-ligne__code">{item.code}</span>{' '}
                        <span className="corps-fort">{item.modelName}</span>
                      </span>
                      <span className="legende">{VERDICT_LABELS[item.verdict.title]}</span>
                      <Lieu color={item.placeColor} className="legende texte-doux">
                        {placeText(item, {})}
                      </Lieu>
                    </span>
                    <VerdictIcone item={item} />
                  </Link>
                  <button
                    type="button"
                    className="ep-bouton ligne-panier__retirer"
                    aria-label={`Retirer ${item.code} du panier`}
                    onClick={() => {
                      update(removeFromBasket(item.code));
                    }}
                  >
                    <X className="ep-icone" />
                  </button>
                </li>
              ))}
            </ul>
            <section className="pile" aria-labelledby={`${titleId}-actions`}>
              <h2 id={`${titleId}-actions`} className="titre-section sans-marge">
                Actions groupées
              </h2>
              <p className="legende texte-doux sans-marge">
                Chaque équipement garde son verdict&nbsp;: ce qui est refusé l&apos;est avec sa
                raison, et reste dans le panier.
              </p>
              {actions.map((action) => {
                const Icon = ACTION_ICONS[action];
                return (
                  <button
                    key={action}
                    type="button"
                    className="ep-bouton ep-bouton--pleine corps-fort"
                    onClick={() => {
                      run(action);
                    }}
                  >
                    <Icon className="ep-icone" />
                    {BASKET_ACTION_LABELS[action]}
                  </button>
                );
              })}
            </section>
          </>
        )}
      </main>
      <BarreNavigation />
      {clearing && (
        <QuitterSaisie
          title="Vider le panier ?"
          stayLabel="Garder le panier"
          leaveLabel="Tout vider"
          onStay={() => {
            setClearing(false);
          }}
          onLeave={() => {
            setClearing(false);
            update(clearBasket());
          }}
        >
          {codes.length === 1
            ? `${codes[0] ?? ''} sortira du panier ; rien d'autre ne change.`
            : `Les ${countItems(codes.length)} sortiront du panier ; rien d'autre ne change.`}
        </QuitterSaisie>
      )}
    </div>
  );
}
