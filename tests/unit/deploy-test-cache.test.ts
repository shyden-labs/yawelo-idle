import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * A job that deploys restores nothing from a cache (global CI rule; zizmor's
 * cache-poisoning audit, flagged on PR #1253, #1219): deploy-test.yml's
 * setup-node steps turn the package-manager cache off and name no cache.
 */
const steps = Object.values(
  (
    parse(readFileSync('.github/workflows/deploy-test.yml', 'utf8')) as {
      jobs: Record<
        string,
        { steps?: { uses?: string; with?: Record<string, unknown> }[] }
      >;
    }
  ).jobs,
).flatMap((job) => job.steps ?? []);
const setupNode = steps.filter((s) =>
  (s.uses ?? '').startsWith('actions/setup-node@'),
);

describe('deploy-test.yml restores nothing from a cache (#1219)', () => {
  it('has setup-node steps to judge', () => {
    expect(setupNode.length).toBeGreaterThan(0);
  });

  it('turns the package-manager cache off in every setup-node step, naming no cache', () => {
    expect(
      setupNode.map((s) => [
        s.with?.['package-manager-cache'],
        s.with?.['cache'],
      ]),
    ).toEqual(setupNode.map(() => [false, undefined]));
  });
});
