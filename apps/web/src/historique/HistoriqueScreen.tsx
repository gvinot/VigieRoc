import { useInfiniteQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../api/client';
import { equipmentEventsQuery, useMe, useScan } from '../api/queries';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { useRetour } from '../ui/retour';
import { LigneEvenement } from './LigneEvenement';
import { FILTRES_HISTORIQUE, JOURNAL_AJOUT_SEUL, type FiltreHistorique } from './texte';

const VIDE: Readonly<Record<FiltreHistorique, string>> = {
  tous: 'Aucun événement au journal.',
  controles: 'Aucun contrôle au journal.',
  emprunts: 'Aucun emprunt au journal.',
  corrections: 'Aucune correction : rien n’a été annulé.',
};

/**
 * L'historique d'un équipement sur téléphone (P2, étape 3 ; INV-02, onglet Historique ; OPS-12 ;
 * [HYPOTHÈSE H106]) : un écran enfant de la fiche, titré avec son code, que Retour ramène à la
 * fiche. Une ligne par événement, du plus récent au plus ancien, filtrée par une puce à la fois,
 * comme la maquette FicheComplete. Le journal est en ajout seul (RM-07) : les corrections et ce
 * qu'elles annulent y restent.
 */
export function HistoriqueScreen() {
  const { code = '' } = useParams();
  const back = useRetour();
  const scan = useScan(code);
  const permissions = useMe().data?.permissions ?? [];
  const [filtre, setFiltre] = useState<FiltreHistorique>('tous');
  const titreId = useId();
  const puces = FILTRES_HISTORIQUE;
  const types = puces.find((f) => f.id === filtre)?.types;
  const equipment = scan.data?.equipment;
  const events = useInfiniteQuery({
    ...equipmentEventsQuery(equipment?.id ?? '', types),
    enabled: equipment !== undefined,
  });
  const items = events.data?.pages.flatMap((p) => p.items);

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
      {VIDE[filtre]}
    </p>
  ) : undefined;

  return (
    <div className="ecran">
      <EnTete title={equipment?.code ?? code} isCode onBack={back} />
      <main className="ecran__contenu">
        <div>
          <h2 id={titreId} className="titre-carte sans-marge">
            Historique
          </h2>
          {equipment && <p className="legende texte-doux sans-marge">{equipment.modelName}</p>}
        </div>
        <div className="ep-puces ep-puces--defilement" role="group" aria-label="Filtrer le journal">
          {puces.map((f) => (
            <button
              key={f.id}
              type="button"
              className="ep-puce corps-fort"
              aria-pressed={filtre === f.id}
              onClick={() => {
                setFiltre(f.id);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="legende texte-doux sans-marge">{JOURNAL_AJOUT_SEUL}</p>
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
