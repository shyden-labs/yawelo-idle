import { defineConfig } from '@playwright/test';

/**
 * The desktop shell's end-to-end suite (#256): the built game, loaded by the
 * built Electron shell (`apps/desktop`). `npm run test:desktop` builds both
 * first. It is not one of the browser suites (scripts/browser-suite.sh): the
 * shell is its own target, one Chromium, so it has no browser projects.
 */
export default defineConfig({
  testDir: 'tests/desktop',
  workers: 1,
  // One limit, at the CI step (#476): none per test.
  timeout: 0,
  forbidOnly: true,
  retries: 0,
  reporter: [
    ['list'],
    // Names each test as it begins, so a hung one is named (#1484).
    ['./tests/started-reporter.ts'],
  ],
});
