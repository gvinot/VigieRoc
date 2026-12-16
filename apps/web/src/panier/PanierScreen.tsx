import type { BasketAction } from '@app/domain';
import { NomInterne } from '../ui/NomInterne';
import type { EquipmentSummary } from '@app/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  CircleMinus,
  ClipboardCheck,
  HandHelping,
  ListChecks,
  Printer,
  Undo2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { basketQuery, clearBasket, removeFromBasket, useMe } from '../api/queries';
import { controleHref } from '../controle/FileControles';
import { COLON } from '../controle/texte';
import type { ControleSerie } from '../controle/serie';
import { etiquettesHref } from '../etiquettes/EtiquettesScreen';
import type { FicheState } from '../fiche/FicheRapideScreen';
import { VerdictIcone } from '../inventaire/InventaireScreen';
import { placeText } from '../inventaire/filtres';
import { VERDICT_LABELS } from '../labels';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { EnTeteSelection } from '../ui/EnTeteSelection';
import { Lieu } from '../ui/Lieu';
import { QuitterSaisie } from '../ui/QuitterSaisie';
import { useRetour } from '../ui/retour';
import { useAppuiLong } from '../ui/useAppuiLong';
import {
  BASKET_ACTION_LABELS,
  basketSelectionLabel,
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
 *
 * Décisions de Guillaume du 16/12 : le panier s'appelle « Sac » à l'écran. Chaque ligne se retire
 * par un bouton discret à droite ; « Tout vider » est un bouton texte à droite du nombre. Un appui
 * long sur une ligne, ou le bouton de sélection de l'en-tête, ouvre la sélection multiple : les
 * actions groupées ne prennent alors que les cochés (« Prêter 3 »), et « Retirer la sélection »
 * apparaît. [HYPOTHÈSE H212] En sélection, ni le retrait d'une ligne ni « Tout vider ».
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
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  /** La sélection, dans l'ordre du sac ; un équipement sorti du sac n'y est plus. */
  const chosen = codes.filter((c) => selected.has(c));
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
        setFailure("Le sac n'a pas pu être modifié. Réessayez dans un instant.");
        void queryClient.invalidateQueries({ queryKey: basketQuery().queryKey });
      });
  };

  const quitSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const toggle = (code: string) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelected(next);
  };
  // Décision du 16/12 : un appui long sur une ligne ouvre la sélection, cette ligne cochée.
  const appui = useAppuiLong((code) => {
    setFailure(undefined);
    setSelected(new Set([code]));
    setSelecting(true);
  });
  /**
   * « Retirer la sélection » : un retrait par équipement, comme le bouton de chaque ligne, l'un
   * après l'autre ; le sac affiché est la réponse du dernier.
   */
  const removeSelection = () => {
    const removing = chosen;
    quitSelection();
    update(
      removing.reduce<Promise<{ items: EquipmentSummary[] }>>(
        (previous, code) => previous.then(() => removeFromBasket(code)),
        Promise.resolve({ items: [...(items ?? [])] }),
      ),
    );
  };

  const run = (action: BasketAction) => {
    // Décision du 16/12 : en sélection, l'action ne prend que les cochés.
    const target = selecting ? chosen : codes;
    const state: PanierState = { basket: target };
    switch (action) {
      case 'loan':
        void navigate('/pret', { state });
        return;
      case 'return':
        void navigate('/retour', { state });
        return;
      case 'hand_over':
        void navigate(PANIER_REMISE_HREF, { state });
        return;
      case 'move':
        void navigate(PANIER_DEPLACER_HREF, { state });
        return;
      case 'print_labels':
        void navigate(etiquettesHref(target, true));
        return;
      case 'inspect': {
        // Décision du 12/12 : jamais de contrôle groupé, une file de fiches.
        const [first] = target;
        if (!first) return;
        const series: ControleSerie = { codes: target, returnTo: PANIER_HREF, source: 'basket' };
        void navigate(controleHref(first), { state: { access: 'search', series } });
        return;
      }
    }
  };

  const header = selecting ? (
    <EnTeteSelection
      count={chosen.length}
      total={codes.length}
      onQuit={quitSelection}
      onToggleAll={(all) => {
        setSelected(all ? new Set(codes) : new Set());
      }}
    />
  ) : (
    <EnTete
      title="Sac"
      onBack={leave}
      {...(codes.length > 0
        ? {
            action: (
              <button
                type="button"
                className="ep-entete__bouton"
                aria-label="Sélectionner"
                onClick={() => {
                  setFailure(undefined);
                  setSelecting(true);
                }}
              >
                <ListChecks className="ep-icone" />
              </button>
            ),
          }
        : {})}
    />
  );

  return (
    <div className="ecran">
      {header}
      <main className="ecran__contenu">
        {me && actions.length === 0 ? (
          <p className="corps sans-marge" role="status">
            Votre profil n&apos;a pas de sac&nbsp;: il ne permet aucune action groupée.
          </p>
        ) : basket.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              Le sac n&apos;a pas pu être chargé. Réessayez dans un instant.
            </p>
          </div>
        ) : items === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement du sac…
          </p>
        ) : items.length === 0 ? (
          <div className="pile">
            <p className="corps-fort sans-marge" role="status">
              Le sac est vide.
            </p>
            <p className="corps texte-doux sans-marge">
              Ajoutez des équipements depuis la sélection de l&apos;Inventaire, une fiche, ou le
              scanner en rafale.
            </p>
          </div>
        ) : (
          <>
            {/* Décision du 16/12 : « Tout vider », bouton texte, sur la marge droite. */}
            <div className="compte-tri">
              <h2 id={titleId} className="surtitre capitales texte-doux sans-marge">
                {countItems(items.length)}
              </h2>
              {!selecting && (
                <button
                  type="button"
                  className="lien-action corps-fort"
                  onClick={() => {
                    setClearing(true);
                  }}
                >
                  Tout vider
                </button>
              )}
            </div>
            {failure && (
              <div className="ep-message ep-message--stop" role="alert">
                <p className="corps sans-marge">{failure}</p>
              </div>
            )}
            <ul className="liste-groupee" aria-labelledby={titleId}>
              {items.map((item) =>
                selecting ? (
                  <li key={item.id}>
                    <label className="ep-ligne ligne-inventaire appui-long">
                      <input
                        type="checkbox"
                        checked={selected.has(item.code)}
                        onChange={() => {
                          toggle(item.code);
                        }}
                      />
                      <LigneSac item={item} />
                    </label>
                  </li>
                ) : (
                  <li key={item.id} className="ligne-panier">
                    <Link
                      className="ep-ligne ligne-inventaire appui-long"
                      to={`/fiche/${item.code}`}
                      state={{ access: 'swipe' } satisfies FicheState}
                      {...appui(item.code)}
                    >
                      <LigneSac item={item} />
                    </Link>
                    {/* Décision du 16/12 : un retrait discret, de la couleur du texte doux. */}
                    <button
                      type="button"
                      className="ligne-panier__retirer"
                      aria-label={`Retirer ${item.code} du sac`}
                      onClick={() => {
                        update(removeFromBasket(item.code));
                      }}
                    >
                      <CircleMinus className="ep-icone" />
                    </button>
                  </li>
                ),
              )}
            </ul>
            <section className="pile" aria-labelledby={`${titleId}-actions`}>
              <h2 id={`${titleId}-actions`} className="titre-section sans-marge">
                Actions groupées
              </h2>
              <p className="legende texte-doux sans-marge">
                {`${selecting ? 'Seulement les équipements sélectionnés. Chacun' : 'Chaque équipement'} garde son verdict${COLON} ce qui est refusé l'est avec sa raison, et reste dans le sac.`}
              </p>
              {actions.map((action) => {
                const Icon = ACTION_ICONS[action];
                return (
                  <button
                    key={action}
                    type="button"
                    className="ep-bouton ep-bouton--pleine corps-fort"
                    disabled={selecting && chosen.length === 0}
                    onClick={() => {
                      run(action);
                    }}
                  >
                    <Icon className="ep-icone" />
                    {selecting
                      ? basketSelectionLabel(action, chosen.length)
                      : BASKET_ACTION_LABELS[action]}
                  </button>
                );
              })}
              {selecting && (
                <button
                  type="button"
                  className="ep-bouton ep-bouton--pleine corps-fort"
                  disabled={chosen.length === 0}
                  onClick={removeSelection}
                >
                  <CircleMinus className="ep-icone" />
                  Retirer la sélection
                </button>
              )}
            </section>
          </>
        )}
      </main>
      <BarreNavigation />
      {clearing && (
        <QuitterSaisie
          title="Vider le sac ?"
          stayLabel="Garder le sac"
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
            ? `${codes[0] ?? ''} sortira du sac ; rien d'autre ne change.`
            : `Les ${countItems(codes.length)} sortiront du sac ; rien d'autre ne change.`}
        </QuitterSaisie>
      )}
    </div>
  );
}

/** Une ligne du sac : le code, le modèle, le verdict et le lieu, comme dans l'Inventaire. */
function LigneSac({ item }: { item: EquipmentSummary }) {
  return (
    <>
      <span className="ep-ligne__textes">
        <span className="ligne-inventaire__tete">
          <span className="ep-ligne__code">{item.code}</span>{' '}
          <span className="corps-fort">{item.modelName}</span>
        </span>
        {/* Q104 (décision du 16/12) : le nom interne sous le modèle. */}
        <NomInterne name={item.internalName} />
        <span className="legende">{VERDICT_LABELS[item.verdict.title]}</span>
        <Lieu color={item.placeColor} className="legende texte-doux">
          {placeText(item, {})}
        </Lieu>
      </span>
      <VerdictIcone item={item} />
    </>
  );
}
