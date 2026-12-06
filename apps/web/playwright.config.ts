import { defineConfig } from '@playwright/test';

/**
 * Les parcours P1 à P8 sur le prototype (phase D, stratégie de tests), lancés par
 * `pnpm run parcours`, jamais par `pnpm run check`.
 *
 * Ils tournent sur le site de démonstration (build:demo, API simulée), servi en local comme par
 * Cloudflare Pages : des fichiers statiques, toute adresse inconnue renvoyant index.html. Chromium
 * seulement, au format d'un téléphone de 390 × 844 (H96).
 */
const PORT = 4173;
const CI = Boolean(process.env['CI']);

export default defineConfig({
  testDir: 'parcours',
  testMatch: '*.parcours.ts',
  fullyParallel: true,
  forbidOnly: CI,
  // Un parcours qui échoue une fois est un défaut à regarder, pas un aléa à rejouer.
  retries: 0,
  ...(CI ? { workers: 2 } : {}),
  reporter: CI ? [['github'], ['html', { open: 'never' }], ['list']] : [['list']],
  outputDir: 'parcours-resultats',
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    colorScheme: 'light',
    // Les traces et les captures ne sont gardées que pour un parcours en échec.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `pnpm run build:demo && pnpm exec vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
});
