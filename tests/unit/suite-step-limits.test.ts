import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { isRecord } from './workflow-secrets';

/**
 * A suite step's limit is at least 3 times its slowest measured run (#476),
 * so a green suite is never cut off by its own limit (#1339). Each row names
 * the runs it was measured on, after #130 AC6 and #1533 grew the game's
 * journey (#1545); the workflow names them too, in the comment above the
 * step.
 */
const SUITES = [
  {
    file: '.github/workflows/browsers.yml',
    step: 'Web end-to-end (the built game in a local Worker, on every desktop browser)',
    // build-and-test's step after #130 AC6 and #1533 grew the game's
    // journey (#1545): 164 s on be955881 (run 52740605912), 161 s on
    // de2bb40d (run 52740317023), 162 s on 32c17325 (run 52734508565).
    runs: [52740605912, 52740317023, 52734508565],
    slowestSeconds: 164,
  },
  {
    file: '.github/workflows/deploy-dev.yml',
    step: 'Smoke the game on dev (every supported target, through the dev door)',
    // deploy-dev's `smoke` job on the first three develop deploys after
    // #1545's 9-minute limit landed: 163 s on 343a3c0e (run 52751492886),
    // 204 s on ffbfd155 (run 52755528759), 210 s on aa05bdfc (run
    // 52765942211). Before it, develop cfbc4dbb (run 52740288670) was cut
    // off at 180 s with 47 of 56 tests run.
    runs: [52751492886, 52755528759, 52765942211],
    slowestSeconds: 210,
  },
  {
    file: '.github/workflows/browsers.yml',
    step: 'Production site in light and dark (the built site in a local Worker, on every desktop browser)',
    // The browsers job's step on 26 green pull-request runs, 2026-12-28 to
    // 2026-12-29: 30 s to 49 s (#1502). The slowest three: 49 s on 296b27e3,
    // 47 s on 4fffd5b0, 47 s on f7c53d11.
    runs: [52426244801, 52486224105, 52489686191],
    slowestSeconds: 49,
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
