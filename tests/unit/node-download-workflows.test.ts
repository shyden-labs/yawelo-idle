import { describe, expect, it } from 'vitest';
import { workflow, workflowFiles, type WorkflowJob } from './workflow-file';

/**
 * Every job that sets up Node first puts it in the tool cache with
 * repo-template's fetch-node action (#1255, shyden-labs/repo-template#415):
 * a stalled download is tried again within its step, at most three times,
 * each try time-limited and named, so actions/setup-node downloads nothing.
 * A job with an environment (a deploy, a release, a credential) restores
 * nothing from the Actions cache (zizmor's cache-poisoning audit).
 */

/** repo-template v0.5.0, the first release holding fetch-node. */
const FETCH_NODE =
  'shyden-labs/repo-template/.github/actions/fetch-node@2fa89156a006001d4163cb9b9d2667e08866b3cd';

const isSetupNode = (uses: string | undefined): boolean =>
  uses?.startsWith('actions/setup-node@') ?? false;

/** Every job of ours that sets up Node, as `file: job`. */
const nodeJobs: readonly (readonly [string, string, WorkflowJob])[] =
  workflowFiles().flatMap((file) =>
    Object.entries(workflow(file).jobs ?? {})
      .filter(([, job]) => (job.steps ?? []).some((s) => isSetupNode(s.uses)))
      .map(([id, job]) => [file, id, job] as const),
  );

describe('Node is fetched before it is set up (#1255)', () => {
  it('finds the jobs that set up Node', () => {
    expect(nodeJobs.length).toBeGreaterThan(10);
  });

  it.each(nodeJobs.map(([file, id, job]) => [`${file}: ${id}`, job] as const))(
    '%s runs fetch-node at v0.5.0 just before each setup-node, on the same version',
    (_where, job) => {
      const steps = job.steps ?? [];
      const cache = job.environment === undefined ? 'true' : 'false';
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
