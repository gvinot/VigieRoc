import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  anomaliesQuery,
  disposalsQuery,
  inspectionsDueQuery,
  outingsQuery,
  useMe,
} from '../api/queries';
import { FILE_SORTIES_HREF } from '../sortie/texte';
import { FILE_ANOMALIES_HREF, FILE_REBUTS_HREF } from './texte';

export type FileTravail = 'controles' | 'anomalies' | 'rebuts' | 'sorties';

const FILES: readonly { file: FileTravail; label: string; href: string }[] = [
  { file: 'controles', label: 'Contrôles à faire', href: '/operations' },
  { file: 'anomalies', label: 'Anomalies', href: FILE_ANOMALIES_HREF },
  { file: 'rebuts', label: 'Rebuts à valider', href: FILE_REBUTS_HREF },
  // [HYPOTHÈSE H53] Les sorties officielles à venir (P3, P4).
  { file: 'sorties', label: 'Sorties', href: FILE_SORTIES_HREF },
];

/**
 * OPS-11 · Files de travail : une puce par file, avec son nombre (maquette AnomalieFile).
 * [HYPOTHÈSE H48] « Rebuts à valider » n'apparaît qu'avec `disposal.approve` : seul un
 * administrateur valide un rebut (RM-06).
 */
export function OngletsFiles({ current }: { current: FileTravail }) {
  const navigate = useNavigate();
  const canApprove = useMe().data?.permissions.includes('disposal.approve') ?? false;
  const counts: Readonly<Record<FileTravail, number | undefined>> = {
    controles: useQuery(inspectionsDueQuery()).data?.items.length,
    anomalies: useQuery(anomaliesQuery()).data?.items.length,
    rebuts: useQuery({ ...disposalsQuery(), enabled: canApprove }).data?.items.length,
    sorties: useQuery(outingsQuery()).data?.items.length,
  };
  return (
    <div className="ep-puces ep-puces--defilement" role="group" aria-label="Files de travail">
      {FILES.filter((f) => f.file !== 'rebuts' || canApprove).map(({ file, label, href }) => {
        const count = counts[file];
        return (
          <button
            key={file}
            type="button"
            className="ep-puce corps-fort"
            aria-pressed={file === current}
            onClick={() => {
              if (file !== current) void navigate(href, { replace: true });
            }}
          >
            {label}
            {count !== undefined && <span className="ep-puce__nombre">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
