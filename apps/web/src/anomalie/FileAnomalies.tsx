import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
import { anomaliesQuery, disposalsQuery, useMe } from '../api/queries';
import { SEVERITY_LABELS } from '../labels';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { OngletsFiles, PanneauFile } from './OngletsFiles';
import {
  SEVERITY_CLASSES,
  anomalieHref,
  disposalAnomalyLine,
  proposedLine,
  queueLine,
  rebutHref,
} from './texte';

/** Une file en attente, en erreur ou vide. */
function EtatFile({ error, empty }: { error: unknown; empty: string | undefined }) {
  if (error) {
    return (
      <div className="ep-message ep-message--stop" role="alert">
        <p className="corps sans-marge">
          La file n&apos;a pas pu être chargée. Réessayez dans un instant.
        </p>
      </div>
    );
  }
  return (
    <p className={`corps sans-marge${empty ? '' : ' texte-doux'}`} role="status">
      {empty ?? 'Chargement de la file…'}
    </p>
  );
}

/**
 * OPS-11 · Files de travail : les anomalies ouvertes (P8, étape 1), d'après la maquette
 * AnomalieFile. L'API les range, les plus graves d'abord, puis les plus anciennes (Q39). Sans
 * permission de décider, la file se lit mais ne s'ouvre pas.
 */
export function FileAnomalies() {
  const navigate = useNavigate();
  const anomalies = useQuery(anomaliesQuery());
  const permissions = useMe().data?.permissions ?? [];
  const canDecide =
    permissions.includes('inspection.record') || permissions.includes('disposal.propose');
  const titleId = useId();
  const items = anomalies.data?.items;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="anomalies" />
      <main className="ecran__contenu">
        <PanneauFile file="anomalies" titleId={titleId}>
          <p className="legende texte-doux sans-marge">
            Les plus graves d&apos;abord, puis les plus anciennes.
          </p>
          {!items || items.length === 0 ? (
            <EtatFile error={anomalies.error} empty={items && 'Aucune anomalie ouverte.'} />
          ) : (
            <ul className="liste-lignes" aria-labelledby={titleId}>
              {items.map((item) => {
                const textes = (
                  <span className="ep-ligne__textes">
                    <span className="ep-ligne__tete">
                      <span className="ep-ligne__code">{`${item.code} · ${item.typeName}`}</span>
                      {item.severity && (
                        <span className={`ep-gravite ${SEVERITY_CLASSES[item.severity]}`}>
                          {SEVERITY_LABELS[item.severity]}
                        </span>
                      )}
                      {item.awaitingDisposal && (
                        <span className="ep-pastille etiquette">Rebut en attente</span>
                      )}
                    </span>
                    <span className="corps-fort">{item.description}</span>
                    <span className="legende texte-doux">{queueLine(item)}</span>
                  </span>
                );
                return (
                  <li key={item.id}>
                    {canDecide ? (
                      <button
                        type="button"
                        className="ep-ligne ligne-bouton"
                        onClick={() => void navigate(anomalieHref(item.id))}
                      >
                        {textes}
                        <ChevronRight className="ep-icone" />
                      </button>
                    ) : (
                      <div className="ep-ligne">{textes}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </PanneauFile>
      </main>
      <BarreNavigation current="operations" />
    </div>
  );
}

/**
 * OPS-11 · Files de travail : les rebuts proposés, en attente d'un administrateur (RM-06), les
 * plus anciens d'abord. La file est celle de l'administrateur et du responsable du matériel
 * (validé le 07/12, [HYPOTHÈSE H144]) ; seul `disposal.approve` valide ou refuse, sur le rebut.
 */
export function FileRebuts() {
  const navigate = useNavigate();
  const me = useMe().data;
  const seesDisposals = me?.disposalQueue ?? false;
  const disposals = useQuery({ ...disposalsQuery(), enabled: seesDisposals });
  const titleId = useId();
  const items = disposals.data?.items;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="rebuts" />
      <main className="ecran__contenu">
        <PanneauFile file="rebuts" titleId={titleId}>
          {me && !seesDisposals ? (
            <p className="corps sans-marge" role="status">
              Seul un administrateur valide un rebut.
            </p>
          ) : (
            <>
              <p className="legende texte-doux sans-marge">Les plus anciens d&apos;abord.</p>
              {!items || items.length === 0 ? (
                <EtatFile error={disposals.error} empty={items && 'Aucun rebut à valider.'} />
              ) : (
                <ul className="liste-lignes" aria-labelledby={titleId}>
                  {items.map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        className="ep-ligne ligne-bouton"
                        onClick={() => void navigate(rebutHref(d.id))}
                      >
                        <span className="ep-ligne__textes">
                          <span className="ep-ligne__code">{`${d.code} · ${d.typeName}`}</span>
                          <span className="corps-fort">{d.reason}</span>
                          <span className="legende texte-doux">
                            {[proposedLine(d), disposalAnomalyLine(d)].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <ChevronRight className="ep-icone" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </PanneauFile>
      </main>
      <BarreNavigation current="operations" />
    </div>
  );
}
