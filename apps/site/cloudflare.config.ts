import { bindings, defineConfig, exports } from 'cf/config';

/**
 * The site Worker's Cloudflare config (#1238; website spec §7), read by `cf`.
 *
 * `dev` is the deployed dev site; `roadmap-test` is the test-only Worker that
 * wraps it (test/roadmap-worker/test-worker.ts, #341), the same but for its
 * name, its entry point and the address of the fake GitHub it reads. Any
 * other mode is refused. It states no cron: the roadmap reads on visit (#1074).
 */
const NAMES = {
  dev: { name: 'yawelo-idle-site-dev', entrypoint: 'worker/index.ts' },
  'roadmap-test': {
    name: 'yawelo-idle-site-roadmap-test',
    entrypoint: 'test/roadmap-worker/test-worker.ts',
  },
} as const;

const isMode = (mode: string | undefined): mode is keyof typeof NAMES =>
  mode !== undefined && Object.hasOwn(NAMES, mode);

export default defineConfig(({ mode }) => {
  if (!isMode(mode))
    throw new Error(
      `the site Worker has no mode "${String(mode)}": build it with --mode dev`,
    );
  const { name, entrypoint } = NAMES[mode];
  return {
    worker: {
      name,
      entrypoint,
      compatibilityDate: '2026-10-20',
      // Reached through the dev door alone, with no route of its own (#784).
      workersDev: true,
      previewUrls: false,
      // Kept, so an uncaught exception can be read (#1188), without the
      // address's query, which can hold a support ticket's key.
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: true },
      },
      // The Worker runs before any file, so private pages stay private (#589).
      assets: { runWorkerFirst: true, notFoundHandling: '404-page' },
      // The roadmap's last good read, in one SQLite Durable Object (#341).
      exports: { Roadmap: exports.durableObject({ storage: 'sqlite' }) },
      env: {
        ASSETS: bindings.assets(),
        // The game, forwarded under /play/ (#332).
        GAME: bindings.worker({ worker: 'yawelo-idle-web-dev' }),
        ROADMAP: bindings.durableObject({
          worker: name,
          exportName: 'Roadmap',
        }),
        // Which version answers, so a deploy is told from the last (#1074).
        CF_VERSION_METADATA: bindings.versionMetadata(),
        // ShyDesk's non-prod account: the support form and its ticket page.
        SHYDESK_HOST: bindings.text(
          'https://shydesk.shydesk-non-prod.workers.dev',
        ),
        // The read-only App yawelo-idle-roadmap and the one board it reads.
        ROADMAP_APP_ID: bindings.text('5294556'),
        ROADMAP_BOARD_ID: bindings.text('PVT_kwDOEOcG584BlRWb'),
        ROADMAP_BOARD_TITLE: bindings.text('Yawelo Idle Stories'),
        ROADMAP_REPO: bindings.text('shyden-labs/yawelo-idle'),
        // Only the dev door reaches the site (#784, #1078).
        DOOR_REQUIRED: bindings.text('true'),
        // Set by the deploy's secrets file (scripts/dev-secrets.ts).
        DOOR_SECRET: bindings.secret(),
        ROADMAP_WEBHOOK_SECRET: bindings.secret(),
        ROADMAP_APP_KEY: bindings.secret(),
        ...(mode === 'roadmap-test' && {
          TEST_FAKE_GITHUB: bindings.text(''),
        }),
      },
    },
  };
});
