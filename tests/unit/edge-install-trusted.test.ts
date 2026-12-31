import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * deploy-dev's two browser jobs install Edge with the same named, twice-tried
 * download the browsers job uses (#1092, #1115, #1250), but restore nothing from a cache: each
 * holds the dev password, and a cache key is only a name any job in the
 * scope can write, so a restored file could run beside the secret
 * (repo-template#224's security review, 2026-11-26; global rule "CI caches
 * every download": a job holding a secret or write permission restores
 * nothing). Downloaded fresh, its time follows Microsoft's download speed:
 * 16 passing installs in deploy-dev's 8 successful develop runs to
 * 2026-11-27 took 16–123 s (run 45779937070's site-smoke fetched 221 MB at
 * 2.2 MB/s), so a try has 250 s, and a stalled one is tried once more
 * (#1250, tests/unit/try-download.test.ts).
 */

interface Step {
  name?: string;
  uses?: string;
  run?: unknown;
  shell?: string;
  'timeout-minutes'?: number;
}

const workflow = parse(
  readFileSync('.github/workflows/deploy-dev.yml', 'utf8'),
) as { jobs: Record<string, { steps?: Step[]; 'timeout-minutes'?: number }> };

const INSTALL = "Install Edge (Playwright's image lacks it)";

describe.each(['smoke', 'site-smoke'])(
  'the Edge install in deploy-dev job %s (#1115)',
  (job) => {
    const steps = workflow.jobs[job]?.steps ?? [];
    const install = steps.find((s) => s.name === INSTALL) ?? {};

    it('restores nothing from any cache, since the job holds the dev password', () => {
      expect(steps.filter((s) => s.uses?.startsWith('actions/cache'))).toEqual(
        [],
      );
    });

    it('tries the download twice, 250 s each and 15 s apart, inside 9 minutes', () => {
      expect(install['timeout-minutes']).toBe(9);
      expect(runOf(install).trim()).toBe(
        'node scripts/try-download.ts Edge 2 250 15 npx --no playwright install --with-deps msedge',
      );
    });

    it('leaves the rest of the job its time when both tries are used', () => {
      expect(workflow.jobs[job]?.['timeout-minutes']).toBe(15);
    });
  },
);
