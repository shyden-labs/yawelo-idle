import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build, type Plugin } from 'vite';
import { commitStamp, visitCounterStamp } from './commit-stamp.ts';

/**
 * The game at /play/game/ (#127), which the Worker serves only where
 * GAME_PREVIEW is on, built on its own once the coming-soon page is written.
 * One build of both pages would put the code they share, the Svelte runtime
 * the game uses included, into a chunk the coming-soon page loads, which took
 * its first paint past the 20,600-byte budget (test/bundle.test.ts, #123 AC4:
 * 20,946 bytes on PR #1336). Built apart, neither page fetches the other's
 * code. Its files go beside the coming-soon page's, which stay.
 */
export const gamePage = (
  commit: string | undefined,
  visitToken?: string,
): Plugin => ({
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
      plugins: [svelte(), commitStamp(commit), visitCounterStamp(visitToken)],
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
