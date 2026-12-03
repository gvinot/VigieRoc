import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ScanLine } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
import { inspectionsDueQuery, useMe } from '../api/queries';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import { dueText } from './texte';

export const FILE_HREF = '/operations';
export const SCAN_CONTROLE_HREF = '/controle';
export const controleHref = (code: string) => `/equipement/${code}/controle`;

/**
 * OPS-11 · Files de travail : contrôles à faire (P7, étape 1), d'après la maquette ControleFile.
 * La file vient de l'API, les plus anciennes échéances d'abord. Sans la permission d'enregistrer
 * un contrôle (habilitation EPI), la file se lit mais ne s'ouvre pas : une action sans permission
 * n'apparaît pas (phase B, section 2). Les autres files viendront avec leurs parcours.
 */
export function FileControles() {
  const navigate = useNavigate();
  const due = useQuery(inspectionsDueQuery());
  const me = useMe().data;
  const canInspect = me?.permissions.includes('inspection.record') ?? false;
  const titleId = useId();
  const items = due.data?.items;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" />
      <main className="ecran__contenu">
        <div className="ep-puces ep-puces--defilement" role="group" aria-label="Files de travail">
          <button type="button" className="ep-puce corps-fort" aria-pressed="true">
            Contrôles à faire
            {items && <span className="ep-puce__nombre">{items.length}</span>}
          </button>
        </div>
        <p id={titleId} className="legende texte-doux sans-marge">
          Les plus anciennes échéances d&apos;abord.
        </p>
        {due.error ? (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">
              La file n&apos;a pas pu être chargée. Réessayez dans un instant.
            </p>
          </div>
        ) : items === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Chargement de la file…
          </p>
        ) : items.length === 0 ? (
          <p className="corps sans-marge" role="status">
            Aucun contrôle à faire.
          </p>
        ) : (
          <ul className="liste-lignes" aria-labelledby={titleId}>
            {items.map((item) => {
              const textes = (
                <span className="ep-ligne__textes">
                  <span className="ep-ligne__code">{item.code}</span>
                  <span className="corps-fort">{item.modelName}</span>
                  <span className="legende texte-doux">{dueText(item)}</span>
                </span>
              );
              return (
                <li key={item.equipmentId}>
                  {canInspect ? (
                    <button
                      type="button"
                      className="ep-ligne ligne-bouton"
                      onClick={() => {
                        void navigate(controleHref(item.code), { state: { access: 'search' } });
                      }}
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
      </main>
      {canInspect && (
        <footer className="ecran__pied">
          <button
            type="button"
            className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
            onClick={() => void navigate(SCAN_CONTROLE_HREF)}
          >
            <ScanLine className="ep-icone" />
            Scanner pour contrôler
          </button>
        </footer>
      )}
      <BarreNavigation current="operations" />
    </div>
  );
}
