import { CircleCheckBig, Hourglass, OctagonX, ScanLine, Trash2 } from 'lucide-react';
import { NomInterne } from '../ui/NomInterne';
import { countEquipment } from '../format';
import { loanRefusalReason } from '../fiche/verdictText';
import { VERDICT_LABELS } from '../labels';
import type { LoadedLine } from './brouillon';

/** Espace insécable avant les deux-points (design system, Rédaction). */
const NBSP = ' ';

/**
 * OPS-03, étape 1 : le matériel. Chaque ligne affiche le verdict que l'API a calculé pour un prêt
 * perso ; un équipement refusé l'est avec sa raison, et il est retiré avant de continuer (H11).
 */
export function EtapeMateriel({
  lines,
  notice,
  onScan,
  onRemove,
  onContinue,
  fromBasket = false,
}: {
  lines: readonly LoadedLine[];
  /** Un message en tête, par exemple un refus de l'API à la validation. */
  notice?: string | undefined;
  onScan: () => void;
  onRemove: (code: string) => void;
  onContinue: () => void;
  /** Décision du 12/12 : le matériel vient du panier, où les refusés restent (H199). */
  fromBasket?: boolean;
}) {
  const accepted = lines.filter((l) => l.data?.equipment.verdict.loanable === true);
  const refused = lines.filter((l) => l.data !== undefined && !l.data.equipment.verdict.loanable);
  const loading = lines.some((l) => l.data === undefined && l.error === undefined);

  return (
    <>
      <main className="ecran__contenu">
        <p className="surtitre capitales texte-doux sans-marge">Étape 1 sur 3 · Matériel</p>
        {notice && (
          <div className="ep-message ep-message--stop" role="alert">
            <p className="ep-message__titre corps-fort sans-marge">
              <OctagonX className="ep-icone" />
              Emprunt non enregistré
            </p>
            <p className="corps sans-marge">{notice}</p>
          </div>
        )}
        {lines.length === 0 ? (
          <p className="corps texte-doux sans-marge">Scannez le matériel à prêter.</p>
        ) : (
          <ul className="liste-lignes" aria-label="Matériel du prêt">
            {lines.map((line) => (
              <Ligne key={line.code} line={line} onRemove={onRemove} />
            ))}
          </ul>
        )}
        <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onScan}>
          <ScanLine className="ep-icone" />
          {lines.length === 0 ? 'Scanner un équipement' : 'Scanner un autre équipement'}
        </button>
      </main>
      <footer className="ecran__pied">
        {refused.length > 0 && (
          <p className="legende texte-doux sans-marge pied__note">
            {refused.length === 1
              ? `${refused[0]?.code ?? ''} ne sera pas prêté.${fromBasket ? ' Il reste dans le sac.' : ''}`
              : `Les ${String(refused.length)} équipements refusés ne seront pas prêtés.${fromBasket ? ' Ils restent dans le sac.' : ''}`}
          </p>
        )}
        {accepted.length === 0 && lines.length > 0 && !loading && (
          <p className="legende texte-doux sans-marge pied__note">
            Scannez au moins un équipement prêtable pour continuer.
          </p>
        )}
        <button
          type="button"
          className="ep-bouton ep-bouton--principal ep-bouton--pleine bouton"
          disabled={accepted.length === 0 || loading}
          onClick={onContinue}
        >
          {accepted.length === 0
            ? 'Continuer'
            : `Continuer avec ${countEquipment(accepted.length)}`}
        </button>
      </footer>
    </>
  );
}

function Ligne({ line, onRemove }: { line: LoadedLine; onRemove: (code: string) => void }) {
  const eq = line.data?.equipment;
  const reason = eq ? loanRefusalReason(eq) : line.error;
  const refused = reason !== undefined;
  const remove = (
    <button
      type="button"
      className="ep-ligne__action"
      aria-label={`Retirer ${line.code} du prêt`}
      onClick={() => {
        onRemove(line.code);
      }}
    >
      <Trash2 className="ep-icone" />
    </button>
  );

  return (
    <li className={`ep-ligne${refused ? ' ep-ligne--refus' : ''}`}>
      <span className="ep-ligne__textes">
        <span className="ep-ligne__tete">
          <span className="ep-ligne__code">{line.code}</span>
          {eq && !refused && (
            <span className="ep-pastille ep-pastille--autorise etiquette">
              {eq.verdict.title === 'end_of_life_near' ? (
                <Hourglass className="ep-icone" />
              ) : (
                <CircleCheckBig className="ep-icone" />
              )}
              {VERDICT_LABELS[eq.verdict.title]}
            </span>
          )}
        </span>
        {eq ? (
          <>
            <span className="corps-fort">{eq.modelName}</span>
            {/* Q104 (décision du 16/12) : le nom interne sous le modèle. */}
            <NomInterne name={eq.internalName} />
          </>
        ) : (
          !line.error && <span className="legende texte-doux">Lecture de la fiche…</span>
        )}
        {refused && (
          <span className="ep-ligne__refus legende">
            <OctagonX className="ep-icone" />
            Refusé{NBSP}: {reason}
          </span>
        )}
      </span>
      {remove}
    </li>
  );
}
