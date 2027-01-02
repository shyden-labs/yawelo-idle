import { defineConfig } from 'vitest/config';
import { SVELTE_PLUGINS } from './scripts/svelte-plugin.ts';
import { unitWorkers, workerOptions } from './scripts/unit-workers.ts';

/**
 * The unit suite: tests/unit and every workspace that runs in plain Node.
 * apps/sync-worker is not included: its tests drive the built Worker,
 * under its own config (npm run test:worker).
 *
 * Every unit test runs in under 1 s, and no limit is ever raised (global
 * rule, 2026-10-07; #477): a hook is held to the same second. The setup
 * refuses every process start and outside socket (tests/unit/setup.ts).
 * Svelte compiles here, so a component test renders the component (#802).
 */
export default defineConfig({
  plugins: [SVELTE_PLUGINS],
  // A component test that opts into jsdom (#806) runs in Vite's client
  // environment; there Svelte must resolve its browser build, which has
  // mount. Node-environment tests keep the server build.
  environments: { client: { resolve: { conditions: ['browser'] } } },
  // Vite strips TypeScript from .ts, .mts and .tsx by default, not .cts; the
  // desktop preload is .cts (a sandboxed preload must be CommonJS), so the
  // unit suite loads it too (#256).
  oxc: { include: /\.([mc]?ts|[jt]sx)$/ },
  test: {
    testTimeout: 1_000,
    hookTimeout: 1_000,
    // One worker per performance core on a Mac with two core kinds, so no
    // test runs on the slower cores (#1312); every other machine, CI
    // included, keeps Vitest's default.
    ...workerOptions(unitWorkers()),
    setupFiles: ['tests/unit/setup.ts'],
    include: [
      'tests/**/*.test.ts',
      'apps/web/**/*.test.ts',
      'apps/site/**/*.test.ts',
      'apps/desktop/**/*.test.ts',
      'packages/*/test/**/*.test.ts',
    ],
    // apps/web/test and apps/site/test drive the built dev Workers through
    // Cloudflare's test server, so they run after a build, under each workspace's
    // own config.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'apps/web/test/**',
      'apps/site/test/**',
      // The whole-repo guards are their own suite (vitest.guards.config.ts).
      'tests/guards/**',
      // Tests that start a process are their own suite (vitest.integration.config.ts).
      'tests/integration/**',
    ],
  },
});
