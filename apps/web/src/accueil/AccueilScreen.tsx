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
  useMe,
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
import { indicatorHref, type Indicator } from './liens';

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
      <EnTete title="Accueil" racine />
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
/**
 * Toute la tuile est un lien vers l'inventaire filtré (TDB-01) ; son nom est son texte. Sans `to`,
 * la même tuile, sans lien.
 */
function Tuile({
  label,
  value,
  Icon,
  to,
  tone = 'neutre',
  children,
}: {
  label: string;
  value: number;
  Icon: LucideIcon;
  to?: string;
  tone?: Ton;
  children?: ReactNode;
}) {
  const id = useId();
  const content = (
    <>
      <span className="tuile__tete">
        <span className={`tuile__icone tuile__icone--${tone}`} aria-hidden="true">
          <Icon className="ep-icone" />
        </span>
        <span className="titre-ecran">{formatCount(value)}</span>
      </span>
      <span id={id} className="corps-fort">
        {label}
      </span>
      {children}
    </>
  );
  return to ? (
    <Link className="tuile" to={to}>
      {content}
    </Link>
  ) : (
    <div className="tuile" role="group" aria-labelledby={id}>
      {content}
    </div>
  );
}

const Precision = ({ children }: { children: ReactNode }) => (
  <span className="legende texte-doux">{children}</span>
);

/**
 * Une barre de proportions : chaque part grandit selon son nombre (flex-grow), sans pourcentage
 * calculé par l'écran. Cachée des lecteurs d'écran : les nombres sont écrits à côté. Une part qui
 * porte `to` s'ouvre au doigt ; au clavier, c'est la légende qui mène au même filtre.
 */
function Barre({ parts }: { parts: readonly { value: number; className: string; to?: string }[] }) {
  return (
    <span className="barre" aria-hidden="true">
      {parts
        .filter((p) => p.value > 0)
        .map((p) =>
          p.to ? (
            <Link
              key={p.className}
              className={p.className}
              to={p.to}
              tabIndex={-1}
              style={{ flexGrow: p.value }}
            />
          ) : (
            <span key={p.className} className={p.className} style={{ flexGrow: p.value }} />
          ),
        )}
    </span>
  );
}

function Indicateurs({ scope }: { scope: DashboardScope }) {
  const summary = useQuery(dashboardSummaryQuery(scope));
  const s = summary.data;
  if (!s) return <Chargement error={summary.error} what="Les indicateurs" />;
  return <Tuiles s={s} scope={scope} />;
}

/**
 * Les tuiles de l'accueil. La carte du parc ne peut pas être un seul lien, puisqu'elle en contient
 * trois [HYPOTHÈSE H29] : son haut ouvre l'inventaire sans filtre, chaque part de la barre et
 * chaque entrée de la légende ouvrent Utilisables ou Non utilisables.
 */
function Tuiles({ s, scope }: { s: DashboardSummary; scope: DashboardScope }) {
  const ids = { park: useId(), loans: useId(), safety: useId() };
  const anomalies = anomaliesBySeverityText(s.openAnomaliesBySeverity);
  const href = (indicator: Indicator) => indicatorHref(indicator, scope);
  return (
    <div className="indicateurs">
      <div className="tuile-parc" role="group" aria-labelledby={ids.park}>
        <Link className="tuile-parc__haut" to={href('inService')}>
          <span className="tuile__tete">
            <span id={ids.park} className="surtitre capitales">
              Parc en service
            </span>
            <span className="tuile-parc__icone" aria-hidden="true">
              <Package className="ep-icone" />
            </span>
          </span>
          <span className="tuile-parc__nombre">{formatCount(s.inService)}</span>
        </Link>
        <Barre
          parts={[
            { value: s.usable, className: 'barre__part barre__part--ok', to: href('usable') },
            {
              value: s.notUsable.total,
              className: 'barre__part barre__part--stop',
              to: href('notUsable'),
            },
          ]}
        />
        <div className="tuile-parc__legende legende">
          <Link to={href('usable')}>
            <span className="puce-couleur barre__part--ok" aria-hidden="true" />
            <strong>{formatCount(s.usable)}</strong> utilisables
          </Link>
          <Link to={href('notUsable')}>
            <span className="puce-couleur barre__part--stop" aria-hidden="true" />
            <strong>{formatCount(s.notUsable.total)}</strong> non utilisables
          </Link>
        </div>
      </div>

      <section className="indicateurs__groupe" aria-labelledby={ids.loans}>
        <h2 id={ids.loans} className="surtitre capitales texte-doux sans-marge">
          Prêts
        </h2>
        {/* Décision du 16/12 : « Empruntés » sur toute la largeur, puis « Prêtables » et
            « Réservés » côte à côte, chacune de la hauteur de son contenu. */}
        <div className="tuiles tuiles--prets">
          <TuileEmpruntes s={s} href={href} />
          <Tuile label="Prêtables" value={s.loanable} Icon={Link2} to={href('loanable')}>
            <Precision>hors réservés</Precision>
          </Tuile>
          {/* H111 : l'inventaire « Réservé », sous les quantités réservées par sortie (RM-27). */}
          <Tuile
            label="Réservés"
            value={s.reservedNext30Days}
            Icon={CalendarPlus}
            to={href('reserved')}
          >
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
            to={href('inspectionsSoon')}
            tone="attente"
          >
            <Precision>{`dans les ${formatCount(s.inspectionSoonDays)} jours`}</Precision>
          </Tuile>
          <Tuile
            label="Anomalies ouvertes"
            value={s.openAnomalies}
            Icon={MessageSquareWarning}
            to={href('openAnomalies')}
            tone="stop"
          >
            {anomalies && <Precision>{anomalies}</Precision>}
          </Tuile>
          <Tuile
            label="Obsolescence"
            value={s.obsolescence.total}
            Icon={Hourglass}
            to={href('obsolescence')}
          >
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
                // Demande du 07/12 (H152) : « obsolète », comme le filtre qu'ouvre la tuile.
                `obsolète${COLON} ${formatCount(s.obsolescence.passed)}`,
              ].join(' · ')}
            </Precision>
          </Tuile>
          <Tuile
            label="Fiches à compléter"
            value={s.recordsIncomplete}
            Icon={FilePenLine}
            to={href('recordsIncomplete')}
          >
            <Precision>dates limites</Precision>
          </Tuile>
        </div>
      </section>
    </div>
  );
}

