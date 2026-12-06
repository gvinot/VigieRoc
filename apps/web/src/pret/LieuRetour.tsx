import { useId } from 'react';
import { useSites } from '../api/queries';
import { CarreLieu } from '../ui/Lieu';

/** Le lieu de retour en cours de saisie : vides tant que rien n'est choisi. */
export interface LieuChoisi {
  readonly siteId: string;
  readonly locationId: string;
}

export const AUCUN_LIEU: LieuChoisi = { siteId: '', locationId: '' };

/**
 * OPS-03, décision du 05/12 : le lieu de retour, facultatif. Un site, puis un emplacement de ce
 * site si on veut, comme le choix du lieu à la création (composant Lieu, H59) : le carré du site
 * choisi se place dans le champ, devant le menu. Il s'affiche sur l'emprunt et au retour, sans rien
 * bloquer. Décision du club du 06/12 (RM-03 restreint, H119) : seuls les sites qui prêtent sont
 * proposés, comme l'API les marque (`lendsEquipment`).
 */
export function LieuRetour({
  value,
  onChange,
}: {
  value: LieuChoisi;
  onChange: (value: LieuChoisi) => void;
}) {
  const ids = { group: useId(), site: useId(), location: useId() };
  const sites = (useSites().data ?? []).filter((s) => s.lendsEquipment);
  const site = sites.find((s) => s.id === value.siteId);
  return (
    <fieldset className="lieu-retour" aria-labelledby={ids.group}>
      <legend id={ids.group} className="ep-champ__libelle legende">
        Lieu de retour (facultatif)
      </legend>
      <div className="champs-deux">
        <div className="ep-champ">
          <label htmlFor={ids.site} className="ep-champ__libelle legende">
            Site
          </label>
          <div className="ep-champ__boite">
            {site && <CarreLieu color={site.color} />}
            <select
              id={ids.site}
              className="corps"
              value={value.siteId}
              onChange={(e) => {
                onChange({ siteId: e.target.value, locationId: '' });
              }}
            >
              <option value="">Non précisé</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="ep-champ">
          <label htmlFor={ids.location} className="ep-champ__libelle legende">
            Emplacement
          </label>
          <div className="ep-champ__boite">
            <select
              id={ids.location}
              className="corps"
              value={value.locationId}
              disabled={!site || site.locations.length === 0}
              onChange={(e) => {
                onChange({ ...value, locationId: e.target.value });
              }}
            >
              <option value="">Non précisé</option>
              {(site?.locations ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </fieldset>
  );
}
