import { bindings, defineConfig } from 'cf/config';

/**
 * The game Worker's Cloudflare config (#1238; website spec §7.2), read by
 * `cf`. `dev` is its one mode: production has no game Worker yet.
 */
export default defineConfig(({ mode }) => {
  if (mode !== 'dev')
    throw new Error(
      `the game Worker has no mode "${String(mode)}": build it with --mode dev`,
    );
  return {
    worker: {
      name: 'yawelo-idle-web-dev',
      compatibilityDate: '2026-10-20',
      entrypoint: 'worker/index.ts',
      // No address of its own: the site's GAME binding reaches it (#332).
      workersDev: false,
      previewUrls: false,
      // Errors kept (#1188) without a log per request, so the account stays
      // inside its Workers Logs allowance (#1530); the query string can hold
      // a support ticket's key.
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: false },
      },
      // Its script runs before its files, so every response carries the
      // Content Security Policy (#123).
      assets: { runWorkerFirst: true },
      env: {
        ASSETS: bindings.assets(),
        // The unfinished game at /play/game/, on DEV alone (#127; Shyden,
        // 2026-12-26). A TEST or PROD mode leaves it out.
        GAME_PREVIEW: bindings.text('on'),
      },
    },
  };
});
