import { describe, expect, it } from 'vitest';
import { workflow, workflowFiles, type WorkflowJob } from './workflow-file';

/**
 * Every job that sets up Node first puts it in the tool cache with
 * repo-template's fetch-node action (#1255, shyden-labs/repo-template#415):
 * a stalled download is tried again within its step, at most three times,
 * each try time-limited and named, so actions/setup-node downloads nothing.
 * Only a job holding no environment, secret or write permission, in a
 * workflow neither run by pull_request_target nor granting a write, restores
 * Node from the Actions cache (#1118; zizmor's cache-poisoning audit).
 */

/** repo-template v0.5.1, the release every call names (fetch-node first came in v0.5.0). */
const FETCH_NODE =
  'shyden-labs/repo-template/.github/actions/fetch-node@5f138e80ec05af82beceb428f5a1f3bcee5d3d62';

/**
 * fetch-node's longest run: a cache restore given up after a minute, then
 * three tries of at most 10 + 20 s (checksums) and 10 + 60 s (Node), 15 s
 * apart (fetch-node.sh at v0.5.1, unchanged in this from v0.5.0): 60 + 3 * 100 + 2 * 15 = 390 s. A job must
 * outlast it with time to spare, so the named failure is what stops it.
 */
const FETCH_NODE_LONGEST_S = 390;
const MIN_JOB_MINUTES = 10;

const writes = (permissions: unknown): boolean =>
  permissions === 'write-all' ||
  (typeof permissions === 'object' &&
    permissions !== null &&
    Object.values(permissions).includes('write'));

/**
 * Only a job holding no environment, secret or write permission, in a
 * workflow neither run by pull_request_target nor granting a write, restores
 * Node from the Actions cache (#1118's rule).
 */
const mayRestore = (job: WorkflowJob, target: boolean): boolean =>
  !target &&
  job.environment === undefined &&
  !/\$\{\{\s*secrets\./.test(JSON.stringify(job)) &&
  !writes(job.permissions);

const isSetupNode = (uses: string | undefined): boolean =>
  uses?.startsWith('actions/setup-node@') ?? false;

/** Every job of ours that sets up Node, as `file: job`. */
const nodeJobs: readonly (readonly [string, string, WorkflowJob, boolean])[] =
  workflowFiles().flatMap((file) => {
    const parsed = workflow(file);
    const target =
      JSON.stringify(parsed.on ?? '').includes('pull_request_target') ||
      writes(parsed.permissions);
    return Object.entries(parsed.jobs ?? {})
      .filter(([, job]) => (job.steps ?? []).some((s) => isSetupNode(s.uses)))
      .map(([id, job]) => [file, id, job, target] as const);
  });

describe('Node is fetched before it is set up (#1255)', () => {
  it('finds the jobs that set up Node', () => {
    expect(nodeJobs.length).toBeGreaterThan(10);
  });

  it('leaves a job at least its minimum after fetch-node at its longest', () => {
    expect(MIN_JOB_MINUTES * 60).toBeGreaterThan(FETCH_NODE_LONGEST_S + 120);
  });

  it.each(nodeJobs.map(([file, id, job]) => [`${file}: ${id}`, job] as const))(
    '%s keeps no Node cache of its own beside fetch-node (#1118 moved into it)',
    (_where, job) => {
      expect(
        (job.steps ?? []).filter(
          (s) =>
            s.uses?.startsWith('actions/cache@') === true &&
            JSON.stringify(s.with?.['path'] ?? '').includes('/node/'),
        ),
      ).toEqual([]);
    },
  );

  it.each(
    nodeJobs.map(
      ([file, id, job, target]) => [`${file}: ${id}`, job, target] as const,
    ),
  )('%s has a time limit of at least the minimum', (_where, job) => {
    expect(job['timeout-minutes']).toBeGreaterThanOrEqual(MIN_JOB_MINUTES);
  });

  it.each(
    nodeJobs.map(
      ([file, id, job, target]) => [`${file}: ${id}`, job, target] as const,
    ),
  )(
    '%s runs fetch-node at v0.5.1 just before each setup-node, on the same version',
    (_where, job, target) => {
      const steps = job.steps ?? [];
      const cache = mayRestore(job, target) ? 'true' : 'false';
      for (const [index, step] of steps.entries()) {
        if (!isSetupNode(step.uses)) continue;
        const before = steps[index - 1];
        expect(
          before?.uses,
          `the step before setup-node #${String(index)}`,
        ).toBe(FETCH_NODE);
        expect(before?.with).toEqual({
          'node-version': step.with?.['node-version'],
          cache,
        });
      }
    },
  );
});
