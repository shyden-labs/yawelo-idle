import { configDefaults, defineConfig } from 'vitest/config';

/**
 * The roadmap's tests (#341, test/roadmap), under Cloudflare's Vitest plugin
 * (#1476): each test file runs inside workerd beside the site Worker's
 * roadmap-test mode (test/roadmap-worker/test-worker.ts), with no Node.
 *
 * Two projects, because a Worker's bindings are fixed when it starts:
 * no-app-key.test.ts needs a Worker with no ROADMAP_APP_KEY, every other file
 * one with the App key the global setup makes (vitest.roadmap.setup.ts).
 *
 * The plugin itself lands in the next step; until then every file fails, so
 * the suite is seen red on CI before the plugin turns it green.
 */
const NO_APP_KEY = 'test/roadmap/no-app-key.test.ts';

export default defineConfig({
  mode: 'roadmap-test',
  test: {
    globalSetup: ['./vitest.roadmap.setup.ts'],
    // One limit, at the CI step (#476): none per test or per hook.
    testTimeout: 0,
    hookTimeout: 0,
    projects: [
      {
        extends: true,
        test: {
          name: 'roadmap',
          include: ['test/roadmap/**/*.test.ts'],
          exclude: [...configDefaults.exclude, NO_APP_KEY],
        },
      },
      {
        extends: true,
        test: {
          name: 'roadmap-no-app-key',
          include: [NO_APP_KEY],
        },
      },
    ],
  },
});
