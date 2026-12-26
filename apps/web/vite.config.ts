import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build, defineConfig, type Plugin } from 'vite';
import { commitStamp } from './commit-stamp.ts';

/**
 * The game is served under `/play/` (website spec §7.2). A built file sits in
 * the Worker's assets where its URL points, so the page is play/index.html,
 * what it loads goes to play/assets/, and the tab icon is in public/play/.
 * `cf build` runs this with Cloudflare's plugin, which reads
 * cloudflare.config.ts and builds the Worker beside the game (#1238).
 */
/**
 * The game at /play/game/ (#127), which the Worker serves only where
 * GAME_PREVIEW is on, built on its own once the coming-soon page is written.
 * One build of both pages would put the code they share, the Svelte runtime
 * the game uses included, into a chunk the coming-soon page loads, which took
 * its first paint past the 20,000-byte budget (test/bundle.test.ts, #123 AC4:
 * 20,946 bytes on PR #1336). Built apart, neither page fetches the other's
 * code. Its files go beside the coming-soon page's, which stay.
 */
const gamePage = (commit: string | undefined): Plugin => ({
  name: 'yawelo-idle-game-page',
  apply: 'build',
  applyToEnvironment: (environment) => environment.name === 'client',
  async closeBundle() {
    const { mode, root, build: built } = this.environment.config;
    await build({
      configFile: false,
      root,
      mode,
      logLevel: 'warn',
      plugins: [svelte(), commitStamp(commit)],
      build: {
        outDir: built.outDir,
        emptyOutDir: false,
        sourcemap: false,
        assetsDir: 'play/assets',
        rolldownOptions: { input: 'play/game/index.html' },
      },
    });
  },
});

export default defineConfig({
  plugins: [
    cloudflare(),
    svelte(),
    commitStamp(process.env.YAWELO_IDLE_COMMIT),
    gamePage(process.env.YAWELO_IDLE_COMMIT),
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
