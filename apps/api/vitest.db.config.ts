import { defineConfig } from 'vitest/config';

/** Tests sur une vraie base (Testcontainers) : à part, car ils demandent Docker. */
export default defineConfig({
  test: {
    include: ['src/**/*.db.test.ts'],
    globalSetup: ['../../packages/db/src/testing.ts'],
    // Un PC de 8 Go : deux serveurs de test à la fois, pas un par cœur.
    maxWorkers: 2,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
