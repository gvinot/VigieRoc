/**
 * Thèmes clair et sombre (design system) : par défaut, l'application suit le réglage du téléphone
 * et pose data-theme="sombre" sur <html>. [HYPOTHÈSE H62] L'espace « Plus » permet de forcer l'un
 * des deux thèmes ; le choix est gardé sur l'appareil.
 */
export const THEME_CHOICES = ['system', 'clair', 'sombre'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const STORAGE_KEY = 'vigieroc.theme';
/** Le choix de la session, qui sert aussi quand le stockage manque (navigation privée). */
let sessionChoice: ThemeChoice | undefined;

function systemDark(): MediaQueryList {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

/** Le choix gardé sur l'appareil ; « comme le téléphone » sans choix, ou si le stockage manque. */
export function readThemeChoice(): ThemeChoice {
  if (sessionChoice) return sessionChoice;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return THEME_CHOICES.find((c) => c === stored) ?? 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(): void {
  const choice = readThemeChoice();
  const dark = choice === 'system' ? systemDark().matches : choice === 'sombre';
  document.documentElement.dataset['theme'] = dark ? 'sombre' : 'clair';
}

/** Garde le choix et l'applique tout de suite. */
export function chooseTheme(choice: ThemeChoice): void {
  sessionChoice = choice;
  try {
    if (choice === 'system') window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Sans stockage (navigation privée), le choix vaut pour la session.
  }
  applyTheme();
}

/** Au démarrage : le choix gardé, sinon le réglage du téléphone, suivi quand il change. */
export function followSystemTheme(): void {
  applyTheme();
  systemDark().addEventListener('change', applyTheme);
}
