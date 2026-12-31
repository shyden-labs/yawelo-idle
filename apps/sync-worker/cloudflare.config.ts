import { bindings, defineConfig } from 'cf/config';

/**
 * The sync Worker's Cloudflare config (#1238; spec §6), read by `cf`.
 *
 * Build it with a mode: `dev` is the deployed dev Worker, `injected` the
 * test-only one that wraps it (test/injected-worker.ts, #506), the same but
 * for its name and entry point. `reserve` holds production's API address
 * with the files in reserve/public until the real one ships (#1013, #252).
 * Any other mode is refused, `cf build`'s default included.
 *
 * Reached at its workers.dev address, behind the dev door, which names the
 * door secret (#784). It states no cron: it has no timer.
 */

// The config runs in Node, but the Worker's types, which read it, do not.
declare const process: {
  readonly env: Readonly<Record<string, string | undefined>>;
};

const NAMES = {
  dev: { name: 'yawelo-idle-sync-dev', entrypoint: 'src/index.ts' },
  injected: {
    name: 'yawelo-idle-sync-injected',
    entrypoint: 'test/injected-worker.ts',
  },
} as const;

const isMode = (mode: string | undefined): mode is keyof typeof NAMES =>
  mode !== undefined && Object.hasOwn(NAMES, mode);

const compatibilityDate = '2026-10-20';

const RESERVE = {
  worker: {
    // The name the production sync Worker will take.
    name: 'yawelo-idle-sync',
    compatibilityDate,
    domains: ['api.yaweloidle.com'],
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
    assets: { notFoundHandling: '404-page' as const },
  },
};

export default defineConfig(({ mode }) => {
  // `never`, so the types `cf` generates from this config stay the Worker's.
  if (mode === 'reserve') return RESERVE as never;
  if (!isMode(mode))
    throw new Error(
      `the sync Worker has no mode "${String(mode)}": build it with --mode dev`,
    );
  const { YAWELO_IDLE_COMMIT: commit, DEV_D1_ID: id } = process.env;
  return {
    worker: {
      ...NAMES[mode],
      compatibilityDate,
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
      env: {
        // The commit /health reports, set by the deploy.
        COMMIT: bindings.text(commit ?? 'local'),
        // Whether new devices may register (#1079).
        SIGNUPS: bindings.text('open'),
        // Only the dev door reaches the routes (#784).
        DOOR_REQUIRED: bindings.text('true'),
        // The Access application on the staff routes (#52 AC5). Empty until
        // Shyden makes it: the routes then answer nobody.
        ACCESS_TEAM: bindings.text(''),
        ACCESS_AUD: bindings.text(''),
        // Bound by name, so no id is copied in by hand (#357); the deploy
        // adds the id it looked up, since a recreated database keeps its
        // name and not its id (#391).
        DB: bindings.d1({
          name: 'yawelo-idle-dev',
          ...(id === undefined ? {} : { id }),
        }),
        // Set by the deploy's secrets file (scripts/sync-secrets.ts).
        RATE_KEY: bindings.secret(),
        DOOR_SECRET: bindings.secret(),
      },
    },
  };
});
