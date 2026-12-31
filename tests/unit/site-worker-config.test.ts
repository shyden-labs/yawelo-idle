import { afterEach, describe, expect, it, vi } from 'vitest';
import config from '../../apps/site/cloudflare.config';

/** The site's Workers' `cf` config (#1238), read as `cf build --mode <mode>` reads it. */
const resolve = (mode: string) => config({ mode, isPreview: false });

const text = (value: string) => ({ type: 'text', value });

/** Everything the dev site is deployed with; a new setting fails here. */
const DEV = {
  name: 'yawelo-idle-site-dev',
  compatibilityDate: '2026-10-20',
  entrypoint: 'worker/index.ts',
  // Reached through the dev door alone, with no route of its own (#784).
  workersDev: true,
  previewUrls: false,
  // Kept, so an uncaught exception can be read (#1188), without the address's
  // query, which can hold a support ticket's key.
  observability: {
    enabled: true,
    redactQueryString: true,
    logs: { enabled: true, invocationLogs: false },
  },
  // The Worker runs before any file, so private pages stay private (#589).
  assets: { runWorkerFirst: true, notFoundHandling: '404-page' },
  exports: { Roadmap: { type: 'durable-object', storage: 'sqlite' } },
  env: {
    ASSETS: { type: 'assets' },
    GAME: { type: 'worker', worker: 'yawelo-idle-web-dev' },
    ROADMAP: {
      type: 'durable-object',
      worker: 'yawelo-idle-site-dev',
      exportName: 'Roadmap',
    },
    CF_VERSION_METADATA: { type: 'version-metadata' },
    SHYDESK_HOST: text('https://shydesk.shydesk-non-prod.workers.dev'),
    // The read-only App yawelo-idle-roadmap, read on its settings page
    // (2026-10-13), and the one board it reads (#341).
    ROADMAP_APP_ID: text('5294556'),
    ROADMAP_BOARD_ID: text('PVT_kwDOEOcG584BlRWb'),
    ROADMAP_BOARD_TITLE: text('Yawelo Idle Stories'),
    ROADMAP_REPO: text('shyden-labs/yawelo-idle'),
    DOOR_REQUIRED: text('true'),
    DOOR_SECRET: { type: 'secret' },
    ROADMAP_WEBHOOK_SECRET: { type: 'secret' },
    ROADMAP_APP_KEY: { type: 'secret' },
    // The translation-mistake reports (#855), bound by name alone; the
    // deploy adds the id it looked up, as the sync Worker's (#391).
    REPORTS: { type: 'd1', name: 'yawelo-idle-reports-dev' },
  },
};

/** An id the deploy could look up; any 32 hex digits. */
const REPORTS_ID = '0123456789abcdef0123456789abcdef';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the site Worker’s cf config (#1238)', () => {
  it('deploys dev with exactly these settings, and nothing on a schedule (#1074)', () => {
    expect(resolve('dev')).toEqual({ worker: DEV });
  });

  it('builds the roadmap’s test Worker as dev but for its name, its entry point and the fake GitHub’s address', () => {
    const name = 'yawelo-idle-site-roadmap-test';
    expect(resolve('roadmap-test')).toEqual({
      worker: {
        ...DEV,
        name,
        entrypoint: 'test/roadmap-worker/test-worker.ts',
        env: {
          ...DEV.env,
          ROADMAP: { ...DEV.env.ROADMAP, worker: name },
          TEST_FAKE_GITHUB: text(''),
        },
      },
    });
  });

  it('binds the reports database by id when the deploy names it (#855)', () => {
    vi.stubEnv('REPORTS_D1_ID', REPORTS_ID);
    expect(resolve('dev').worker.env).toEqual({
      ...DEV.env,
      REPORTS: { type: 'd1', name: 'yawelo-idle-reports-dev', id: REPORTS_ID },
    });
  });

  it('refuses a mode it does not know', () => {
    expect(() => resolve('production')).toThrow(
      'the site Worker has no mode "production": build it with --mode dev',
    );
  });

  it('deploys the production holding page as files alone, at yaweloidle.com and nowhere else (#621, #1013)', () => {
    expect(resolve('holding')).toEqual({
      worker: {
        name: 'yawelo-idle-site',
        compatibilityDate: '2026-10-20',
        domains: ['yaweloidle.com'],
        workersDev: false,
        previewUrls: false,
        // Errors kept without a log per request (#1531, as #1530).
        observability: {
          enabled: true,
          redactQueryString: true,
          logs: { enabled: true, invocationLogs: false },
        },
        assets: { notFoundHandling: '404-page' },
      },
    });
  });

  it('deploys TEST’s copy of it behind its script, at its own address, admitting only requests its door sends (#784 AC4)', () => {
    expect(resolve('holding-test')).toEqual({
      worker: {
        name: 'yawelo-idle-holding-test',
        compatibilityDate: '2026-10-20',
        entrypoint: 'worker/holding.ts',
        workersDev: true,
        previewUrls: false,
        // Errors kept without a log per request (#1530).
        observability: {
          enabled: true,
          redactQueryString: true,
          logs: { enabled: true, invocationLogs: false },
        },
        assets: { runWorkerFirst: true, notFoundHandling: '404-page' },
        env: {
          ASSETS: { type: 'assets' },
          DOOR_REQUIRED: text('true'),
          DOOR_SECRET: { type: 'secret' },
        },
      },
    });
  });

  it('deploys production at yaweloidle.com with the roadmap alone run first, dev’s board, and no game, door or schedule (#425)', () => {
    const { ASSETS, CF_VERSION_METADATA, ROADMAP_APP_KEY } = DEV.env;
    const { ROADMAP_APP_ID, ROADMAP_BOARD_ID, ROADMAP_BOARD_TITLE } = DEV.env;
    const { ROADMAP_REPO, ROADMAP_WEBHOOK_SECRET } = DEV.env;
    expect(resolve('prod')).toEqual({
      worker: {
        name: 'yawelo-idle-site',
        compatibilityDate: '2026-10-20',
        entrypoint: 'worker/prod.ts',
        domains: ['yaweloidle.com'],
        workersDev: false,
        previewUrls: false,
        // Errors kept without a log per request (#1531, as #1530).
        observability: {
          enabled: true,
          redactQueryString: true,
          logs: { enabled: true, invocationLogs: false },
        },
        assets: {
          runWorkerFirst: [
            '/roadmap',
            '/id/roadmap',
            '/api/*',
            '/hooks/github',
          ],
          notFoundHandling: '404-page',
        },
        exports: DEV.exports,
        env: {
          ASSETS,
          ROADMAP: { ...DEV.env.ROADMAP, worker: 'yawelo-idle-site' },
          CF_VERSION_METADATA,
          ROADMAP_APP_ID,
          ROADMAP_BOARD_ID,
          ROADMAP_BOARD_TITLE,
          ROADMAP_REPO,
          ROADMAP_WEBHOOK_SECRET,
          ROADMAP_APP_KEY,
        },
      },
    });
  });
});
