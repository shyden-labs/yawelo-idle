import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

/**
 * build-and-test's steps, read as parsed YAML so a comment cannot stand in
 * for a condition. Every step runs on every pull request (#1364): that rule
 * is judged for every workflow in ci-runs-everything.test.ts.
 */

interface Step {
  id?: string;
  name?: string;
  if?: string;
  // YAML may type it otherwise: read it through runOf.
  run?: unknown;
  uses?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
  'timeout-minutes'?: unknown;
}

interface Job {
  uses?: string;
  with?: Record<string, unknown>;
  steps?: Step[];
  concurrency?: unknown;
}

interface Workflow {
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}

const read = (file: string) =>
  parse(readFileSync(`.github/workflows/${file}`, 'utf8')) as Workflow;
const steps = (): Step[] => read('ci.yml').jobs['build-and-test']?.steps ?? [];
/** A step's name, or its action without the pinned SHA. */
const idOf = (step: Step) => step.name ?? step.uses?.split('@')[0] ?? '?';

/** Every step, in order: today's order, with Node's cache just before setup-node (#1118). */
const ORDER = [
  'The default branch is develop or main',
  'actions/checkout',
  'Read the exact Node version (docker/node/Dockerfile)',
  'shyden-labs/repo-template/.github/actions/fetch-node',
  'actions/setup-node',
  "Print Node's ICU and CLDR versions (#942)",
  'Develop merges by squash only (#679)',
  'Install (a warning fails it)',
  'Audit (an advisory without a current exception fails it)',
  'Format',
  'Pre-push hook, run as is: format, lint, typecheck (#1182)',
  'Unit tests',
  'Guards (whole-repo checks)',
  'Integration tests',
  'Properties (every property at its full count)',
  'Pacing bots (under 2 minutes)',
  'Upload the pacing report',
  'Worker tests (sync in workerd + local D1, site and game through the asset router, the roadmap in workerd)',
  'Build (a warning fails it)',
  'Build the holding page',
  'Make its dev copy',
  'No built page loads from a free shared domain',
  'No built page shows an email address',
];

describe('build-and-test’s steps', () => {
  // A new advisory can land on any day, so the audit runs on every pull request.
  it('audits the install with the tested judge, straight after it (#720)', () => {
    const audit = steps().find(
      (s) =>
        idOf(s) === 'Audit (an advisory without a current exception fails it)',
    );
    expect(audit?.run).toBe('node scripts/npm-audit.ts');
    expect(audit?.if).toBeUndefined();
  });

  it('run in today’s order, the default-branch check first', () => {
    expect(steps().map(idOf)).toEqual(ORDER);
  });
});

describe('the browsers job’s steps (#1003)', () => {
  const browsers = (): Step[] =>
    read('browsers.yml').jobs['browsers']?.steps ?? [];

  it('marks the workspace safe after Node and before install', () => {
    expect(browsers().map(idOf).slice(0, 6)).toEqual([
      'actions/checkout',
      'Read the exact Node version (docker/node/Dockerfile)',
      'shyden-labs/repo-template/.github/actions/fetch-node',
      'actions/setup-node',
      "Mark the workspace safe for root's git",
      'Install (a warning fails it)',
    ]);
  });
});

describe('the ICU and CLDR print (#942 AC4)', () => {
  it('prints the ICU and CLDR versions of the Node the job runs, with Node alone', () => {
    const print = steps().find(
      (s) => idOf(s) === "Print Node's ICU and CLDR versions (#942)",
    );
    // No `$` inside single quotes, which shellcheck reads as a mistake
    // (SC2016, workflow-lint on PR #1253's run 52219526657).
    expect(print?.run).toBe(
      `node -e 'console.log("icu", process.versions.icu, "cldr", process.versions.cldr)'`,
    );
  });
});

describe('the squash-only step (#679 AC3)', () => {
  const step = () =>
    steps().find((s) => idOf(s) === 'Develop merges by squash only (#679)') ??
    {};

  it('runs the check with Node alone, on this repository', () => {
    expect(step().run).toBe(
      'node scripts/develop-squash-only.ts "$GITHUB_REPOSITORY"',
    );
  });

  it('reads the rules with the run’s own token, and nothing else', () => {
    expect(step().env).toEqual({ GH_TOKEN: '${{ github.token }}' });
  });

  it('has a one-minute limit', () => {
    expect(step()['timeout-minutes']).toBe(1);
  });

  it('runs only where develop is the branch judged, never for main (#1219)', () => {
    expect(step().if).toBe(
      "github.base_ref == 'develop' || github.ref_name == 'develop'",
    );
  });
});

describe('build-and-test’s triggers', () => {
  it('takes no input, so every caller tests its event’s own commit (#679)', () => {
    // deploy-dev is its one caller; a pull request runs repo-template's
    // checks from pull-request.yml instead (#1219).
    expect(read('ci.yml').on).toEqual({ workflow_call: null });
  });
});

describe('deploy-dev tests in full', () => {
  it('runs only on a push or a dispatch, and nothing else', () => {
    expect(Object.keys(read('deploy-dev.yml').on)).toEqual([
      'push',
      'workflow_dispatch',
    ]);
  });

  it('deploys on a push to develop or main, so main is safe to merge into before develop goes (#1219)', () => {
    const on = read('deploy-dev.yml').on as {
      push?: { branches?: string[] };
    };
    expect(on.push?.branches).toEqual(['develop', 'main']);
  });

  it('calls build-and-test with no input', () => {
    const test = read('deploy-dev.yml').jobs['test'];
    expect(test?.uses).toBe('$/.github/workflows/ci.yml');
    expect(test?.with).toBeUndefined();
  });
});

describe('the default-branch step (#460 AC2; its shell runs in tests/integration/default-branch-step.test.ts)', () => {
  const step = () =>
    steps().find((s) => idOf(s) === 'The default branch is develop or main') ??
    {};
  it('reads the repository’s default branch from the event', () => {
    expect(step().env).toEqual({
      DEFAULT_BRANCH: '${{ github.event.repository.default_branch }}',
    });
  });
});

describe('the pull request checks (repo-template v0.5.0)', () => {
  it('a push stops the checks on older commits, and a title edit stops none (shyden-labs/repo-template#432)', () => {
    expect(read('pull-request.yml').jobs['checks']?.concurrency).toEqual({
      group: 'checks-${{ github.event.pull_request.number }}',
      'cancel-in-progress': "${{ github.event.action == 'synchronize' }}",
    });
  });

  it.each(['sonarcloud', 'workflow-lint', 'dependabot-automerge', 'browsers'])(
    'leaves %s uncancelled, as the template does',
    (job) => {
      expect(read('pull-request.yml').jobs[job]?.concurrency).toBeUndefined();
    },
  );
});
