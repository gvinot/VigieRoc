import { useInfiniteQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { useId, useState } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../api/client';
import { equipmentEventsQuery, useMe, useScan } from '../api/queries';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { revealInRow } from '../ui/rangee';
import { LigneEvenement } from './LigneEvenement';
import {
  FAMILLES_EVENEMENTS,
  JOURNAL_AJOUT_SEUL,
  famillesPresentes,
  type FiltreHistorique,
} from './texte';
import { NomInterne } from '../ui/NomInterne';

const VIDE = 'Aucun événement au journal.';

/**
 * L'historique d'un équipement sur téléphone (P2, étape 3 ; INV-02, onglet Historique ; OPS-12 ;
 * [HYPOTHÈSE H106]) : un écran enfant de la fiche, titré avec son code, que Retour ramène à la
 * fiche. Une ligne par événement, du plus récent au plus ancien, filtrée par une puce à la fois.
 * Demande du 06/12 ([VALIDÉ le 06/12], H110) : « Tous », puis une puce par famille présente dans
 * le journal de l'équipement ; le titre et les puces restent figés au défilement ; la règle du
 * journal passe derrière un bouton i, comme la consigne du verdict. Le journal est en ajout seul
 * (RM-07) : les corrections et ce qu'elles annulent y restent.
 */
export function HistoriqueScreen() {
  const { code = '' } = useParams();
  const back = useRetour();
  const scan = useScan(code);
  const permissions = useMe().data?.permissions ?? [];
  const [filtre, setFiltre] = useState<FiltreHistorique>('tous');
  // La règle est repliée à chaque ouverture, comme la consigne du verdict.
  const [regle, setRegle] = useState(false);
  const titreId = useId();
  const regleId = useId();
  const types = FAMILLES_EVENEMENTS.find((f) => f.id === filtre)?.types;
  const equipment = scan.data?.equipment;
  const events = useInfiniteQuery({
    ...equipmentEventsQuery(equipment?.id ?? '', types),
    enabled: equipment !== undefined,
  });
  // Les types présents dans tout le journal, que l'API donne avec chaque page : lus sur le journal
  // sans filtre (la même requête que « Tous »), pour que les puces restent pendant un chargement.
  const journal = useInfiniteQuery({
    ...equipmentEventsQuery(equipment?.id ?? '', undefined),
    enabled: equipment !== undefined,
  });
  const items = events.data?.pages.flatMap((p) => p.items);
  const presents = journal.data?.pages[0]?.eventTypes;
  const puces = [
    { id: 'tous' as const, label: 'Tous' },
    ...famillesPresentes(presents ?? []).map((f) => ({ id: f.id, label: f.label })),
  ];

  const failure = scan.error ?? events.error;
  const status = failure ? (
    <div className="ep-message ep-message--stop" role="alert">
      <p className="corps sans-marge">
        {failure instanceof ApiError && failure.status === 404
          ? `${failure.message}. Vérifiez le code sur l'étiquette.`
          : "L'historique n'a pas pu être chargé. Réessayez dans un instant."}
      </p>
    </div>
  ) : !items ? (
    <p className="legende texte-doux sans-marge" role="status">
      Chargement de l&apos;historique…
    </p>
  ) : items.length === 0 ? (
    <p className="corps texte-doux sans-marge" role="status">
      {VIDE}
    </p>
  ) : undefined;

  return (
    <div className="ecran">
      <EnTete title={equipment?.code ?? code} isCode onBack={back} />
      <main className="ecran__contenu">
        <div className="historique__tete">
          <div className="historique__titre">
            <div>
              <h2 id={titreId} className="titre-carte sans-marge">
                Historique
              </h2>
              {equipment && <p className="legende texte-doux sans-marge">{equipment.modelName}</p>}
              {/* Réponse du club du 18/12 (suite de Q104) : le nom interne sous le modèle. */}
              <NomInterne name={equipment?.internalName} bloc />
            </div>
            <button
              type="button"
              className="ep-verdict__info historique__info"
              aria-expanded={regle}
              aria-controls={regleId}
              aria-label={
                regle
                  ? 'Masquer la règle du journal : il ne s’efface jamais'
                  : 'Afficher la règle du journal : il ne s’efface jamais'
              }
              onClick={() => {
                setRegle(!regle);
              }}
            >
              <span className="ep-verdict__info-cercle">
                <Info className="ep-icone" />
              </span>
            </button>
          </div>
          <p id={regleId} className="corps sans-marge" hidden={!regle}>
            {JOURNAL_AJOUT_SEUL}
          </p>
          {presents && (
            <div
              className="ep-puces ep-puces--defilement"
              role="group"
              aria-label="Filtrer le journal"
            >
              {puces.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="ep-puce corps-fort"
                  aria-pressed={filtre === f.id}
                  onClick={(e) => {
                    setFiltre(f.id);
                    revealInRow(e.currentTarget);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {status ?? (
          <ol className="historique" aria-labelledby={titreId}>
            {items?.map((e) => (
              <LigneEvenement
                key={e.id}
                event={e}
                code={equipment?.code ?? code}
                permissions={permissions}
              />
            ))}
          </ol>
        )}
        {events.hasNextPage && (
          <button
            type="button"
            className="ep-bouton ep-bouton--pleine corps-fort"
            disabled={events.isFetchingNextPage}
            onClick={() => void events.fetchNextPage()}
          >
            Voir les événements plus anciens
          </button>
        )}
      </main>
      <BarreNavigation current="inventaire" />
    </div>
  );
}
