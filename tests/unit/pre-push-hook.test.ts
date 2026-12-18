import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * What the pre-push hook runs (#547). The laptop runs no test suite but the
 * unit suite, and the push runs none at all (operator, 2026-10-12: "No unit
 * in pre-push"): a branch that adds floors fails the unit suite until CI
 * records them, so a unit run here would refuse the push the record needs.
 * The unit suite runs by hand before each push and in CI on every pull
 * request. The hook itself, run with the real tools on broken copies of
 * the repository (#818), is tests/integration/pre-push.test.ts.
 */

const HOOK = '.githooks/pre-push';

/** The hook's commands: every line that is neither blank nor a comment. */
const commands = (): string[] =>
  readFileSync(HOOK, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

describe('the pre-push hook (#547)', () => {
  it('waits its turn in the machine-wide queue, then runs format, lint and typecheck, in that order, and nothing else (#1169)', () => {
    expect(commands()).toEqual([
      'set -euo pipefail',
      'lock="$HOME/.claude/scripts/test-lock.zsh"',
      'if [ -z "${TEST_LOCK_HELD:-}" ] && [ -f "$lock" ]; then',
      `exec zsh -f -c 'source "$1" heavy "pre-push \${PWD:t}" terminal || exit $?; shift; exec "$@"' zsh "$lock" "$0" "$@"`,
      'fi',
      'npm run --silent format:check',
      'npm run --silent lint',
      'npm run --silent typecheck',
    ]);
  });
});

/**
 * CI runs the real hook on the checkout itself (#1182, Shyden's route A,
 * 2026-12-01): that run is the proof the hook passes clean code with the
 * real tools, so the integration suite no longer copies the repository to
 * prove it, and lint and typecheck are not run a second time as steps of
 * their own.
 */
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

describe('CI runs the pre-push hook as is (#1182)', () => {
  it('runs .githooks/pre-push on the checkout, on every change but docs-only', () => {
    const step = buildAndTest().find((s) => runOf(s) === HOOK);
    expect(step?.if).toBe("${{ steps.classify.outputs.scope != 'docs-only' }}");
  });

  it('runs it before the unit suite, so a broken gate fails first', () => {
    expect(runs().indexOf(HOOK)).toBeGreaterThan(-1);
    expect(runs().indexOf(HOOK)).toBeLessThan(
      runs().indexOf('npm run test:unit'),
    );
  });

  it('runs lint and typecheck through the hook alone, never as steps of their own', () => {
    expect(runs()).not.toContain('npm run lint');
    expect(runs()).not.toContain('npm run typecheck');
  });
});
