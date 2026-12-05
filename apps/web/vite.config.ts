/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/**
 * L'API à laquelle le frontend parle, choisie au build par VITE_API (D-01) : seule l'API simulée
 * existe, « simulee ». Les modes development (pnpm dev) et demo (pnpm build:demo) la fixent dans
 * .env.development et .env.demo ; un build sans elle s'arrête au lieu de publier un site muet.
 */
function checkApi(mode: string): void {
  const api = loadEnv(mode, process.cwd(), 'VITE_')['VITE_API'];
  if (api !== 'simulee') {
    throw new Error(
      `VITE_API vaut « ${api ?? ''} » : seule l'API simulée existe (VITE_API=simulee). ` +
        'Pour le site de démonstration : pnpm --filter @app/web build:demo.',
    );
  }
}

// Les tests restent en Node par défaut ; les tests d'écran demandent jsdom en tête de fichier.
export default defineConfig(({ mode, isPreview }) => {
  if (mode !== 'test' && !isPreview) checkApi(mode);
  return {
    plugins: [react()],
    server: {
      // Accessible depuis un téléphone du même réseau. La caméra exige HTTPS, sauf sur localhost.
      host: true,
    },
    test: {
      // Les feuilles de l'application restent lisibles par le test du défilement.
      css: { include: [/src\/styles\/.*\.css/] },
    },
  };
});
