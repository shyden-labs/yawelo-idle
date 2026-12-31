import { afterEach, describe, expect, it, vi } from 'vitest';
import config from '../../apps/sync-worker/cloudflare.config';

/**
 * The sync Worker's `cf` config (#1238), read as `cf build --mode <mode>`
 * reads it: a function of the mode, so no comment can satisfy a test.
 */
const resolve = (mode: string) => config({ mode, isPreview: false });

const DATABASE_ID = '00000000-0000-4000-8000-000000000000';
const SHA = 'd547bd669678987eb85b5807d1a26ea55eaeb987';

/** Everything the dev Worker is deployed with; a new setting fails here. */
const DEV = {
  name: 'yawelo-idle-sync-dev',
  compatibilityDate: '2026-10-20',
  entrypoint: 'src/index.ts',
  workersDev: true,
  previewUrls: false,
  // Errors kept (#1188) without a log per request, inside the account's
  // Workers Logs allowance (#1530).
  observability: {
    enabled: true,
    redactQueryString: true,
    logs: { enabled: true, invocationLogs: false },
  },
  env: {
    COMMIT: { type: 'text', value: 'local' },
    SIGNUPS: { type: 'text', value: 'open' },
    DOOR_REQUIRED: { type: 'text', value: 'true' },
    ACCESS_TEAM: { type: 'text', value: '' },
    ACCESS_AUD: { type: 'text', value: '' },
    DB: { type: 'd1', name: 'yawelo-idle-dev' },
    RATE_KEY: { type: 'secret' },
    DOOR_SECRET: { type: 'secret' },
  },
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the sync Worker’s cf config (#1238)', () => {
  it('deploys dev with exactly these settings, its database bound by name alone', () => {
    expect(resolve('dev')).toEqual({ worker: DEV });
  });

  it('stamps the commit and binds the database by id when the deploy names them', () => {
    vi.stubEnv('YAWELO_IDLE_COMMIT', SHA);
    vi.stubEnv('DEV_D1_ID', DATABASE_ID);
    expect(resolve('dev').worker.env).toEqual({
      ...DEV.env,
      COMMIT: { type: 'text', value: SHA },
      DB: { type: 'd1', name: 'yawelo-idle-dev', id: DATABASE_ID },
    });
  });

  it('builds the test-only Worker as dev but for its name and entry point', () => {
    expect(resolve('injected')).toEqual({
      worker: {
        ...DEV,
        name: 'yawelo-idle-sync-injected',
        entrypoint: 'test/injected-worker.ts',
      },
    });
  });

  it('refuses a mode it does not know, so a build never takes dev’s settings by default', () => {
    expect(() => resolve('production')).toThrow(
      'the sync Worker has no mode "production": build it with --mode dev',
    );
  });

  it('holds production’s API address with one file, no code and nothing bound (#1013)', () => {
    expect(resolve('reserve')).toEqual({
      worker: {
        name: 'yawelo-idle-sync',
        compatibilityDate: '2026-10-20',
        domains: ['api.yaweloidle.com'],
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
});
