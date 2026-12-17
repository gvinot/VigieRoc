import type { ReturnItem, ReturnLoan, ReturnPreview, ReturnProblem } from '@app/contracts';
import { NomInterne } from '../ui/NomInterne';
import { ChevronRight, MessageSquareWarning, OctagonX } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { countEquipment, placeLabel } from '../format';
import { SEVERITY_LABELS } from '../labels';
import { Lieu } from '../ui/Lieu';
import { countWith, loanTitle } from './texte';

type Problems = Readonly<Record<string, ReturnProblem>>;

/** Espace insécable avant les deux-points (design system, Rédaction). */
const COLON = ' :';

/**
 * OPS-04 · Retour : ce qui revient, ce qui manque (P6, étapes 2 et 3). Les équipements scannés,
 * rattachés par l'API à leurs emprunts ; chacun est « sans remarque » par défaut, et l'icône de sa
 * ligne suffit pour signaler un problème. Ce qui n'est pas scanné manque et restera emprunté.
 */
export function RecapRetour({
  scanned,
  preview,
  problems,
  notice,
  failure,
  pending,
  onReport,
  onSubmit,
  aside,
}: {
  scanned: number;
  preview: ReturnPreview | undefined;
  problems: Problems;
  notice?: string | undefined;
  failure?: string | undefined;
  pending: boolean;
  onReport: (item: ReturnItem) => void;
  onSubmit: () => void;
  /** Décision du 12/12 : depuis le panier, ce qui en est refusé et y reste. */
  aside?: ReactNode;
}) {
  return (
    <>
      <main className="ecran__contenu">
        <p className="surtitre capitales texte-doux sans-marge">
          {countWith(scanned, 'équipement', 'scanné')}
        </p>
        {notice && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              Retour non enregistré
            </p>
            <p className="corps sans-marge">{notice}</p>
          </div>
        )}
        {aside}
        {preview === undefined ? (
          <p className="corps texte-doux sans-marge" role="status">
            Rattachement aux emprunts…
          </p>
        ) : (
          preview.loans.map((loan) => (
            <Emprunt key={loan.loanId} loan={loan} problems={problems} onReport={onReport} />
          ))
        )}
      </main>
      <footer className="ecran__pied">
        {failure && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="corps sans-marge">{failure}</p>
          </div>
        )}
        <p className="legende texte-doux sans-marge pied__note">
          Chaque équipement est «&nbsp;sans remarque&nbsp;» par défaut. Touchez l&apos;icône
          d&apos;une ligne pour signaler un problème.
        </p>
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={pending || preview === undefined}
          onClick={onSubmit}
        >
          {`Valider le retour de ${countEquipment(scanned)}`}
        </button>
      </footer>
    </>
  );
}

/** Un emprunt : ses équipements rendus, regroupés par type au-delà d'un, puis ses manquants. */
function Emprunt({
  loan,
  problems,
  onReport,
}: {
  loan: ReturnLoan;
  problems: Problems;
  onReport: (item: ReturnItem) => void;
}) {
  const titleId = useId();
  const byType = new Map<string, ReturnItem[]>();
  for (const item of loan.returned) {
    byType.set(item.typeName, [...(byType.get(item.typeName) ?? []), item]);
  }

  return (
    <section className="retour-emprunt">
      <p id={titleId} className="corps texte-doux sans-marge">
        {loanTitle(loan)}
      </p>
      {/* OPS-03, 05/12 : le lieu de retour noté au prêt, affiché sans rien bloquer. */}
      {loan.returnPlace && (
        <p className="legende texte-doux sans-marge">
          {`Lieu de retour${COLON} `}
          <Lieu color={loan.returnPlace.placeColor}>{placeLabel(loan.returnPlace)}</Lieu>
        </p>
      )}
      <ul className="liste-lignes" aria-labelledby={titleId}>
        {[...byType].map(([typeName, items]) =>
          items.length > 1 ? (
            <GroupeType
              key={typeName}
              typeName={typeName}
              items={items}
              total={items.length + loan.missing.filter((m) => m.typeName === typeName).length}
              problems={problems}
              onReport={onReport}
            />
          ) : (
            items.map((item) => (
              <LigneRendue
                key={item.code}
                item={item}
                problem={problems[item.code]}
                onReport={onReport}
              />
            ))
          ),
        )}
        {loan.missing.map((item) => (
          <li key={item.code} className="ep-ligne">
            <span className="ep-ligne__textes">
              <span className="ep-ligne__code">{item.code}</span>
              <span className="corps-fort">{item.modelName}</span>
              <NomInterne name={item.internalName} />
              <span className="legende texte-doux">{`Pas scanné${COLON} il restera emprunté`}</span>
            </span>
            <span className="ep-pastille etiquette">Manquant</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Plusieurs unités d'un même type : une ligne qui se déplie (maquette OPS-04, les dégaines). */
function GroupeType({
  typeName,
  items,
  total,
  problems,
  onReport,
}: {
  typeName: string;
  items: readonly ReturnItem[];
  total: number;
  problems: Problems;
  onReport: (item: ReturnItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const reported = items.filter((i) => problems[i.code]).length;
  const remark = reported === 0 ? 'sans remarque' : countWith(reported, 'problème', 'signalé');

  return (
    <li className="retour-groupe">
      <button
        type="button"
        className="ep-ligne ligne-bouton"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span className="ep-ligne__textes">
          <span className="corps-fort">{typeName}</span>
          <span className="legende texte-doux">
            {`Rendu${COLON} ${String(items.length)} sur ${String(total)} · ${remark}`}
          </span>
        </span>
        <ChevronRight className="ep-icone" />
      </button>
      {open && (
        <ul id={listId} className="liste-lignes retour-groupe__lignes" aria-label={typeName}>
          {items.map((item) => (
            <LigneRendue
              key={item.code}
              item={item}
              problem={problems[item.code]}
              onReport={onReport}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function LigneRendue({
  item,
  problem,
  onReport,
}: {
  item: ReturnItem;
  problem: ReturnProblem | undefined;
  onReport: (item: ReturnItem) => void;
}) {
  return (
    <li className={`ep-ligne${problem ? ' retour-ligne--probleme' : ''}`}>
      <span className="ep-ligne__textes">
        <span className="ep-ligne__code">{item.code}</span>
        <span className="corps-fort">{item.modelName}</span>
        {/* Q104 (décision du 16/12) : le nom interne sous le modèle. */}
        <NomInterne name={item.internalName} />
        {problem ? (
          <span className="retour-ligne__probleme legende">
            <span className={`ep-gravite ep-gravite--${GRAVITE_CLASS[problem.severity]}`}>
              {SEVERITY_LABELS[problem.severity]}
            </span>
            <span>
              {problem.description}
              {problem.immobilize ? ' · immobilisé' : ''}
            </span>
          </span>
        ) : (
          <span className="legende texte-doux">Sans remarque</span>
        )}
      </span>
      <button
        type="button"
        className="ep-ligne__action"
        aria-label={
          problem
            ? `Modifier le problème sur ${item.code}`
            : `Signaler un problème sur ${item.code}`
        }
        onClick={() => {
          onReport(item);
        }}
      >
        <MessageSquareWarning className="ep-icone" />
      </button>
    </li>
  );
}

/** Les classes du composant Gravite pour les anomalies (design system). */
const GRAVITE_CLASS = { minor: 'mineure', major: 'majeure', critical: 'critique' } as const;
