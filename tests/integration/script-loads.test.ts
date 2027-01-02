import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { committableFiles } from '../unit/tracked-files';

/**
 * Every script with an `import.meta.main` entry loads under Node's own
 * TypeScript loader, the way the workflows and npm scripts run it (#391).
 *
 * Vitest resolves `from './ensure-d1'` without its extension; Node does not.
 * #391's deploy step failed with ERR_MODULE_NOT_FOUND while every unit test
 * of that script passed, because no test had loaded it the way CI runs it.
 * Importing a script runs its top level but not its main, so only scripts
 * that guard their main with `import.meta.main` can be loaded here safely.
 */
const ROOT = new URL('../..', import.meta.url).pathname;

const isScript = (path: string) => /^scripts\/[^/]+\.ts$/.test(path);
const hasMain = (path: string) =>
  readFileSync(join(ROOT, path), 'utf8').includes('import.meta.main');

/**
 * Written out so each script gets its own test without running workspace code
 * at collection (tests/guards/collection-calls.test.ts). The first test derives
 * the population from git twice and fails on any difference, either way.
 */
const SCRIPTS = [
  'scripts/board-next.ts',
  'scripts/board-orphans.ts',
  'scripts/board-progress.ts',
  'scripts/board-setup.ts',
  'scripts/build-content.ts',
  'scripts/build-workers.ts',
  'scripts/capture-previews.ts',
  'scripts/content.ts',
  'scripts/coverage.ts',
  'scripts/dependabot-check.ts',
  'scripts/desktop-plain-launch.ts',
  'scripts/dev-behind-develop.ts',
  'scripts/dev-secrets.ts',
  'scripts/develop-squash-only.ts',
  'scripts/door-check.ts',
  'scripts/door-secrets.ts',
  'scripts/ensure-d1.ts',
  'scripts/file-story.ts',
  'scripts/google-read-back.ts',
  'scripts/holding-dev.ts',
  'scripts/licence-check.ts',
  'scripts/lint.ts',
  'scripts/npm-audit.ts',
  'scripts/one-suite-check.ts',
  'scripts/prod-bundle-check.ts',
  'scripts/prod-secrets.ts',
  'scripts/prod-version.ts',
  'scripts/release-cut.ts',
  'scripts/smoke-pairing.ts',
  'scripts/smoke-saves.ts',
  'scripts/sonar-verdict.ts',
  'scripts/sync-secrets.ts',
  'scripts/test-secrets.ts',
  'scripts/third-party-notices.ts',
  'scripts/token-reach.ts',
  'scripts/try-download.ts',
  'scripts/verify-api.ts',
  'scripts/verify-dev-hosts.ts',
  'scripts/verify-dev.ts',
  'scripts/verify-door.ts',
  'scripts/verify-prod.ts',
  'scripts/verify-roadmap.ts',
  'scripts/worker-coverage-report.ts',
  'scripts/worker-schedules.ts',
] as const;

describe('the scripts load under Node’s own loader (#391)', () => {
  it('lists every script with a main, as git has them', () => {
    const derived = committableFiles().filter(isScript).filter(hasMain);
    const grep = spawnSync(
      'git',
      [
        'grep',
        '--untracked',
        '-l',
        '--fixed-strings',
        'import.meta.main',
        '--',
        'scripts/*.ts',
      ],
      { cwd: ROOT, encoding: 'utf8' },
    );
    expect(grep.status).toBe(0);
    const grepped = grep.stdout.split('\n').filter((line) => line !== '');
    expect(derived).toEqual(grepped.filter(isScript));
    expect(SCRIPTS).toEqual(derived);
  });

  for (const script of SCRIPTS)
    it(`${script} loads without running its main`, () => {
      const url = new URL(script, `file://${ROOT}`).href;
      const run = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '--eval',
          `await import(${JSON.stringify(url)});`,
        ],
        { cwd: ROOT, encoding: 'utf8' },
      );
      expect(run.stderr).toBe('');
      expect(run.status).toBe(0);
    });
});
