import { useQuery } from '@tanstack/react-query';
import { NomInterne } from '../ui/NomInterne';
import { ChevronRight, ListChecks, ScanLine } from 'lucide-react';
import { useId } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { inspectionsDueQuery, useMe } from '../api/queries';
import { BarreNavigation } from '../ui/BarreNavigation';
import { OngletsFiles, PanneauFile } from '../anomalie/OngletsFiles';
import { FILE_ANOMALIES_HREF } from '../anomalie/texte';
import { EnTete } from '../ui/EnTete';
import type { ControleSerie } from './serie';
import { dueText } from './texte';

export const FILE_HREF = '/operations';
export const SCAN_CONTROLE_HREF = '/controle';
export const controleHref = (code: string) => `/equipement/${code}/controle`;

/**
 * OPS-11 · Files de travail : contrôles à faire (P7, étape 1), d'après la maquette ControleFile.
 * La file vient de l'API, les plus anciennes échéances d'abord. Sans la permission d'enregistrer
 * un contrôle (habilitation EPI), la file se lit mais ne s'ouvre pas : une action sans permission
 * n'apparaît pas (phase B, section 2). Les anomalies et les rebuts à valider ont leur file (P8).
 * Un équipement dont le rebut est proposé reste dans la file, avec la mention « Rebut en attente »,
 * sans ouvrir le contrôle, qui serait refusé ([HYPOTHÈSE H68]).
 *
 * Décision du 08/12 ([HYPOTHÈSE H170]) : sans habilitation EPI valide ce jour, l'onglet est masqué
 * (`inspectionQueue` de l'API) ; Opérations s'ouvre alors sur les anomalies.
 */
export function FileControles() {
  const navigate = useNavigate();
  const me = useMe().data;
  const due = useQuery({ ...inspectionsDueQuery(), enabled: me?.inspectionQueue === true });
  const canInspect = me?.permissions.includes('inspection.record') ?? false;
  const titleId = useId();
  const items = due.data?.items;
  const openable = (items ?? []).filter((i) => !i.disposalProposed).map((i) => i.code);
  const controlQueue = () => {
    const [first] = openable;
    if (first === undefined) return;
    const series: ControleSerie = { codes: openable, returnTo: FILE_HREF, source: 'queue' };
    void navigate(controleHref(first), { state: { access: 'search', series } });
  };

  if (me && !me.inspectionQueue) return <Navigate to={FILE_ANOMALIES_HREF} replace />;

  return (
    <div className="ecran">
      <EnTete title="Files de travail" racine />
      <OngletsFiles current="controles" />
      <main className="ecran__contenu">
        <PanneauFile file="controles" titleId={titleId}>
          <p className="legende texte-doux sans-marge">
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
                    <span className="ep-ligne__tete">
                      <span className="ep-ligne__code">{item.code}</span>
                      {item.disposalProposed && (
                        <span className="ep-pastille etiquette">Rebut en attente</span>
                      )}
                    </span>
                    <span className="corps-fort">{item.modelName}</span>
                    {/* Q104 (décision du 16/12) : le nom interne sous le modèle. */}
                    <NomInterne name={item.internalName} />
                    <span className="legende texte-doux">{dueText(item)}</span>
                  </span>
                );
                return (
                  <li key={item.equipmentId}>
                    {canInspect && !item.disposalProposed ? (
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
        </PanneauFile>
      </main>
      {canInspect && (
        <footer className="ecran__pied">
          {openable.length > 1 && (
            <button
              type="button"
              className="ep-bouton ep-bouton--pleine corps-fort"
              onClick={controlQueue}
            >
              <ListChecks className="ep-icone" />
              Contrôler la file
            </button>
          )}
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
