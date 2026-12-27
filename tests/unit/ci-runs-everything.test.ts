import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

/**
 * Every job and step runs on every pull request, documentation-only ones
 * included (#1364; Shyden 2026-12-07, repo-template's CI and environments
 * design: the docs-only fast path is retired). A check is green only if it
 * ran and passed (2026-10-18), so no condition may skip work on the kind of
 * change, and no trigger may leave a pull request untested by its paths.
 *
 * Read as parsed YAML, so a comment cannot stand in for a condition.
 */

interface Step {
  id?: string;
  name?: string;
  // An expression, or a YAML literal such as `true`.
  if?: string | boolean | number;
}

interface Job {
  // An expression, or a YAML literal such as `true`.
  if?: string | boolean | number;
  outputs?: Record<string, unknown>;
  steps?: Step[];
}

interface Workflow {
  on?: unknown;
  jobs?: Record<string, Job>;
}

const DIR = '.github/workflows';
const FILES = readdirSync(DIR)
  .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
  .sort();

const read = (file: string) =>
  parse(readFileSync(`${DIR}/${file}`, 'utf8')) as Workflow;

/** A condition that reads the change's kind: the #360 classifier's outputs. */
const READS_SCOPE = /docs-only|steps\.classify\b|outputs\.scope\b/;

/** Every condition in a workflow, named by job and step, that reads the change's kind. */
const scopeSkips = (workflow: Workflow): string[] =>
  Object.entries(workflow.jobs ?? {}).flatMap(([name, job]) => [
    ...(READS_SCOPE.test(String(job.if ?? '')) ? [`${name} (job)`] : []),
    ...Object.keys(job.outputs ?? {})
      .filter((key) => key === 'scope')
      .map(() => `${name} (output scope)`),
    ...(job.steps ?? [])
      .filter(
        (step) =>
          step.id === 'classify' || READS_SCOPE.test(String(step.if ?? '')),
      )
      .map((step) => `${name} / ${step.name ?? step.id ?? '?'}`),
  ]);

/** A pull_request or pull_request_target trigger filtered by paths. */
const pathFiltered = (workflow: Workflow): string[] => {
  const on = workflow.on;
  if (on === null || typeof on !== 'object') return [];
  return ['pull_request', 'pull_request_target'].flatMap((event) => {
    const trigger = (on as Record<string, unknown>)[event];
    if (trigger === null || typeof trigger !== 'object') return [];
    return ['paths', 'paths-ignore']
      .filter((key) => key in trigger)
      .map((key) => `${event}.${key}`);
  });
};

describe('every workflow runs everything on every pull request (#1364)', () => {
  it('reads at least the build-and-test workflow', () => {
    expect(FILES).toContain('ci.yml');
  });

  it.each(FILES)('%s skips no job or step on the kind of change', (file) => {
    expect(scopeSkips(read(file))).toEqual([]);
  });

  it.each(FILES)('%s filters no pull request by its paths', (file) => {
    expect(pathFiltered(read(file))).toEqual([]);
  });
});

describe('the judges themselves', () => {
  it.each([
    [
      'a step skipped on docs-only',
      {
        jobs: {
          a: {
            steps: [
              {
                name: 's',
                if: "${{ steps.classify.outputs.scope != 'docs-only' }}",
              },
            ],
          },
        },
      },
      ['a / s'],
    ],
    [
      'the classifier step',
      { jobs: { a: { steps: [{ id: 'classify', name: 'c' }] } } },
      ['a / c'],
    ],
    [
      'a job skipped on another job’s scope',
      { jobs: { b: { if: "needs.a.outputs.scope != 'docs-only'" } } },
      ['b (job)'],
    ],
    [
      'a job publishing a scope',
      { jobs: { a: { outputs: { scope: '${{ steps.x.outputs.scope }}' } } } },
      ['a (output scope)'],
    ],
    [
      'a condition on something else',
      {
        jobs: {
          a: { steps: [{ name: 's', if: "github.base_ref == 'develop'" }] },
        },
      },
      [],
    ],
  ] as [string, Workflow, string[]][])(
    'names %s',
    (_case, workflow, expected) => {
      expect(scopeSkips(workflow)).toEqual(expected);
    },
  );

  it.each([
    [
      'paths',
      { on: { pull_request: { paths: ['src/**'] } } },
      ['pull_request.paths'],
    ],
    [
      'paths-ignore',
      { on: { pull_request_target: { 'paths-ignore': ['docs/**'] } } },
      ['pull_request_target.paths-ignore'],
    ],
    ['a bare trigger', { on: { pull_request: null } }, []],
    ['a list of events', { on: ['pull_request', 'push'] }, []],
  ] as [string, Workflow, string[]][])(
    'names a trigger with %s',
    (_case, workflow, expected) => {
      expect(pathFiltered(workflow)).toEqual(expected);
    },
  );
});
