import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { isRecord } from './workflow-secrets';

/**
 * A suite step's limit is at least 3 times its slowest measured run (#476),
 * so a green suite is never cut off by its own limit (#1339). Each row names
 * the develop runs it was measured on, after #1338 added the game's journeys;
 * the workflow names them too, in the comment above the step.
 */
const SUITES = [
  {
    file: '.github/workflows/ci.yml',
    step: 'Web end-to-end (the built game in a local Worker, on every desktop browser)',
    // deploy-dev's `test / browsers` job on develop 80aa0b62: 30, 31, 28 s.
    runs: [51974553349, 51976902415, 51978777199],
    slowestSeconds: 31,
  },
  {
    file: '.github/workflows/deploy-dev.yml',
    step: 'Smoke the game on dev (every supported target, through the dev door)',
    // deploy-dev's `smoke` job on develop 80aa0b62: 31, 23, 31 s.
    runs: [51974553349, 51976902415, 51978777199],
    slowestSeconds: 31,
  },
] as const;

/** Every step of every job in a workflow file. */
const stepsOf = (file: string): Record<string, unknown>[] => {
  const workflow: unknown = parse(readFileSync(file, 'utf8'));
  const jobs =
    isRecord(workflow) && isRecord(workflow.jobs) ? workflow.jobs : {};
  return Object.values(jobs).flatMap((job) =>
    isRecord(job) && Array.isArray(job.steps)
      ? job.steps.filter((step): step is Record<string, unknown> =>
          isRecord(step),
        )
      : [],
  );
};

describe.each(SUITES)('$step', ({ file, step, runs, slowestSeconds }) => {
  it('is one step, found by its name', () => {
    expect(stepsOf(file).filter(({ name }) => name === step)).toHaveLength(1);
  });

  it(`has a limit of at least 3 times its slowest run, ${String(slowestSeconds)} s (AC1, AC3)`, () => {
    const [found] = stepsOf(file).filter(({ name }) => name === step);
    const minutes = Number(found?.['timeout-minutes']);
    expect(minutes * 60).toBeGreaterThanOrEqual(3 * slowestSeconds);
  });

  it.each(runs)('names run %i in its workflow (AC2)', (run) => {
    expect(readFileSync(file, 'utf8')).toContain(String(run));
  });
});
