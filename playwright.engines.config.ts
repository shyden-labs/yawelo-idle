import { defineConfig } from '@playwright/test';
import { desktopSuite } from './tests/desktop-targets';

/**
 * The cross-engine determinism check (M1 design §7): the same golden vectors
 * in Node and in each browser engine. One worker, since the check is a few
 * seconds of CPU per engine and the web app's own e2e suite will want the
 * machine.
 */
/** The engines page server's port: clear of the web end-to-end suite's preview server. */
const PAGE_PORT = 8793;

export default defineConfig({
  testDir: 'tests/engines',
  workers: 1,
  // One limit, at the CI step (#476): none per test.
  timeout: 0,
  forbidOnly: true,
  retries: 0,
  ...desktopSuite('engines'),
  // The page the save specs open, served for real (tests/engines/page-server.ts).
  use: { baseURL: `http://127.0.0.1:${String(PAGE_PORT)}` },
  webServer: {
    command: `node tests/engines/page-server.ts ${String(PAGE_PORT)}`,
    url: `http://127.0.0.1:${String(PAGE_PORT)}/`,
    reuseExistingServer: false,
  },
});
