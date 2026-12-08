import { useQuery } from '@tanstack/react-query';
import { useLayoutEffect, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  anomaliesQuery,
  disposalsQuery,
  inspectionsDueQuery,
  outingsQuery,
  reservationRequestsQuery,
  useMe,
} from '../api/queries';
import { FILE_RESERVATIONS_HREF } from '../reservation/texte';
import { FILE_SORTIES_HREF } from '../sortie/texte';
import { revealInRow } from '../ui/rangee';
import { FILE_ANOMALIES_HREF, FILE_REBUTS_HREF } from './texte';

export type FileTravail = 'controles' | 'anomalies' | 'rebuts' | 'sorties' | 'reservations';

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
  // [HYPOTHÈSE H53] Les sorties officielles à venir (P3, P4).
  { file: 'sorties', tab: 'Sorties', title: 'Sorties', href: FILE_SORTIES_HREF },
  // Section 11, P11 étape 5 : les demandes des adhérents, pour qui a `reservation.approve`.
  {
    file: 'reservations',
    tab: 'Réservations',
    title: 'Réservations à accepter',
    href: FILE_RESERVATIONS_HREF,
  },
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
 * OPS-11 · Files de travail : un onglet par file, avec son nombre (demande du club du 05/12,
 * [HYPOTHÈSE H94]), comme les onglets de l'Accueil (composant Onglets). Chaque onglet ouvre
 * l'adresse de sa file ; les flèches gauche et droite passent d'un onglet à l'autre.
 * « Rebuts » n'apparaît que pour l'administrateur et le responsable du matériel (validé le 07/12,
 * [HYPOTHÈSE H144], remplace H48) : l'API le dit (`disposalQueue`). « Réservations » (section 11)
 * n'apparaît qu'avec `reservation.approve`.
 */
export function OngletsFiles({ current }: { current: FileTravail }) {
  const navigate = useNavigate();
  const focusTab = (useLocation().state as TabFocusState | null)?.focusTab === true;
  const me = useMe().data;
  const seesDisposals = me?.disposalQueue ?? false;
  const seesRequests = me?.permissions.includes('reservation.approve') ?? false;
  const counts: Readonly<Record<FileTravail, number | undefined>> = {
    controles: useQuery(inspectionsDueQuery()).data?.items.length,
    anomalies: useQuery(anomaliesQuery()).data?.items.length,
    rebuts: useQuery({ ...disposalsQuery(), enabled: seesDisposals }).data?.items.length,
    sorties: useQuery(outingsQuery()).data?.items.length,
    reservations: useQuery({ ...reservationRequestsQuery(), enabled: seesRequests }).data?.items
      .length,
  };
  const shown = FILES.filter(
    (f) => (f.file !== 'rebuts' || seesDisposals) && (f.file !== 'reservations' || seesRequests),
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
            tabIndex={file === current ? 0 : -1}
            onClick={() => {
              open(file);
            }}
            onKeyDown={onKeyDown}
          >
            {tab}
            {count !== undefined && <span className="onglet__nombre">{count}</span>}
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
