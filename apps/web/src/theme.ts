/**
 * Thèmes clair et sombre (design system) : l'application suit le réglage du téléphone et pose
 * data-theme="sombre" sur <html>.
 */
export function followSystemTheme(): void {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset['theme'] = dark.matches ? 'sombre' : 'clair';
  };
  apply();
  dark.addEventListener('change', apply);
}
