import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/**
 * Cloudflare's `cf` builds, runs and deploys every Worker here, and Wrangler,
 * which it replaced, does not come back (#1238; Shyden, 2026-12-17: "don't go
 * back"). Markdown is exempt: plans and research keep the history. So is
 * .gitignore: cf 1.2.0's local runtime still writes a `.wrangler/` cache.
 */
describe('cf replaced Wrangler (#1238)', () => {
  it('no tracked file outside Markdown names it', () => {
    const search = spawnSync(
      'git',
      [
        'grep',
        '--ignore-case',
        '--files-with-matches',
        'wrangler',
        '--',
        ':!*.md',
        ':!.gitignore',
        ':!tests/guards/cf-only.test.ts',
      ],
      { encoding: 'utf8' },
    );
    expect(search.stdout.split('\n').filter(Boolean)).toEqual([]);
    // git grep exits 1 for a search that ran and matched nothing.
    expect(search.status).toBe(1);
  });
});
