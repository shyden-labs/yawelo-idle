import { bindings, defineConfig } from 'cf/config';

/**
 * The front door Worker's Cloudflare config (#784, #1238), read by `cf`:
 * forwarding only, in the production account, beside the addresses it serves.
 * It binds nothing and holds no plain value; what it needs comes from the
 * deploy's secrets file (scripts/door-secrets.ts). `prod` is its one mode,
 * since the dev and test doors are addresses of this one Worker.
 */
export default defineConfig(({ mode }) => {
  if (mode !== 'prod')
    throw new Error(
      `the door has no mode "${String(mode)}": build it with --mode prod`,
    );
  return {
    worker: {
      name: 'yawelo-idle-door',
      compatibilityDate: '2026-10-20',
      entrypoint: 'worker/index.ts',
      // The doors (worker/doors.ts), and no other address.
      domains: [
        'dev.yaweloidle.com',
        'dev-api.yaweloidle.com',
        'test.yaweloidle.com',
      ],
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
      env: {
        ORIGIN_DOMAIN: bindings.secret(),
        DEV_PASS_KEYS: bindings.secret(),
        DEV_DOOR_SECRET: bindings.secret(),
        TEST_DOOR_SECRET: bindings.secret(),
      },
    },
  };
});
