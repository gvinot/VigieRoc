import type { AlertsResponse, DashboardSummary } from '@app/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  CalendarPlus,
  ChevronRight,
  ClipboardCheck,
  FilePenLine,
  Hourglass,
  Link2,
  MessageSquareWarning,
  Package,
  type LucideIcon,
} from 'lucide-react';
import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  alertsQuery,
  dashboardSummaryQuery,
  useEquipmentTypes,
  useSites,
  type DashboardScope,
} from '../api/queries';
import { COLON } from '../controle/texte';
import { inventoryHref } from '../inventaire/filtres';
import { BarreNavigation } from '../ui/BarreNavigation';
import { EnTete } from '../ui/EnTete';
import {
  ALERT_SEVERITY_CLASSES,
  ALERT_SEVERITY_LABELS,
  alertLabel,
  anomaliesBySeverityText,
  formatCount,
} from './texte';

type Onglet = 'indicateurs' | 'alertes';
const ONGLETS: readonly { key: Onglet; label: string }[] = [
  { key: 'indicateurs', label: 'Indicateurs' },
  { key: 'alertes', label: 'Alertes' },
];

/**
 * TDB-01 · Accueil sur téléphone (P1), d'après AccueilMobile et AccueilAlertesMobile : deux
 * onglets, Indicateurs d'abord, et les filtres Site et Catégorie communs aux deux. Onglet et filtres
 * vivent dans l'adresse : le retour depuis l'inventaire les retrouve. Chaque nombre vient de l'API ;
 * l'écran n'en calcule aucun.
 */
export function AccueilScreen() {
  const [params, setParams] = useSearchParams();
  const onglet: Onglet = params.get('onglet') === 'alertes' ? 'alertes' : 'indicateurs';
  const scope: DashboardScope = {
    siteId: params.get('siteId') ?? undefined,
    categoryId: params.get('categoryId') ?? undefined,
  };
  const ids = { tabs: useId(), panel: useId() };

  const update = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const choose = (key: Onglet) => {
    update('onglet', key === 'alertes' ? key : undefined);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = onglet === 'alertes' ? 'indicateurs' : 'alertes';
    choose(other);
    document.getElementById(`${ids.tabs}-${other}`)?.focus();
  };

  return (
    <div className="ecran">
      <EnTete title="Accueil" />
      <div className="ep-onglets onglets-pleins" role="tablist" aria-label="Accueil">
        {ONGLETS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${ids.tabs}-${key}`}
            aria-selected={onglet === key}
            aria-controls={ids.panel}
            tabIndex={onglet === key ? 0 : -1}
            onClick={() => {
              choose(key);
            }}
            onKeyDown={onKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      <main className="ecran__contenu">
        <Filtres scope={scope} onChange={update} />
        <div role="tabpanel" id={ids.panel} aria-labelledby={`${ids.tabs}-${onglet}`}>
          {onglet === 'indicateurs' ? <Indicateurs scope={scope} /> : <Alertes scope={scope} />}
        </div>
      </main>
      <BarreNavigation current="accueil" />
    </div>
  );
}

/**
 * Site et Catégorie. [HYPOTHÈSE H29] Les catégories sont celles des types d'équipement
 * (GET /equipment-types) : le contrat v0 n'a pas de liste des catégories.
 */
function Filtres({
  scope,
  onChange,
}: {
  scope: DashboardScope;
  onChange: (key: string, value: string | undefined) => void;
}) {
  const sites = useSites().data ?? [];
  const types = useEquipmentTypes().data ?? [];
  const categories = [...new Map(types.map((t) => [t.categoryId, t.categoryName])).entries()];
  const ids = { site: useId(), category: useId() };
  return (
    <div className="filtres-accueil">
      <div className="filtre-liste">
        <label htmlFor={ids.site} className="legende texte-doux">
          Site
        </label>
        <select
          id={ids.site}
          className="corps-fort"
          value={scope.siteId ?? ''}
          onChange={(e) => {
            onChange('siteId', e.target.value || undefined);
          }}
        >
          <option value="">Tous</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="filtre-liste">
        <label htmlFor={ids.category} className="legende texte-doux">
          Catégorie
        </label>
        <select
          id={ids.category}
          className="corps-fort"
          value={scope.categoryId ?? ''}
          onChange={(e) => {
            onChange('categoryId', e.target.value || undefined);
          }}
        >
          <option value="">Toutes</option>
          {categories.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Chargement({ error, what }: { error: unknown; what: string }) {
  return error ? (
    <div className="ep-message ep-message--stop" role="alert">
      <p className="corps sans-marge">{`${what} n'ont pas pu être chargés. Réessayez dans un instant.`}</p>
    </div>
  ) : (
    <p className="corps texte-doux sans-marge" role="status">
      Chargement…
    </p>
  );
}

// --- Indicateurs ---------------------------------------------------------------------------------

type Ton = 'neutre' | 'attente' | 'stop';

/** Une tuile : l'icône, le nombre de l'API, le libellé et ce qui le précise. */
function Tuile({
  label,
  value,
  Icon,
  tone = 'neutre',
  children,
}: {
  label: string;
  value: number;
  Icon: LucideIcon;
  tone?: Ton;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="tuile" role="group" aria-labelledby={id}>
      <div className="tuile__tete">
        <span className={`tuile__icone tuile__icone--${tone}`} aria-hidden="true">
          <Icon className="ep-icone" />
        </span>
        <span className="titre-ecran">{formatCount(value)}</span>
      </div>
      <p id={id} className="corps-fort sans-marge">
        {label}
      </p>
      {children}
    </div>
  );
}

const Precision = ({ children }: { children: ReactNode }) => (
  <p className="legende texte-doux sans-marge">{children}</p>
);

/**
 * Une barre de proportions : chaque part grandit selon son nombre (flex-grow), sans pourcentage
 * calculé par l'écran. Décorative : les nombres sont écrits à côté.
 */
function Barre({ parts }: { parts: readonly { value: number; className: string }[] }) {
  return (
    <span className="barre" aria-hidden="true">
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <span key={p.className} className={p.className} style={{ flexGrow: p.value }} />
        ))}
    </span>
  );
}

