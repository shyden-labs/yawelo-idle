import { defineConfig } from '@playwright/test';
import { desktopSuite } from './tests/desktop-targets';

/**
 * The production site, built and served locally (#425 AC8): `npm run
 * test:prod-site` builds dist-prod, then serves it through the production
 * Worker's own config in local workerd (`vite preview`), since no environment
 * serves the production build before the release pipeline deploys it (#426).
 * Every desktop browser opens the coming-soon pages and the two roadmap pages
 * in light and dark mode, with real clicks.
 */
const PORT = 8795;
const LOCAL = `http://127.0.0.1:${String(PORT)}`;

export default defineConfig({
  testDir: 'tests/prod-site',
  workers: 1,
  // One limit, at the CI step (#476): none per test.
  timeout: 0,
  forbidOnly: true,
  retries: 0,
  ...desktopSuite('prod-site'),
  use: { baseURL: LOCAL },
  webServer: {
    command: `npx --no vite preview --mode prod --host 127.0.0.1 --port ${String(PORT)} --strictPort`,
    cwd: 'apps/site',
    url: `${LOCAL}/`,
    reuseExistingServer: false,
  },
});
