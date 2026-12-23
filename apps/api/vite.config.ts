import { defineConfig } from 'vite';

/**
 * Vite compile le serveur en un fichier, dist/main.js : les paquets du dépôt (@app/*), écrits en
 * TypeScript, y sont inclus ; les dépendances npm restent dans node_modules. Il lit dans
 * tsconfig.json les options des décorateurs, dont NestJS tire ses injections.
 */
export default defineConfig({
  build: { ssr: 'src/main.ts', outDir: 'dist', target: 'node22', sourcemap: true },
  ssr: { noExternal: [/^@app\//] },
});
