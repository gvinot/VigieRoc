import { defineConfig } from 'vitest/config';

/** Tests sur une vraie base (Testcontainers) : à part, car ils demandent Docker. */
export default defineConfig({
  test: {
    include: ['src/**/*.db.test.ts'],
    globalSetup: ['../../packages/db/src/testing.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
