import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * The repo's git hooks match repo-template's (#1479; global rule 2026-12-07,
 * Shyden approved repo-template's CI and environments design): a pre-commit
 * hook formats and lints the staged files only, through husky and
 * lint-staged, and nothing runs before a push. Every check still runs in CI
 * on the pull request.
 */

const PRE_COMMIT = '.husky/pre-commit';

/** A hook's commands: every line that is neither blank nor a comment. */
const commands = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

interface Manifest {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
  'lint-staged'?: Record<string, string>;
}

const manifest = (): Manifest =>
  JSON.parse(readFileSync('package.json', 'utf8')) as Manifest;

describe('no checks before a push (#1479)', () => {
  it('has no pre-push hook', () => {
    expect(existsSync('.githooks/pre-push')).toBe(false);
    expect(existsSync('.husky/pre-push')).toBe(false);
  });
});

describe('the pre-commit hook (#1479)', () => {
  it('waits its light turn in the machine-wide queue, then runs lint-staged one task at a time', () => {
    expect(commands(PRE_COMMIT)).toEqual([
      'lock="$HOME/.claude/scripts/test-lock.zsh"',
      'if [ -z "${TEST_LOCK_HELD:-}" ] && [ -f "$lock" ]; then',
      `exec zsh -f -c 'source "$1" light "pre-commit \${PWD:t}" terminal || exit $?; exec npx lint-staged --concurrent false' zsh "$lock"`,
      'fi',
      'exec npx lint-staged --concurrent false',
    ]);
  });

  it('formats every staged file and lints the staged scripts, with zero warnings', () => {
    expect(manifest()['lint-staged']).toEqual({
      '*': 'prettier --write --ignore-unknown',
      '*.{ts,mts,cts,js,mjs,cjs}': 'eslint --max-warnings 0',
    });
  });

  it('is installed by npm install, through husky', () => {
    expect(manifest().scripts.prepare).toBe('husky || true');
    expect(manifest().devDependencies.husky).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest().devDependencies['lint-staged']).toMatch(
      /^\d+\.\d+\.\d+$/,
    );
  });
});

interface Step {
  name?: string;
  run?: unknown;
  if?: string;
}

const buildAndTest = (): Step[] =>
  (
    parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
      jobs: Record<string, { steps?: Step[] }>;
    }
  ).jobs['build-and-test']?.steps ?? [];

const runs = (): string[] => buildAndTest().map((step) => runOf(step));

describe('CI still runs every check the hook ran (#1479)', () => {
  it.each(['npm run format:check', 'npm run lint', 'npm run typecheck'])(
    'runs %s on every pull request, before the unit suite',
    (command) => {
      const step = buildAndTest().find((s) => runOf(s) === command);
      expect(step).toBeDefined();
      expect(step?.if).toBeUndefined();
      expect(runs().indexOf(command)).toBeLessThan(
        runs().indexOf('npm run test:unit'),
      );
    },
  );

  it('runs no git hook file as a step', () => {
    expect(runs().filter((run) => run.includes('.githooks'))).toEqual([]);
  });
});
