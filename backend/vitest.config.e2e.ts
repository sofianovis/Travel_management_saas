import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests: real HTTP calls against the built API (`dist/main.js`)
 * and a real PostgreSQL test database. See test/e2e/README.md.
 *
 * Files run one after another: each starts its own API process (so the
 * in-memory rate limits start at zero) and they share one test database.
 */
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/e2e/**/*.e2e-spec.ts'],
    globalSetup: ['test/e2e/support/global-setup.ts'],
    // Before each file: never starts one in the last minute of the day.
    setupFiles: ['test/e2e/support/within-one-day.ts'],
    fileParallelism: false,
    // Each test makes several HTTP round trips; bcrypt alone takes ~100 ms.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
