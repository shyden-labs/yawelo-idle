import { bindings, defineConfig, exports } from 'cf/config';

/**
 * The site's Workers' Cloudflare configs (#1238; website spec §7), read by
 * `cf`, one per mode:
 *
 * - `dev`: the deployed dev site, reached through its door.
 * - `roadmap-test`: the test-only Worker that wraps it
 *   (test/roadmap-worker/test-worker.ts, #341), the same but for its name,
 *   its entry point and the address of the fake GitHub it reads.
 * - `holding`: production's holding page (#621), files alone.
 * - `holding-test`: TEST's copy of that page (#784).
 * - `prod`: production's site (#425), which replaces the holding page.
 *
 * Any other mode is refused. None states a cron: the roadmap reads on visit
 * (#1074).
 */
// The config runs in Node, but the Worker's types, which read it, do not.
declare const process: {
  readonly env: Readonly<Record<string, string | undefined>>;
};

const NAMES = {
  dev: { name: 'yawelo-idle-site-dev', entrypoint: 'worker/index.ts' },
  'roadmap-test': {
    name: 'yawelo-idle-site-roadmap-test',
    entrypoint: 'test/roadmap-worker/test-worker.ts',
  },
} as const;

const isMode = (mode: string | undefined): mode is keyof typeof NAMES =>
  mode !== undefined && Object.hasOwn(NAMES, mode);

const compatibilityDate = '2026-10-20';

/** The read-only App yawelo-idle-roadmap and the one board it reads. */
const BOARD = {
  ROADMAP_APP_ID: bindings.text('5294556'),
  ROADMAP_BOARD_ID: bindings.text('PVT_kwDOEOcG584BlRWb'),
  ROADMAP_BOARD_TITLE: bindings.text('Yawelo Idle Stories'),
  ROADMAP_REPO: bindings.text('shyden-labs/yawelo-idle'),
};

/** The roadmap's last good read, in one SQLite Durable Object (#341). */
const ROADMAP_EXPORTS = {
  Roadmap: exports.durableObject({ storage: 'sqlite' }),
};

/** Production's one address (#1013), with no workers.dev or preview one. */
const PRODUCTION = {
  name: 'yawelo-idle-site',
  compatibilityDate,
  domains: ['yaweloidle.com'],
  workersDev: false,
  previewUrls: false,
  // Errors kept (#1188) without a log per request, so the production
  // account stays inside its Workers Logs allowance (#1531, as #1530);
  // the query string can hold a support ticket's key.
  observability: {
    enabled: true,
    redactQueryString: true,
    logs: { enabled: true, invocationLogs: false },
  },
};

const HOLDING = {
  worker: { ...PRODUCTION, assets: { notFoundHandling: '404-page' as const } },
};

const HOLDING_TEST = {
  worker: {
    name: 'yawelo-idle-holding-test',
    compatibilityDate,
    entrypoint: 'worker/holding.ts',
    workersDev: true,
    previewUrls: false,
    // Errors kept (#1188) without a log per request, so the account stays
    // inside its Workers Logs allowance (#1530); the query string can hold
    // a support ticket's key.
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, invocationLogs: false },
    },
    assets: { runWorkerFirst: true, notFoundHandling: '404-page' as const },
    // Only what TEST's door sends (#784 AC4): its secret comes from the
    // deploy's secrets file (scripts/test-secrets.ts).
    env: {
      ASSETS: bindings.assets(),
      DOOR_REQUIRED: bindings.text('true'),
      DOOR_SECRET: bindings.secret(),
    },
  },
};

const PROD = {
  worker: {
    ...PRODUCTION,
    entrypoint: 'worker/prod.ts',
    // Every other path is a file, which never runs the Worker.
    assets: {
      runWorkerFirst: ['/roadmap', '/id/roadmap', '/api/*', '/hooks/github'],
      notFoundHandling: '404-page' as const,
    },
    exports: ROADMAP_EXPORTS,
    env: {
      ASSETS: bindings.assets(),
      ROADMAP: bindings.durableObject({
        worker: PRODUCTION.name,
        exportName: 'Roadmap',
      }),
      CF_VERSION_METADATA: bindings.versionMetadata(),
      ...BOARD,
      ROADMAP_WEBHOOK_SECRET: bindings.secret(),
      ROADMAP_APP_KEY: bindings.secret(),
    },
  },
};

export default defineConfig(({ mode }) => {
  // `never`, so the types `cf` generates from this config stay dev's alone:
  // the fullest set, which every entry point here is checked against.
  if (mode === 'holding') return HOLDING as never;
  if (mode === 'holding-test') return HOLDING_TEST as never;
  if (mode === 'prod') return PROD as never;
  if (!isMode(mode))
    throw new Error(
      `the site Worker has no mode "${String(mode)}": build it with --mode dev`,
    );
  const { name, entrypoint } = NAMES[mode];
  const { REPORTS_D1_ID: reportsId } = process.env;
  return {
    worker: {
      name,
      entrypoint,
      compatibilityDate,
      // Reached through the dev door alone, with no route of its own (#784).
      workersDev: true,
      previewUrls: false,
      // Errors kept (#1188) without a log per request, so the account stays
      // inside its Workers Logs allowance (#1530); the query string can hold
      // a support ticket's key.
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: false },
      },
      // The Worker runs before any file, so private pages stay private (#589).
      assets: { runWorkerFirst: true, notFoundHandling: '404-page' },
      exports: ROADMAP_EXPORTS,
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
        ...BOARD,
        // Only the dev door reaches the site (#784, #1078).
        DOOR_REQUIRED: bindings.text('true'),
        // Set by the deploy's secrets file (scripts/dev-secrets.ts).
        DOOR_SECRET: bindings.secret(),
        ROADMAP_WEBHOOK_SECRET: bindings.secret(),
        ROADMAP_APP_KEY: bindings.secret(),
        // The translation-mistake reports (#855). Bound by name, so no id is
        // copied in by hand; the deploy adds the id it looked up, as the sync
        // Worker's database (#391).
        REPORTS: bindings.d1({
          name: 'yawelo-idle-reports-dev',
          ...(reportsId === undefined ? {} : { id: reportsId }),
        }),
        ...(mode === 'roadmap-test' && {
          TEST_FAKE_GITHUB: bindings.text(''),
        }),
      },
    },
  };
});
