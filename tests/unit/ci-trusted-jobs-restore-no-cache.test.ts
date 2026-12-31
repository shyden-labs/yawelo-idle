import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

/**
 * A CI job that publishes a release, a package or a deploy restores nothing
 * from the Actions cache (global rule "CI caches every download", 2026-12-13,
 * which replaced #1120's wider rule of 2026-11-26; industry standard: zizmor's
 * cache-poisoning audit). A cache key is only a name: any job in the same
 * cache scope can write any key, so a restored file could run where a release
 * or a deploy is made. Every other job uses the cache, each holding only the
 * access it needs (#1504). Such a job downloads fresh: no `actions/cache` step
 * and no `cache:` on any `actions/setup-*` step (shyden-labs/repo-template#227).
 *
 * Every job in every workflow is judged, so a new job is covered the day it
 * is added.
 */

interface Step {
  uses?: string;
  with?: Record<string, unknown>;
}

interface Job {
  environment?: unknown;
  permissions?: unknown;
  steps?: Step[];
}

interface Workflow {
  permissions?: unknown;
  jobs: Record<string, Job>;
}

const DIR = '.github/workflows';

/** The permissions that publish: a release, a package, a deployment or an attestation. */
const PUBLISHING = [
  'contents',
  'packages',
  'deployments',
  'id-token',
  'attestations',
];

const publishes = (permissions: unknown): boolean =>
  permissions === 'write-all' ||
  (typeof permissions === 'object' &&
    permissions !== null &&
    Object.entries(permissions).some(
      ([scope, level]) => PUBLISHING.includes(scope) && level === 'write',
    ));

/** The environments a deploy or a rollback runs in. */
const DEPLOYS = new Set(['dev', 'test', 'production']);

const environmentName = (environment: unknown): string | undefined =>
  typeof environment === 'string'
    ? environment
    : (environment as { name?: string } | undefined)?.name;

/** Each job that publishes a release, a package or a deploy. */
const TRUSTED: [string, string, Job][] = readdirSync(DIR)
  .filter((file) => file.endsWith('.yml'))
  .sort()
  .flatMap((file) => {
    const workflow = parse(readFileSync(`${DIR}/${file}`, 'utf8')) as Workflow;
    return Object.entries(workflow.jobs).flatMap(
      ([id, job]): [string, string, Job][] => {
        const name = environmentName(job.environment);
        const holds =
          (name !== undefined && DEPLOYS.has(name)) ||
          publishes(job.permissions ?? workflow.permissions);
        return holds ? [[file, id, job]] : [];
      },
    );
  });

describe('a job that publishes a release, a package or a deploy (#1120, #1504)', () => {
  it('exists in this repository, so the judging below reads real jobs', () => {
    expect(TRUSTED.length).toBeGreaterThan(0);
  });

  // #1504: every deploy and rollback is judged; the Sonar scan, which
  // publishes nothing, may keep its scanner in the cache.
  it.each([
    ['deploy-dev.yml', 'deploy', true],
    ['deploy-test.yml', 'deploy', true],
    ['deploy-prod.yml', 'deploy', true],
    ['rollback-prod.yml', 'rollback', true],
    ['sonarcloud.yml', 'sonarcloud', false],
  ])('%s %s is judged: %s', (file, id, judged) => {
    expect(TRUSTED.some(([f, j]) => f === file && j === id)).toBe(judged);
  });

  it.each(TRUSTED)(
    '%s %s restores nothing from the cache',
    (_file, _id, job) => {
      const restores = (job.steps ?? []).flatMap((step) => {
        const uses = step.uses ?? '';
        if (uses.startsWith('actions/cache')) return [uses];
        if (/^actions\/setup-/.test(uses) && step.with?.['cache'] !== undefined)
          return [`${uses} cache: ${JSON.stringify(step.with['cache'])}`];
        return [];
      });
      expect(restores).toEqual([]);
    },
  );
});
