import { configDefaults, defineConfig } from 'vitest/config';

/**
 * The dev site Worker's harness tests (#332). They run in Node and drive
 * Cloudflare's test server, which serves the built Worker
 * through Cloudflare's asset router, the layer
 * `runWorkerFirst` configures. The assets are ./dist, so `npm run test`
 * builds the site first. The roadmap's tests (#341, test/roadmap) run inside
 * workerd under Cloudflare's Vitest plugin instead: vitest.roadmap.config.ts
 * (#1476).
 */
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'test/roadmap/**'],
    // One limit, at the CI step (#476): none per test or per hook.
    testTimeout: 0,
    hookTimeout: 0,
  },
});
