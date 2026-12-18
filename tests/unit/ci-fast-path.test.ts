import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

/**
 * build-and-test's docs-only fast path (#360 AC2, AC3, AC5), read as parsed
 * YAML so a comment cannot stand in for a condition.
 *
 * An early step, `classify`, writes `scope`. On docs-only, only checkout,
 * Node, the classifier, install, Format, the unit suite and the guards run;
 * every other
 * step carries the skip. The skip reads `!= 'docs-only'`, so a scope that
 * is full, empty or missing runs the step: no skip can fire on anything but
 * a docs-only verdict. A step added without its own decision is not in the
 * docs-only list, so the list below goes red until someone decides.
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

const SKIP = "steps.classify.outputs.scope != 'docs-only'";

/**
 * A step runs on docs-only unless its condition reads the classifier: the
 * squash-only step's condition picks the branch (#1219), not the scope.
 */
const runsOnDocsOnly = (step: Step) =>
  step.if === undefined || !step.if.includes('steps.classify');

/**
 * A step's condition skips it on docs-only: the skip alone, or the skip with
 * more added by `&&` (the Edge cache's save, #1092). An `||` could run it there.
 */
const skipsOnDocs = (condition?: string): boolean =>
  condition === `\${{ ${SKIP} }}` ||
  (condition?.startsWith(`\${{ ${SKIP} && `) === true &&
    condition.endsWith(' }}') &&
    !condition.includes('||'));

