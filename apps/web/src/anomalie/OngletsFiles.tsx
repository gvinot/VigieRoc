import { useQuery } from '@tanstack/react-query';
import { useLayoutEffect, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { tasksQuery, useMe } from '../api/queries';
import { nomATraiter, PastilleNombre } from '../ui/NombreATraiter';
import { FILE_SORTIES_HREF } from '../sortie/texte';
import { revealInRow } from '../ui/rangee';
import { FILE_ANOMALIES_HREF, FILE_REBUTS_HREF } from './texte';

export type FileTravail = 'controles' | 'anomalies' | 'rebuts' | 'sorties';

/**
 * Chaque file : le nom court de son onglet, et le nom complet, titre de sa liste (demande du club
 * du 05/12).
 */
const FILES: readonly { file: FileTravail; tab: string; title: string; href: string }[] = [
  { file: 'controles', tab: 'Contrôles', title: 'Contrôles à faire', href: '/operations' },
  // Phase B, OPS-11 : « anomalies ouvertes » ; l'onglet garde le nom court.
  {
    file: 'anomalies',
    tab: 'Anomalies',
    title: 'Anomalies ouvertes',
    href: FILE_ANOMALIES_HREF,
  },
  { file: 'rebuts', tab: 'Rebuts', title: 'Rebuts à valider', href: FILE_REBUTS_HREF },
  // [HYPOTHÈSE H53] Les sorties à venir (P3, P4) ; depuis le 08/12, officielles et perso, et les
  // demandes à accepter dans un filtre (H174) : l'onglet « Réservations » a disparu.
  { file: 'sorties', tab: 'Sorties', title: 'Sorties', href: FILE_SORTIES_HREF },
];

const PANEL_ID = 'file-travail';
/**
 * Une flèche ouvre la file voisine, qui est une autre adresse : ses onglets sont de nouveaux
 * éléments. L'adresse le dit, et le focus passe à l'onglet ouvert.
 */
interface TabFocusState {
  readonly focusTab?: boolean;
}
const tabId = (file: FileTravail) => `onglet-${file}`;
function fileOf(file: FileTravail) {
  const found = FILES.find((f) => f.file === file);
  if (!found) throw new Error(`File inconnue : ${file}`);
  return found;
}

/**
 * OPS-11 · Files de travail : un onglet par file, comme les onglets de l'Accueil (composant
 * Onglets). Décision du 12/12 [VALIDÉ le 12/12], qui remplace le nombre de chaque liste (H94) :
 * la pastille de nombre dit ce qui attend une action de l'utilisateur, calculé par l'API
 * (`tasks`) ; rien à 0. Le nombre fait partie du nom de l'onglet (« Contrôles, 4 à traiter »).
 * Décision de Guillaume du 15/12 (Q86, remplace H195) : « Rebuts » compte les rebuts à valider,
 * pour qui a `disposal.approve`. Chaque onglet ouvre l'adresse de sa file ; les flèches gauche et
 * droite passent d'un onglet à l'autre.
 * « Rebuts » n'apparaît que pour l'administrateur et le responsable du matériel (validé le 07/12,
 * [HYPOTHÈSE H144], remplace H48) : l'API le dit (`disposalQueue`). « Contrôles » n'apparaît
 * qu'avec une habilitation EPI valide ce jour (décision du 08/12, [HYPOTHÈSE H170]) : l'API le dit
 * (`inspectionQueue`).
 */
export function OngletsFiles({ current }: { current: FileTravail }) {
  const navigate = useNavigate();
  const focusTab = (useLocation().state as TabFocusState | null)?.focusTab === true;
  const me = useMe().data;
  const seesDisposals = me?.disposalQueue ?? false;
  const seesInspections = me?.inspectionQueue ?? false;
  const tasks = useQuery(tasksQuery()).data;
  const counts: Readonly<Record<FileTravail, number | undefined>> = {
    controles: tasks?.inspections,
    anomalies: tasks?.anomalies,
    rebuts: tasks?.disposals,
    sorties: tasks?.outings,
  };
  const shown = FILES.filter(
    (f) => (f.file !== 'rebuts' || seesDisposals) && (f.file !== 'controles' || seesInspections),
  );

  // Quatre onglets ne tiennent pas sur 390 px : la rangée défile (composant Onglets), et l'onglet
  // de la file ouverte s'y montre en entier.
  useLayoutEffect(() => {
    const tab = document.getElementById(tabId(current));
    if (!tab) return;
    if (focusTab) tab.focus();
    revealInRow(tab);
  }, [current, shown.length, focusTab]);

  const open = (file: FileTravail, state?: TabFocusState) => {
    if (file !== current) void navigate(fileOf(file).href, { replace: true, state });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const at = shown.findIndex((f) => f.file === current);
    const step = e.key === 'ArrowRight' ? 1 : -1;
    const next = shown[(at + step + shown.length) % shown.length];
    if (!next) return;
    open(next.file, { focusTab: true });
  };

  return (
    <div
      className="ep-onglets onglets-pleins onglets-files"
      role="tablist"
      aria-label="Files de travail"
    >
      {shown.map(({ file, tab }) => {
        const count = counts[file];
        return (
          <button
            key={file}
            type="button"
            role="tab"
            id={tabId(file)}
            aria-selected={file === current}
            aria-controls={PANEL_ID}
            aria-label={nomATraiter(tab, count)}
            tabIndex={file === current ? 0 : -1}
            onClick={() => {
              open(file);
            }}
            onKeyDown={onKeyDown}
          >
            {tab}
            {count !== undefined && <PastilleNombre count={count} className="onglet__nombre" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Le panneau de l'onglet : le titre de la liste, son nom complet (« Contrôles à faire »), puis le
 * contenu de la file. `titleId` nomme la liste.
 */
export function PanneauFile({
  file,
  titleId,
  children,
}: {
  file: FileTravail;
  titleId: string;
  children: ReactNode;
}) {
  return (
    <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(file)} className="panneau-file">
      <h2 id={titleId} className="titre-section sans-marge">
        {fileOf(file).title}
      </h2>
      {children}
    </div>
  );
}
