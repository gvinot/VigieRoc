import { describe, expect, it } from 'vitest';
import { PLACE_COLORS, placeColor, type PlaceColor } from './places';

describe('H39 (validée le 03/12) : la couleur vient du lieu', () => {
  it.each([
    // site, emplacement, couleur de l'équipement
    ['sarcelle', undefined, 'sarcelle'],
    // Un emplacement qui a sa couleur la donne (Louis Blanc · Placard sortie).
    ['sarcelle', 'vieux-rose', 'vieux-rose'],
    // Un emplacement sans couleur prend celle de son site (composant Lieu).
    ['moutarde', null, 'moutarde'],
    // Un site sans couleur, et un emplacement sans couleur : pas de couleur.
    [null, null, undefined],
  ] as const)('site %s, emplacement %s : %s', (site, location, expected) => {
    const color = (c: PlaceColor | null) => (c === null ? {} : { color: c });
    expect(
      placeColor({
        site: color(site),
        ...(location === undefined ? {} : { location: color(location) }),
      }),
    ).toBe(expected);
  });

  it('sans site (« sur l’ensemble des sites », Q48) : pas de couleur, même avec un emplacement', () => {
    expect(placeColor({})).toBeUndefined();
    expect(placeColor({ location: { color: 'prune' } })).toBeUndefined();
  });

  it('dix couleurs, celles des jetons --lieu-* du design system (indigo ajouté le 05/12)', () => {
    expect(PLACE_COLORS).toHaveLength(10);
    expect(new Set(PLACE_COLORS).size).toBe(10);
  });
});
