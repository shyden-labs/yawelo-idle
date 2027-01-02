import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { commitStamp, visitCounterStamp } from './commit-stamp.ts';
import { gamePage } from './game-page.ts';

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
    visitCounterStamp(process.env.YAWELO_VISIT_COUNTER_TOKEN),
    gamePage(
      process.env.YAWELO_IDLE_COMMIT,
      process.env.YAWELO_VISIT_COUNTER_TOKEN,
    ),
  ],
  // The Worker suites' coverage is read back through the Worker's map (#1093);
  // the game's own files carry none.
  build: { sourcemap: true },
  environments: {
    client: {
      build: {
        sourcemap: false,
        assetsDir: 'play/assets',
        // The coming-soon page; gamePage builds /play/game/ after it.
        rolldownOptions: { input: 'play/index.html' },
      },
    },
  },
});
