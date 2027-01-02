import { describe, expect, it } from 'vitest';
import {
  copyGame,
  GAME_DIR,
  WEB_ASSETS,
  type CopyDeps,
} from '../scripts/copy-game.ts';

function recorder(present: readonly string[]): {
  deps: CopyDeps;
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      exists: (path) => present.includes(path),
      remove: (path) => calls.push(`remove ${path}`),
      copy: (from, to) => calls.push(`copy ${from} -> ${to}`),
    },
  };
}

describe('copyGame (#256 AC1)', () => {
  it('replaces the old copy with the built game, removing first', () => {
    const { deps, calls } = recorder([WEB_ASSETS]);
    copyGame(WEB_ASSETS, GAME_DIR, deps);
    expect(calls).toEqual([
      `remove ${GAME_DIR}`,
      `copy ${WEB_ASSETS} -> ${GAME_DIR}`,
    ]);
  });

  it('fails naming the folder when the web game was not built, touching nothing', () => {
    const { deps, calls } = recorder([]);
    expect(() => {
      copyGame(WEB_ASSETS, GAME_DIR, deps);
    }).toThrow(
      `copy-game: ${WEB_ASSETS} does not exist: build the web game first (npm run build --workspace @yawelo-idle/web)`,
    );
    expect(calls).toEqual([]);
  });
});
