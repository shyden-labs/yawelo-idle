import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { commitStamp } from './commit-stamp.ts';

/**
 * The game is served under `/play/` (website spec §7.2). A built file sits in
 * the Worker's assets where its URL points, so the page is play/index.html,
 * what it loads goes to play/assets/, and the tab icon is in public/play/.
 * `cf build` runs this with Cloudflare's plugin, which reads
 * cloudflare.config.ts and builds the Worker beside the game (#1238).
 */
export default defineConfig({
  plugins: [
    cloudflare(),
    svelte(),
    commitStamp(process.env.YAWELO_IDLE_COMMIT),
  ],
  // The Worker suites' coverage is read back through the Worker's map (#1093);
  // the game's own files carry none.
  build: { sourcemap: true },
  environments: {
    client: {
      build: {
        sourcemap: false,
        assetsDir: 'play/assets',
        // The coming-soon page, and the game at /play/game/ (#127), which
        // the Worker serves only where GAME_PREVIEW is on.
        rolldownOptions: {
          input: ['play/index.html', 'play/game/index.html'],
        },
      },
    },
  },
});
