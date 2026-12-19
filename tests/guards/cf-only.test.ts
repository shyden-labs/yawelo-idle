import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/**
 * Cloudflare's `cf` builds, runs and deploys every Worker here, and Wrangler,
 * which it replaced, does not come back (#1238; Shyden, 2026-12-17: "don't go
 * back"). Markdown is exempt: plans and research keep the history.
 */
describe('cf replaced Wrangler (#1238)', () => {
  it('no tracked file outside Markdown names it', () => {
    const naming = execFileSync(
      'git',
      ['grep', '--ignore-case', '--files-with-matches', 'wrangler', '--'].concat(
        ':!*.md',
        ':!tests/guards/cf-only.test.ts',
        // Allowed to match nothing: git grep then exits 1.
      ),
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    );
    expect(naming.split('\n').filter(Boolean)).toEqual([]);
  });
});
