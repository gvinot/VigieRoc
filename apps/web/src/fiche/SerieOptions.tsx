import { useSites, type SeriesOptions } from '../api/queries';
import { Feuille } from '../ui/Feuille';
import { Interrupteur } from '../ui/Interrupteur';

/**
 * « Plus d'actions » de la fiche rapide : les deux options du glissement (OPS-02, Q37). Elles
 * valent jusqu'à la sortie de la série, sans être mémorisées.
 */
export function SerieOptions({
  options,
  onChange,
  onClose,
}: {
  options: SeriesOptions;
  onChange: (options: SeriesOptions) => void;
  onClose: () => void;
}) {
  const sites = useSites().data ?? [];
  const origin = sites.find((s) => s.id === options.originSiteId)?.name;
  const others = sites.filter((s) => s.id !== options.originSiteId).map((s) => s.name);
  const otherSitesHelp =
    origin && others.length > 0
      ? `Après ${origin}, continuer sur ${others.join(', ')}.`
      : "Après le site de l'équipement, continuer sur les autres sites.";

  return (
    <Feuille label="Plus d'actions" onClose={onClose}>
      <h2 className="titre-section sans-marge">Plus d&apos;actions</h2>
      <section className="feuille__section" aria-labelledby="glissement-titre">
        <h3 id="glissement-titre" className="surtitre capitales texte-doux sans-marge">
          Glissement entre les unités
        </h3>
        <Interrupteur
          title="Inclure les autres sites"
          help={otherSitesHelp}
          checked={options.includeOtherSites}
          onChange={(includeOtherSites) => {
            onChange({ ...options, includeOtherSites });
          }}
        />
        <Interrupteur
          title="Tout voir"
          help="Montrer aussi les équipements rebutés."
          checked={options.showDisposed}
          onChange={(showDisposed) => {
            onChange({ ...options, showDisposed });
          }}
        />
      </section>
      <p className="legende texte-doux sans-marge">
        Par défaut&nbsp;: le site de l&apos;équipement, sans les rebutés. Les options valent
        jusqu&apos;à la sortie de la série.
      </p>
      <button type="button" className="ep-bouton ep-bouton--pleine corps-fort" onClick={onClose}>
        Fermer
      </button>
    </Feuille>
  );
}
