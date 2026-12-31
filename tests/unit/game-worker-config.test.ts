import { describe, expect, it } from 'vitest';
import config from '../../apps/web/cloudflare.config';

/** The game Worker's `cf` config (#1238), read as `cf build --mode <mode>` reads it. */
const resolve = (mode: string) => config({ mode, isPreview: false });

describe('the game Worker’s cf config (#1238)', () => {
  it('deploys dev with exactly these settings: no address, its script before its files', () => {
    expect(resolve('dev')).toEqual({
      worker: {
        name: 'yawelo-idle-web-dev',
        compatibilityDate: '2026-10-20',
        entrypoint: 'worker/index.ts',
        // Reached only through the site's GAME binding (#332, #395).
        workersDev: false,
        previewUrls: false,
        // Errors kept without a log per request (#1530).
        observability: {
          enabled: true,
          redactQueryString: true,
          logs: { enabled: true, invocationLogs: false },
        },
        // So every response carries the policy, files included (#123).
        assets: { runWorkerFirst: true },
        env: {
          ASSETS: { type: 'assets' },
          // The unfinished game at /play/game/, on DEV alone (#127).
          GAME_PREVIEW: { type: 'text', value: 'on' },
        },
      },
    });
  });

  it('refuses a mode it does not know', () => {
    expect(() => resolve('production')).toThrow(
      'the game Worker has no mode "production": build it with --mode dev',
    );
  });
});
