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
    // Before each file: never starts one in the last two minutes of the day.
    setupFiles: ['test/e2e/support/within-one-day.ts'],
    fileParallelism: false,
    // Many times what a test takes (a few seconds at most, 30 when it waits for the
    // next sign-in code), so that a busy machine does not fail one. Only a real
    // hang reaches these limits.
    testTimeout: 120_000,
    hookTimeout: 180_000,
  },
});
