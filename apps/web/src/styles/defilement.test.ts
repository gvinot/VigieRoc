// @vitest-environment jsdom
/**
 * Le contenu d'un écran défile (Inventaire, Accueil, saisies). jsdom ne calcule aucune mise en page :
 * ce test vérifie la cascade, c'est-à-dire que les enfants du contenu, et d'abord ceux dont le
 * débordement est masqué, ne rétrécissent pas. Sans cette règle, la liste groupée était coupée au
 * lieu de défiler, et la rangée de puces écrasée.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from './app.css?raw';
import easypi from './easypi.css?raw';

let style: HTMLStyleElement;

beforeAll(() => {
  style = document.createElement('style');
  style.textContent = `${easypi}\n${app}`;
  document.head.append(style);
  document.body.innerHTML = `
    <div class="ecran">
      <main class="ecran__contenu">
        <div class="ep-puces ep-puces--defilement"></div>
        <ul class="liste-groupee"></ul>
        <section class="indicateurs"></section>
      </main>
    </div>`;
});

afterAll(() => {
  style.remove();
  document.body.innerHTML = '';
});

describe('le contenu de l’écran défile', () => {
  it('le contenu est la zone qui défile', () => {
    const contenu = document.querySelector<HTMLElement>('.ecran__contenu');
    if (!contenu) throw new Error('contenu absent');
    expect(getComputedStyle(contenu).overflowY).toBe('auto');
  });

  it.each([['.ep-puces--defilement'], ['.liste-groupee'], ['.indicateurs']])(
    '%s garde sa hauteur : il ne rétrécit pas',
    (selector) => {
      const child = document.querySelector<HTMLElement>(`.ecran__contenu > ${selector}`);
      if (!child) throw new Error(`${selector} absent`);
      expect(getComputedStyle(child).flexShrink).toBe('0');
    },
  );
});
