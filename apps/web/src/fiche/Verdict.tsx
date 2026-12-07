import type { EquipmentDetail } from '@app/contracts';
import {
  ArchiveX,
  CalendarClock,
  CalendarX,
  Calculator,
  Check,
  ChevronRight,
  CircleCheck,
  CircleCheckBig,
  History,
  Hourglass,
  Info,
  OctagonX,
  TriangleAlert,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { VERDICT_LABELS } from '../labels';
import {
  VERDICT_FAMILIES,
  verdictInstruction,
  verdictTrace,
  type TraceLine,
  type VerdictFamily,
} from './verdictText';

const FAMILY_CLASS: Readonly<Record<VerdictFamily, string>> = {
  ok: '',
  proche: 'ep-verdict--proche',
  neutre: 'ep-verdict--neutre',
  attente: 'ep-verdict--attente',
  stop: 'ep-verdict--stop',
  rebute: 'ep-verdict--rebute',
};

/** Une gravité, une forme (composant Icones). */
export const FAMILY_ICON: Readonly<Record<VerdictFamily, LucideIcon>> = {
  ok: CircleCheckBig,
  proche: Hourglass,
  neutre: CircleCheck,
  attente: TriangleAlert,
  stop: OctagonX,
  rebute: ArchiveX,
};

const TRACE_ICON: Readonly<Record<TraceLine['kind'], LucideIcon>> = {
  person: UserRound,
  automatic: Calculator,
  valid_until: CalendarClock,
  cautious: CalendarX,
};

function Reponse({ question, oui }: { question: string; oui: boolean }) {
  return (
    <div className="ep-verdict__reponse">
      <dt className="ep-verdict__question legende">{question}</dt>
      <dd className={`ep-verdict__valeur corps-fort${oui ? ' ep-verdict__valeur--oui' : ''}`}>
        {oui ? <Check className="ep-icone" /> : <X className="ep-icone" />}
        {oui ? 'Oui' : 'Non'}
      </dd>
    </div>
  );
}

/**
 * La carte qui ouvre la fiche (design system, Verdict) : le bandeau, les deux réponses, la trace.
 * Le verdict est celui de l'API ; la carte ne fait que le montrer.
 */
export function Verdict({
  equipment,
  afterScan,
  historyHref,
}: {
  equipment: EquipmentDetail;
  /** La fiche s'ouvre juste après un scan : le bandeau apparaît en 200 ms. */
  afterScan: boolean;
  historyHref: string;
}) {
  const { verdict } = equipment;
  const family = VERDICT_FAMILIES[verdict.title];
  const Icon = FAMILY_ICON[family];
  // La consigne est repliée à chaque ouverture de fiche : l'état n'est pas retenu.
  const [open, setOpen] = useState(false);
  const instructionId = useId();
  const trace = verdictTrace(equipment);

  const classes = ['ep-verdict', FAMILY_CLASS[family], afterScan ? 'ep-verdict--scan' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <section className={classes} aria-label="Verdict">
      <div className="ep-verdict__bandeau" role="status">
        <div className="ep-verdict__ligne">
          <Icon className="ep-icone" />
          <p className="ep-verdict__titre verdict">{VERDICT_LABELS[verdict.title]}</p>
          <button
            type="button"
            className="ep-verdict__info"
            aria-expanded={open}
            aria-controls={instructionId}
            aria-label={open ? 'Masquer la consigne' : 'Afficher la consigne'}
            onClick={() => {
              setOpen(!open);
            }}
          >
            <span className="ep-verdict__info-cercle">
              <Info className="ep-icone" />
            </span>
          </button>
        </div>
        <p className="ep-verdict__consigne corps" id={instructionId} hidden={!open}>
          {verdictInstruction(equipment)}
        </p>
      </div>
      <dl className="ep-verdict__reponses">
        <Reponse question="Utiliser" oui={verdict.usable} />
        <Reponse question="Prêter" oui={verdict.loanable} />
      </dl>
      {trace.length > 0 && (
        <ul className="ep-verdict__trace legende">
          {trace.map((line) => {
            const TraceIcon = TRACE_ICON[line.kind];
            const content = (
              <>
                {line.also && 'Aussi : '}
                {line.who && <strong>{line.who}</strong>}
                {line.who && ' · '}
                {line.text}
              </>
            );
            return (
              <li key={`${line.kind}-${line.text}`}>
                <TraceIcon className="ep-icone" />
                {line.completes ? (
                  // Demande du club du 06/12 (H124) : avec equipment.write, la ligne ouvre la
                  // saisie de ce qui manque ; sans, elle reste du texte.
                  <Link
                    className="ep-verdict__trace-lien"
                    to={`/equipement/${equipment.code}/completer`}
                  >
                    {content}
                  </Link>
                ) : (
                  <span>{content}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Link className="ep-verdict__lien corps-fort" to={historyHref}>
        <History className="ep-icone" />
        Voir l&apos;historique
        <ChevronRight className="ep-icone" />
      </Link>
    </section>
  );
}
