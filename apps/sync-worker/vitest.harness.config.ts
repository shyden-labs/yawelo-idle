import { defineConfig } from 'vitest/config';

/**
 * The sync Worker's suites (#506). They run in Node and drive Cloudflare's
 * test server, which serves what `cf build` built from the real
 * cloudflare.config.ts (#1238, scripts/build-workers.ts) on workerd, against
 * a real local D1 (spec §12.4). Every case runs inside workerd: the ones that
 * need an environment no deploy has go to a test-only wrapper Worker, the
 * config's `injected` mode.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // One limit, at the CI step (#476): none per test or per hook.
    testTimeout: 0,
    hookTimeout: 0,
  },
});
