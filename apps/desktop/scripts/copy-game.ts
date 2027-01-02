import { cpSync, existsSync, rmSync } from 'node:fs';

/**
 * Copies the built web game into the desktop build (#256 AC1), so the shell
 * loads packaged files and nothing remote:
 *
 *   node scripts/copy-game.ts
 *
 * It reads what `cf build` left for the web Worker's static assets and
 * fails, naming the folder, when the web game has not been built.
 */

/** What `copyGame` needs from the file system. */
export interface CopyDeps {
  readonly exists: (path: string) => boolean;
  readonly remove: (path: string) => void;
  readonly copy: (from: string, to: string) => void;
}

/** The web game's built static assets, from the desktop workspace. */
export const WEB_ASSETS = '../web/.cloudflare/output/v1/workers/default/assets';

/** Where the shell's main process looks for the game. */
export const GAME_DIR = 'dist/game';

/** Replaces `to` with a copy of `from`; throws when `from` is missing. */
export function copyGame(from: string, to: string, deps: CopyDeps): void {
  if (!deps.exists(from)) {
    throw new Error(
      `copy-game: ${from} does not exist: build the web game first (npm run build --workspace @yawelo-idle/web)`,
    );
  }
  deps.remove(to);
  deps.copy(from, to);
}

if (import.meta.main) {
  copyGame(WEB_ASSETS, GAME_DIR, {
    exists: existsSync,
    remove: (path) => {
      rmSync(path, { recursive: true, force: true });
    },
    copy: (source, target) => {
      cpSync(source, target, { recursive: true });
    },
  });
}
