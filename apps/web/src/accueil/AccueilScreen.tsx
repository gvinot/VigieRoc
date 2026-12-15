import type { AlertsResponse, DashboardSummary, OpenLoanGroup } from '@app/contracts';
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
import { useId, useLayoutEffect, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  alertsQuery,
  dashboardSummaryQuery,
  openLoansQuery,
  useMe,
  useEquipmentTypes,
  useSites,
  type DashboardScope,
} from '../api/queries';
import { COLON } from '../controle/texte';
import { countEquipment, formatDate } from '../format';
import { inventoryHref } from '../inventaire/filtres';
import { PastilleEtat } from '../sortie/commun';
import { sortieHref, sortiePersoHref } from '../sortie/texte';
import { revealInRow } from '../ui/rangee';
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

type Onglet = 'indicateurs' | 'alertes' | 'sorties' | 'emprunteurs';
/**
 * Décision du 12/12 [VALIDÉ le 12/12] : deux vues de plus, les emprunts en cours par sortie, et
 * par emprunteur avec `borrower.read`. Le site et la catégorie ne s'y appliquent pas.
 */
const ONGLETS: readonly { key: Onglet; label: string }[] = [
  { key: 'indicateurs', label: 'Indicateurs' },
  { key: 'alertes', label: 'Alertes' },
  { key: 'sorties', label: 'Emprunts par sortie' },
  { key: 'emprunteurs', label: 'Emprunts par emprunteur' },
];
const isOnglet = (v: string | null): v is Onglet => ONGLETS.some((o) => o.key === v);

/**
 * TDB-01 · Accueil sur téléphone (P1), d'après AccueilMobile et AccueilAlertesMobile : deux
 * onglets, Indicateurs d'abord, et les filtres Site et Catégorie communs aux deux. Onglet et filtres
 * vivent dans l'adresse : le retour depuis l'inventaire les retrouve. Chaque nombre vient de l'API ;
 * l'écran n'en calcule aucun.
 */
export function AccueilScreen() {
  const [params, setParams] = useSearchParams();
  const seesBorrowers = useMe().data?.permissions.includes('borrower.read') ?? false;
  const shown = ONGLETS.filter((o) => o.key !== 'emprunteurs' || seesBorrowers);
  const asked = params.get('onglet');
  const onglet: Onglet =
    isOnglet(asked) && shown.some((o) => o.key === asked) ? asked : 'indicateurs';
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
    update('onglet', key === 'indicateurs' ? undefined : key);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const at = shown.findIndex((o) => o.key === onglet);
    const step = e.key === 'ArrowRight' ? 1 : -1;
    const other = shown[(at + step + shown.length) % shown.length]?.key;
    if (!other) return;
    choose(other);
    document.getElementById(`${ids.tabs}-${other}`)?.focus();
  };
  // Quatre onglets ne tiennent pas sur 390 px : la rangée défile, l'onglet choisi s'y montre.
  useLayoutEffect(() => {
    const tab = document.getElementById(`${ids.tabs}-${onglet}`);
    if (tab) revealInRow(tab);
  }, [onglet, ids.tabs]);

  return (
    <div className="ecran">
      <EnTete title="Accueil" racine />
      <div className="ep-onglets onglets-pleins onglets-files" role="tablist" aria-label="Accueil">
        {shown.map(({ key, label }) => (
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
        {(onglet === 'indicateurs' || onglet === 'alertes') && (
          <Filtres scope={scope} onChange={update} />
        )}
        <div role="tabpanel" id={ids.panel} aria-labelledby={`${ids.tabs}-${onglet}`}>
          {onglet === 'indicateurs' ? (
            <Indicateurs scope={scope} />
          ) : onglet === 'alertes' ? (
            <Alertes scope={scope} />
          ) : (
            <EmpruntsEnCours by={onglet === 'sorties' ? 'outing' : 'borrower'} />
          )}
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
        <div className="tuiles tuiles--trois">
          <Tuile label="Prêtables" value={s.loanable} Icon={Link2} to={href('loanable')}>
            <Precision>hors réservés</Precision>
          </Tuile>
          <Tuile label="Empruntés" value={s.onLoan.total} Icon={ArrowRightLeft} to={href('onLoan')}>
            <Precision>{`${formatCount(s.onLoan.overdue)} en retard`}</Precision>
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

// --- Emprunts en cours (décision du 12/12) -------------------------------------------------------

/**
 * Décision du 12/12 [VALIDÉ le 12/12] : les emprunts en cours, groupés par sortie ou par
 * emprunteur, avec la pastille d'état et la date de retour, tels que l'API les donne (le retour le
 * plus proche d'abord, H190). Un toucher ouvre la sortie, ou l'inventaire filtré sur l'emprunteur.
 */
function EmpruntsEnCours({ by }: { by: 'outing' | 'borrower' }) {
  const loans = useQuery(openLoansQuery(by));
  if (!loans.data) return <Chargement error={loans.error} what="Les emprunts" />;
  const items = loans.data.items;
  if (items.length === 0) {
    return (
      <p className="corps sans-marge" role="status">
        Aucun emprunt en cours.
      </p>
    );
  }
  return (
    <ul
      className="liste-lignes"
      aria-label={by === 'outing' ? 'Emprunts par sortie' : 'Emprunts par emprunteur'}
    >
      {items.map((g) => (
        <li key={groupKey(g)}>
          <Link className="ep-ligne ligne-bouton" to={groupHref(g)}>
            <span className="ep-ligne__textes">
              <span className="ep-ligne__tete">
                {g.kind !== 'borrower' && (
                  <span className="ep-pastille etiquette">
                    {g.kind === 'official' ? 'Officielle' : 'Perso'}
                  </span>
                )}
                <PastilleEtat state={g.state} />
              </span>
              <span className="corps-fort">{g.kind === 'borrower' ? g.name : g.title}</span>
              <span className="legende texte-doux">{groupDetail(g)}</span>
            </span>
            <ChevronRight className="ep-icone" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const groupKey = (g: OpenLoanGroup) =>
  g.kind === 'official'
    ? `o-${g.outingId}`
    : g.kind === 'personal'
      ? `p-${g.reservationId}`
      : `b-${g.borrowerId}`;

function groupHref(g: OpenLoanGroup): string {
  switch (g.kind) {
    case 'official':
      return sortieHref(g.outingId);
    case 'personal':
      return sortiePersoHref(g.reservationId);
    case 'borrower':
      return inventoryHref({ borrowerId: [g.borrowerId] });
  }
}

/** « Retour le 18/12/2026 · 3 équipements », ou « Sans date de retour · 1 équipement ». */
function groupDetail(g: OpenLoanGroup): string {
  const due = g.dueOn ? `Retour le ${formatDate(g.dueOn)}` : 'Sans date de retour';
  return `${due} · ${countEquipment(g.count)}`;
}