function Indicateurs({ scope }: { scope: DashboardScope }) {
  const summary = useQuery(dashboardSummaryQuery(scope));
  const s = summary.data;
  if (!s) return <Chargement error={summary.error} what="Les indicateurs" />;
  return <Tuiles s={s} />;
}

function Tuiles({ s }: { s: DashboardSummary }) {
  const ids = { park: useId(), loans: useId(), safety: useId() };
  const anomalies = anomaliesBySeverityText(s.openAnomaliesBySeverity);
  return (
    <div className="indicateurs">
      <div className="tuile-parc" role="group" aria-labelledby={ids.park}>
        <div className="tuile__tete">
          <p id={ids.park} className="surtitre capitales sans-marge">
            Parc en service
          </p>
          <span className="tuile-parc__icone" aria-hidden="true">
            <Package className="ep-icone" />
          </span>
        </div>
        <span className="tuile-parc__nombre">{formatCount(s.inService)}</span>
        <Barre
          parts={[
            { value: s.usable, className: 'barre__part barre__part--ok' },
            { value: s.notUsable.total, className: 'barre__part barre__part--stop' },
          ]}
        />
        <div className="tuile-parc__legende legende">
          <span>
            <span className="puce-couleur barre__part--ok" aria-hidden="true" />
            <strong>{formatCount(s.usable)}</strong> utilisables
          </span>
          <span>
            <span className="puce-couleur barre__part--stop" aria-hidden="true" />
            <strong>{formatCount(s.notUsable.total)}</strong> non utilisables
          </span>
        </div>
      </div>

      <section className="indicateurs__groupe" aria-labelledby={ids.loans}>
        <h2 id={ids.loans} className="surtitre capitales texte-doux sans-marge">
          Prêts
        </h2>
        <div className="tuiles tuiles--trois">
          <Tuile label="Prêtables" value={s.loanable} Icon={Link2}>
            <Precision>hors réservés</Precision>
          </Tuile>
          <Tuile label="Empruntés" value={s.onLoan.total} Icon={ArrowRightLeft}>
            <Precision>{`${formatCount(s.onLoan.overdue)} en retard`}</Precision>
          </Tuile>
          <Tuile label="Réservés" value={s.reservedNext30Days} Icon={CalendarPlus}>
            <Precision>30 jours</Precision>
          </Tuile>
        </div>
      </section>

      <section className="indicateurs__groupe" aria-labelledby={ids.safety}>
        <h2 id={ids.safety} className="surtitre capitales texte-doux sans-marge">
          Sécurité et échéances
        </h2>
        <div className="tuiles">
          <Tuile
            label="Contrôles à venir"
            value={s.inspectionsSoon}
            Icon={ClipboardCheck}
            tone="attente"
          >
            <Precision>dans les 30 jours</Precision>
          </Tuile>
          <Tuile
            label="Anomalies ouvertes"
            value={s.openAnomalies}
            Icon={MessageSquareWarning}
            tone="stop"
          >
            {anomalies && <Precision>{anomalies}</Precision>}
          </Tuile>
          <Tuile label="Obsolescence" value={s.obsolescence.total} Icon={Hourglass}>
            <Barre
              parts={[
                { value: s.obsolescence.n2, className: 'barre__part barre__part--n2' },
                { value: s.obsolescence.n1, className: 'barre__part barre__part--n1' },
                { value: s.obsolescence.passed, className: 'barre__part barre__part--stop' },
              ]}
            />
            <Precision>
              {[
                `N-1${COLON} ${formatCount(s.obsolescence.n1)}`,
                `N-2${COLON} ${formatCount(s.obsolescence.n2)}`,
                `dépassée${COLON} ${formatCount(s.obsolescence.passed)}`,
              ].join(' · ')}
            </Precision>
          </Tuile>
          <Tuile label="Fiches à compléter" value={s.recordsIncomplete} Icon={FilePenLine}>
            <Precision>dates limites</Precision>
          </Tuile>
        </div>
      </section>
    </div>
  );
}

