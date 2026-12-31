import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { configDefaults, defineConfig } from 'vitest/config';
import {
  FIXTURE_REPO,
  FIXTURE_TITLE,
} from '../../packages/progress/test/board-fixture';
import { FAKE_APP_ID, FAKE_BOARD_ID } from './test/github-fake/contract';
import { DOOR_SECRET, WEBHOOK_SECRET } from './test/roadmap/world-values';

/**
 * The roadmap's tests (#341, test/roadmap), under Cloudflare's Vitest plugin
 * (#1476): each test file runs inside workerd beside the site Worker's
 * roadmap-test mode (test/roadmap-worker/test-worker.ts), with no Node.
 *
 * Two projects, because a Worker's bindings are fixed when it starts:
 * no-app-key.test.ts needs a Worker with no ROADMAP_APP_KEY, every other file
 * one with the App key the global setup makes (vitest.roadmap.setup.ts).
 */
const NO_APP_KEY = 'test/roadmap/no-app-key.test.ts';

/**
 * The plugin for one project: cloudflare.config.ts in roadmap-test mode, with
 * the fixture board, the test-only secrets and, unless `appKey` is false, the
 * App key the global setup made.
 */
const roadmapWorker = (appKey: boolean) =>
  cloudflareTest(({ inject }) => ({
    config: true,
    miniflare: {
      // The built site, so the Worker's ASSETS binding serves /roadmap's page.
      assets: { directory: './dist' },
      bindings: {
        ROADMAP_APP_ID: FAKE_APP_ID,
        ROADMAP_BOARD_ID: FAKE_BOARD_ID,
        ROADMAP_BOARD_TITLE: FIXTURE_TITLE,
        ROADMAP_REPO: FIXTURE_REPO,
        DOOR_SECRET,
        ROADMAP_WEBHOOK_SECRET: WEBHOOK_SECRET,
        ...(appKey && { ROADMAP_APP_KEY: inject('appKeyPkcs1') }),
      },
      // No roadmap test asks for /play: the game Worker is not under test.
      serviceBindings: {
        GAME: () => new Response('game not under test', { status: 502 }),
      },
    },
  }));

// The mode, roadmap-test, is given as `--mode` in package.json's `test`
// script: the plugin reads cloudflare.config.ts with each project's Vite mode,
// which a `mode` here does not reach (it stayed "test" on CI, #1476).
export default defineConfig({
  test: {
    globalSetup: ['./vitest.roadmap.setup.ts'],
    // One limit, at the CI step (#476): none per test or per hook.
    testTimeout: 0,
    hookTimeout: 0,
    projects: [
      {
        extends: true,
        plugins: [roadmapWorker(true)],
        test: {
          name: 'roadmap',
          include: ['test/roadmap/**/*.test.ts'],
          exclude: [...configDefaults.exclude, NO_APP_KEY],
        },
      },
      {
        extends: true,
        plugins: [roadmapWorker(false)],
        test: {
          name: 'roadmap-no-app-key',
          include: [NO_APP_KEY],
        },
      },
    ],
  },
});
