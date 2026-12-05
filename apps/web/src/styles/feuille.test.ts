/**
 * La copie de la feuille du design system ne dérive pas : src/styles/easypi.css reprend
 * docs/design-system/easypi.css à l'identique, sauf son en-tête de quatre lignes (l'import des
 * polices Google Fonts est retiré, l'application les héberge).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const HEADER_LINES = 4;

function read(relativePath: string): string[] {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8').split('\n');
}

const copy = read('./easypi.css');
const source = read('../../../../docs/design-system/easypi.css');

describe('la feuille du design system', () => {
  it('la copie de l’application est identique à docs/design-system/easypi.css après l’en-tête', () => {
    expect(copy.slice(HEADER_LINES)).toEqual(source.slice(HEADER_LINES));
  });

  it('l’en-tête de la copie n’importe rien : les polices sont hébergées par l’application', () => {
    expect(copy.slice(0, HEADER_LINES).join('\n')).not.toContain('@import');
    expect(source[HEADER_LINES - 1]).toContain('@import');
  });
});