/** Every step, in order: today's order with the classifier after Node, and Node's cache just before it (#1118). */
const ORDER = [
  'The default branch is develop or main',
  'actions/checkout',
  'Read the exact Node version (docker/node/Dockerfile)',
  'actions/cache',
  'actions/setup-node',
  "Print Node's ICU and CLDR versions (#942)",
  'Classify the change as docs-only or full (#360)',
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

/** The steps a docs-only change runs (AC2). */
const DOCS_ONLY = [
  'The default branch is develop or main',
  'actions/checkout',
  'Read the exact Node version (docker/node/Dockerfile)',
  'actions/cache',
  'actions/setup-node',
  "Print Node's ICU and CLDR versions (#942)",
  'Classify the change as docs-only or full (#360)',
  'Develop merges by squash only (#679)',
  'Install (a warning fails it)',
  'Audit (an advisory without a current exception fails it)',
  'Format',
  'Unit tests',
  'Guards (whole-repo checks)',
];

/** Every other step, and its whole condition. */
const SKIPPED: Record<string, string> = {
  'Pre-push hook, run as is: format, lint, typecheck (#1182)': `\${{ ${SKIP} }}`,
  'Integration tests': `\${{ ${SKIP} }}`,
  'Properties (every property at its full count)': `\${{ ${SKIP} }}`,
  'Pacing bots (under 2 minutes)': `\${{ ${SKIP} }}`,
  // The report uploads after a pacing run that passed or failed, but never on
  // docs-only, where nothing wrote it, nor when the pacing step never started
  // (#353).
  'Upload the pacing report': `\${{ !cancelled() && ${SKIP} && (steps.pacing.outcome == 'success' || steps.pacing.outcome == 'failure') }}`,
  'Worker tests (sync in workerd + local D1, site and game through the asset router, the roadmap in workerd)': `\${{ ${SKIP} }}`,
  'Build (a warning fails it)': `\${{ ${SKIP} }}`,
  'Build the holding page': `\${{ ${SKIP} }}`,
  'Make its dev copy': `\${{ ${SKIP} }}`,
  'No built page loads from a free shared domain': `\${{ ${SKIP} }}`,
  'No built page shows an email address': `\${{ ${SKIP} }}`,
};

describe('build-and-test’s steps (#360 AC2)', () => {
  // A new advisory can land on any day, so the audit runs on docs-only too.
  it('audits the install with the tested judge, straight after it (#720)', () => {
    const audit = steps().find(
      (s) =>
        idOf(s) === 'Audit (an advisory without a current exception fails it)',
    );
    expect(audit?.run).toBe('node scripts/npm-audit.ts');
    expect(audit?.if).toBeUndefined();
  });

  it('run in today’s order, the default-branch check first, the classifier after Node and before install', () => {
    expect(steps().map(idOf)).toEqual(ORDER);
  });

  it('on docs-only, run exactly the default-branch check, checkout, Node, the classifier, the squash-only check, install, the audit, Format, the unit suite and the guards', () => {
    expect(steps().filter(runsOnDocsOnly).map(idOf)).toEqual(DOCS_ONLY);
  });

  it('every other step carries the skip, each condition whole (AC5)', () => {
    const conditioned = steps().filter((s) => !runsOnDocsOnly(s));
    expect(Object.fromEntries(conditioned.map((s) => [idOf(s), s.if]))).toEqual(
      SKIPPED,
    );
    // Both lists together are every step, so none escapes both.
    expect(conditioned.length + DOCS_ONLY.length).toBe(ORDER.length);
  });

  it('reads the scope nowhere but in a skip, so nothing can fire on a full verdict (AC5)', () => {
    const all = steps();
    const readers = all.filter((s) =>
      JSON.stringify(s).includes('steps.classify'),
    );
    expect(readers.map(idOf)).toEqual(Object.keys(SKIPPED));
    expect(all.map(idOf)).toEqual(ORDER);
  });
});

describe('the browsers job’s steps (#1003)', () => {
  const browsers = (): Step[] =>
    read('browsers.yml').jobs['browsers']?.steps ?? [];

  it('classifies after Node and before install, and the checkout fetches two levels', () => {
    const ids = browsers().map(idOf);
    expect(ids.slice(0, 7)).toEqual([
      'actions/checkout',
      'Read the exact Node version (docker/node/Dockerfile)',
      'actions/cache',
      'actions/setup-node',
      "Mark the workspace safe for root's git",
      'Classify the change as docs-only or full (#360)',
      'Install (a warning fails it)',
    ]);
    expect(browsers()[0]?.with?.['fetch-depth']).toBe(2);
  });

  it('on docs-only, runs no suite: every step after the classifier carries the skip, whole', () => {
    const after = browsers().slice(
      browsers().findIndex((s) => s.id === 'classify') + 1,
    );
    expect(after.length).toBeGreaterThan(0);
    expect(after.filter((s) => !skipsOnDocs(s.if)).map(idOf)).toEqual([]);
  });

  it.each([
    ['an || after the skip', `\${{ ${SKIP} || always() }}`],
    ['the skip not first', `\${{ always() && ${SKIP} }}`],
    ['an || after an &&', `\${{ ${SKIP} && x || y }}`],
    ['no condition', undefined],
  ])(
    'refuses a condition that could run a step on docs-only: %s',
    (_label, condition) => {
      expect(skipsOnDocs(condition)).toBe(false);
    },
  );

  it('accepts the skip alone and the skip with more added by &&', () => {
    expect(skipsOnDocs(`\${{ ${SKIP} }}`)).toBe(true);
    expect(skipsOnDocs(`\${{ ${SKIP} && steps.x.outputs.y != 'z' }}`)).toBe(
      true,
    );
  });
});

describe('the ICU and CLDR print (#942 AC4)', () => {
  it('prints the ICU and CLDR versions of the Node the job runs, with Node alone', () => {
    const print = steps().find(
      (s) => idOf(s) === "Print Node's ICU and CLDR versions (#942)",
    );
    expect(print?.run).toBe(
      `node -p "'icu ' + process.versions.icu + ' cldr ' + process.versions.cldr"`,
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

describe('the classifier step (#360 AC1)', () => {
  const classifier = () =>
    steps().find(
      (s) => idOf(s) === 'Classify the change as docs-only or full (#360)',
    ) ?? {};

  it('is the step the skips read, by its id', () => {
    expect(classifier().id).toBe('classify');
  });

  it('runs the classifier with Node alone, before npm ci', () => {
    expect(classifier().run).toBe('node scripts/ci-scope.ts');
  });

  it('is given the event, so only a pull_request can be docs-only (AC3)', () => {
    expect(classifier().env).toEqual({ EVENT: '${{ github.event_name }}' });
  });

  it('has the commit’s first parent to diff against: checkout fetches two levels', () => {
    const checkout = steps().find((s) => idOf(s) === 'actions/checkout');
    expect(checkout?.with).toEqual({
      'fetch-depth': 2,
      'persist-credentials': false,
    });
  });

  it('takes no input, so every caller tests its event’s own commit (#679)', () => {
    expect(read('ci.yml').on).toEqual({ workflow_call: null });
  });

  it('runs for deploy-dev alone: pull requests take the template’s checks (repo-template v0.4.3, #1219)', () => {
    expect(Object.keys(read('ci.yml').on)).not.toContain('pull_request');
  });
});

describe('deploy-dev always tests in full (#360 AC3)', () => {
  it('runs only on a push or a dispatch, events the classifier never makes docs-only', () => {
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

describe('the default-branch step (#460 AC2; its shell runs in tests/integration/ci-fast-path.test.ts)', () => {
  const step = () =>
    steps().find((s) => idOf(s) === 'The default branch is develop or main') ??
    {};
  it('reads the repository’s default branch from the event', () => {
    expect(step().env).toEqual({
      DEFAULT_BRANCH: '${{ github.event.repository.default_branch }}',
    });
  });
});
