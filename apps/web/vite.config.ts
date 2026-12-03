/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Les tests restent en Node par défaut ; les tests d'écran demandent jsdom en tête de fichier.
export default defineConfig({
  plugins: [react()],
  server: {
    // Accessible depuis un téléphone du même réseau. La caméra exige HTTPS, sauf sur localhost.
    host: true,
  },
  test: {
    // Les feuilles de l'application restent lisibles par le test du défilement.
    css: { include: [/src\/styles\/.*\.css/] },
  },
});
