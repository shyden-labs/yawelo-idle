import { describe, expect, it } from 'vitest';
import config from '../../apps/door/cloudflare.config';
import { DOORS } from '../../apps/door/worker/door';

/**
 * The front door's `cf` config (#784 AC1c, #1238). It sits in the production
 * account, on PROD's zone, so it may hold nothing it could reach or keep
 * beyond the request in hand: the comparison is exact, so a binding, a plain
 * value, a store or a schedule added to it fails here.
 */
const resolve = (mode: string) => config({ mode, isPreview: false });

describe('the front door Worker’s cf config (#784 AC1c)', () => {
  it('is reached only at its doors, and is given its four values by the deploy alone', () => {
    expect(resolve('prod')).toEqual({
      worker: {
        name: 'yawelo-idle-door',
        compatibilityDate: '2026-10-20',
        entrypoint: 'worker/index.ts',
        domains: [...DOORS.keys()],
        workersDev: false,
        previewUrls: false,
        // Errors kept without a log per request (#1531, as #1530).
        observability: {
          enabled: true,
          redactQueryString: true,
          logs: { enabled: true, invocationLogs: false },
        },
        env: {
          ORIGIN_DOMAIN: { type: 'secret' },
          DEV_PASS_KEYS: { type: 'secret' },
          DEV_DOOR_SECRET: { type: 'secret' },
          TEST_DOOR_SECRET: { type: 'secret' },
        },
      },
    });
  });

  it('refuses a mode it does not know', () => {
    expect(() => resolve('dev')).toThrow(
      'the door has no mode "dev": build it with --mode prod',
    );
  });
});