/**
 * Décision de Guillaume du 15/12, qui remplace les onglets « Emprunts par sortie » et « Emprunts
 * par emprunteur » (décision du 12/12) : la carte Empruntés a deux parties qu'on touche, deux vues
 * filtrées favorites de l'Inventaire, comme l'obsolescence. « Par sortie » ouvre les empruntés
 * triés par sortie ; « Par emprunteur », triés par emprunteur, seulement avec `borrower.read` :
 * sans elle, la carte n'a qu'une partie, la première. Chaque partie a un nom accessible
 * (« Empruntés, 12, par sortie »), qui contient son texte visible.
 *
 * Décision de Guillaume du 16/12 : la carte prend toute la largeur ; à gauche le nombre et le
 * libellé, à droite « Par sortie » et « Par emprunteur » l'un sous l'autre, chevrons alignés dans
 * une même colonne, chaque cible de 44 px de haut, dans la marge intérieure de la carte.
 */
function TuileEmpruntes({
  s,
  href,
}: {
  s: DashboardSummary;
  href: (indicator: Indicator) => string;
}) {
  const id = useId();
  const seesBorrowers = useMe().data?.permissions.includes('borrower.read') ?? false;
  const parts = [
    { key: 'outing', label: 'Par sortie', to: href('onLoanByOuting') },
    ...(seesBorrowers
      ? [{ key: 'borrower', label: 'Par emprunteur', to: href('onLoanByBorrower') }]
      : []),
  ];
  const name = (label: string) =>
    `Empruntés, ${formatCount(s.onLoan.total)}, ${label.toLowerCase()}`;
  const head = (
    <span className="tuile__resume">
      <span className="tuile__tete">
        <span className="tuile__icone tuile__icone--neutre" aria-hidden="true">
          <ArrowRightLeft className="ep-icone" />
        </span>
        <span className="titre-ecran">{formatCount(s.onLoan.total)}</span>
      </span>
      <span id={id} className="corps-fort">
        Empruntés
      </span>
      <Precision>{`${formatCount(s.onLoan.overdue)} en retard`}</Precision>
    </span>
  );
  const [only] = parts;
  if (parts.length === 1 && only) {
    return (
      <Link className="tuile tuile--empruntes" to={only.to} aria-label={name(only.label)}>
        {head}
        <span className="tuile__parties">
          <span className="tuile__partie legende">
            {only.label}
            <ChevronRight className="ep-icone" aria-hidden="true" />
          </span>
        </span>
      </Link>
    );
  }
  return (
    <div className="tuile tuile--empruntes" role="group" aria-labelledby={id}>
      {head}
      <span className="tuile__parties">
        {parts.map((p) => (
          <Link key={p.key} className="tuile__partie legende" to={p.to} aria-label={name(p.label)}>
            {p.label}
            <ChevronRight className="ep-icone" aria-hidden="true" />
          </Link>
        ))}
      </span>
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
              ...(scope.siteId ? { siteId: [scope.siteId] } : {}),
              ...(scope.categoryId ? { categoryId: scope.categoryId } : {}),
              alert: [a.type],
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
