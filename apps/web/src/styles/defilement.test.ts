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
      <div class="ep-voile">
        <div class="ep-feuille" role="dialog">
          <span class="ep-feuille__poignee"></span>
          <div class="feuille__tete"></div>
          <div class="feuille__defilement"></div>
          <button class="ep-bouton"></button>
        </div>
      </div>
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

/**
 * La feuille Filtres : quand la liste dépasse l'écran, seule elle défile, et « Voir N équipements »
 * reste visible en bas (vérifié à la main à 390 × 844 dans un navigateur sans interface).
 */
describe('la feuille Filtres : seule la liste défile', () => {
  const sheet = () => {
    const found = document.querySelector<HTMLElement>('.ep-feuille');
    if (!found) throw new Error('feuille absente');
    return found;
  };

  it('la feuille ne dépasse pas l’écran, marges intérieures comprises', () => {
    expect(getComputedStyle(sheet()).maxHeight).toMatch(/^calc\(100% - /);
    expect(getComputedStyle(sheet()).boxSizing).toBe('border-box');
  });

  it('la liste rétrécit et défile', () => {
    const list = sheet().querySelector<HTMLElement>('.feuille__defilement');
    if (!list) throw new Error('liste absente');
    const style = getComputedStyle(list);
    expect(style.overflowY).toBe('auto');
    expect(style.minHeight).toBe('0px');
    expect(style.flexShrink).toBe('1');
  });

  it.each([['.feuille__tete'], ['.ep-bouton']])('%s garde sa hauteur', (selector) => {
    const child = sheet().querySelector<HTMLElement>(`:scope > ${selector}`);
    if (!child) throw new Error(`${selector} absent`);
    expect(getComputedStyle(child).flexShrink).toBe('0');
  });
});
