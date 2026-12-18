// @vitest-environment jsdom
/**
 * Le symbole de PeakMat (décision du club du 18/12, design system Logo) : repris tel quel de
 * docs/design-system/assets/peakmat-symbole.svg, avec des identifiants de clipPath propres à
 * chaque symbole, pour que deux symboles sur la même page ne se mélangent pas.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import sourceSvg from '../../../../docs/design-system/assets/peakmat-symbole.svg?raw';
import { Logo, Symbole } from './Logo';

afterEach(() => {
  cleanup();
});

const source = new DOMParser().parseFromString(sourceSvg, 'image/svg+xml');

/** Les tracés d'un symbole, dans l'ordre, avec ce qui les peint. */
function drawing(svg: Element) {
  return [...svg.querySelectorAll('path')].map((p) =>
    ['d', 'fill', 'stroke', 'stroke-width', 'fill-rule', 'paint-order'].map((a) =>
      p.getAttribute(a),
    ),
  );
}

/** Le clipPath qu'un tracé désigne, lu dans son url(#…). */
function clipTarget(path: Element): string | undefined {
  return /^url\(#(.+)\)$/.exec(path.getAttribute('clip-path') ?? '')?.[1];
}

describe('Le symbole, décision du club du 18/12', () => {
  it('reprend les tracés de la source sans les redessiner', () => {
    const { container } = render(<Symbole />);
    const svg = container.querySelector('svg');
    if (!svg) throw new Error('symbole');
    expect(svg.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(drawing(svg)).toEqual(drawing(source.documentElement));
    const rects = (root: Element) =>
      [...root.querySelectorAll('clipPath rect')].map((r) =>
        ['x', 'y', 'width', 'height'].map((x) => r.getAttribute(x)),
      );
    expect(rects(svg)).toEqual(rects(source.documentElement));
  });

  it('deux symboles sur la même page n’ont pas les mêmes identifiants de clipPath', () => {
    const { container } = render(
      <>
        <Logo />
        <Symbole />
      </>,
    );
    const svgs = [...container.querySelectorAll('svg')];
    expect(svgs).toHaveLength(2);
    const ids = svgs.flatMap((svg) => [...svg.querySelectorAll('clipPath')].map((c) => c.id));
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    // Chaque tracé découpé désigne un clipPath de son propre symbole.
    for (const svg of svgs) {
      const own = [...svg.querySelectorAll('clipPath')].map((c) => c.id);
      const targets = [...svg.querySelectorAll('path[clip-path]')].map(clipTarget);
      expect(targets).toHaveLength(2);
      for (const target of targets) expect(own).toContain(target);
    }
  });

  it('le logo de l’en-tête est nommé « PeakMat » ; le symbole seul est décoratif', () => {
    const { container } = render(
      <>
        <Logo />
        <Symbole />
      </>,
    );
    const [logo, symbole] = [...container.querySelectorAll('svg')];
    expect(logo?.getAttribute('role')).toBe('img');
    expect(logo?.getAttribute('aria-label')).toBe('PeakMat');
    expect(symbole?.getAttribute('aria-hidden')).toBe('true');
  });
});