// --- Alertes -------------------------------------------------------------------------------------

function Alertes({ scope }: { scope: DashboardScope }) {
  const alerts = useQuery(alertsQuery(scope));
  if (!alerts.data) return <Chargement error={alerts.error} what="Les alertes" />;
  return <ListeAlertes items={alerts.data.items} scope={scope} />;
}

/**
 * Les alertes de l'API, déjà triées par gravité. Sur téléphone, la condition ne s'affiche pas
 * (maquettes, 03/12) ; chaque ligne ouvre l'inventaire déjà filtré, au site et à la catégorie
 * choisis (P1).
 */
function ListeAlertes({ items, scope }: { items: AlertsResponse['items']; scope: DashboardScope }) {
  if (items.length === 0) {
    return (
      <p className="corps sans-marge" role="status">
        Aucune alerte.
      </p>
    );
  }
  return (
    <ul className="liste-groupee">
      {items.map((a) => (
        <li key={a.type}>
          <Link
            className="ep-alerte"
            to={inventoryHref({
              ...(scope.siteId ? { siteId: scope.siteId } : {}),
              ...(scope.categoryId ? { categoryId: scope.categoryId } : {}),
              alert: a.type,
            })}
          >
            <span className={`ep-gravite ${ALERT_SEVERITY_CLASSES[a.severity]}`}>
              {ALERT_SEVERITY_LABELS[a.severity]}
            </span>
            <span className="ep-alerte__nombre">{formatCount(a.count)}</span>
            <span className="ep-alerte__textes corps-fort">{alertLabel(a.type, a.count)}</span>
            <ChevronRight className="ep-icone" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
