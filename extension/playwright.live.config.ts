import { defineConfig } from '@playwright/test';

/**
 * Live smoke tests against real, public application forms. Run by hand with
 * `npm run live` (headed); never part of `npm run e2e` or CI. See tests/live/README.md.
 */
export default defineConfig({
  testDir: 'tests/live',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results/live-artifacts',
  use: { trace: 'retain-on-failure' },
});
