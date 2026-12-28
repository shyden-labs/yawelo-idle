import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import siteConfig from '../../apps/site/cloudflare.config';

/**
 * TEST (#784 AC2, AC5; Shyden, 2026-11-17): each frozen release/* cut is
 * deployed to TEST, in the non-PROD account, before the same cut goes to
 * PROD. TEST holds exactly what PROD deploys, which today is the holding page
 * alone, as its locked-down copy (crawlers blocked, noindex), reached only
 * through its door (#784 AC4). Its deploy key is limited to TEST's own Workers.
 */
const ROOT = new URL('../../', import.meta.url).pathname;
const WORKFLOW = join(ROOT, '.github/workflows/deploy-test.yml');
/** Its settings are held by site-worker-config.test.ts (#1238). */
const { name: TEST_WORKER } = siteConfig({
  mode: 'holding-test',
  isPreview: false,
}).worker;
const TEST_ORIGIN = `https://${TEST_WORKER}.yawelo-idle-non-prod.workers.dev`;
/** TEST's front door: the only way in once the page requires it (#784 AC4). */
const TEST_DOOR = 'https://test.yaweloidle.com';

interface Step {
  name?: string;
  run?: string;
  env?: Record<string, string>;
}
interface Job {
  needs?: string | string[];
  uses?: string;
  environment?: { name?: string; url?: string } | string;
  steps?: Step[];
}
interface Workflow {
  on: Record<string, unknown>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  jobs: Record<string, Job>;
}

const workflow = (): Workflow =>
  parse(readFileSync(WORKFLOW, 'utf8')) as Workflow;

function job(name: string): Job {
  const found = workflow().jobs[name];
  if (found === undefined) throw new Error(`deploy-test.yml: no ${name} job`);
  return found;
}

const runs = (name: string): string[] =>
  (job(name).steps ?? []).flatMap((each) =>
    each.run === undefined ? [] : [each.run],
  );

const secretsOf = (name: string): string[] =>
  [
    ...new Set(
      (job(name).steps ?? []).flatMap((each) =>
        Object.values(each.env ?? {}).flatMap((value) =>
          [...value.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1] ?? ''),
        ),
      ),
    ),
  ].sort();

describe('the TEST deploy (#784 AC5)', () => {
  it('runs on a push to a release/* cut and by hand, and on nothing else', () => {
    expect(workflow().on).toEqual({
      push: { branches: ['release/**'] },
      workflow_dispatch: null,
    });
  });

  it('never runs two deploys at once, nor cancels one', () => {
    expect(workflow().concurrency).toEqual({
      group: 'deploy-test',
      'cancel-in-progress': false,
    });
  });

  it('runs the whole build-and-test suite on the cut first', () => {
    expect(job('test').uses).toBe('./.github/workflows/ci.yml');
    expect(job('deploy').needs).toBe('test');
  });

  it('deploys in the test environment, at its door', () => {
    expect(job('deploy').environment).toEqual({
      name: 'test',
      url: `${TEST_DOOR}/`,
    });
  });

  it("reads TEST's own key, the non-PROD account and TEST's door secret, and no other secret", () => {
    expect(secretsOf('deploy')).toEqual([
      'NONPROD_CLOUDFLARE_ACCOUNT_ID',
      'TEST_CLOUDFLARE_API_TOKEN',
      'TEST_DOOR_SECRET',
    ]);
  });

  it('hands the door secret to the Worker in a secrets file, so the page answers only its door (#784 AC4)', () => {
    const steps = job('deploy').steps ?? [];
    const write = steps.find((each) =>
      each.run?.includes('scripts/test-secrets.ts'),
    );
    expect(write?.env).toEqual({
      TEST_DOOR_SECRET: '${{ secrets.TEST_DOOR_SECRET }}',
    });
    const deploy = steps.find((each) => each.run?.includes('cf deploy'));
    expect(deploy?.env?.['SECRETS_FILE']).toBe(
      '${{ steps.test-secrets.outputs.path }}',
    );
  });

  it("proves the key reaches the non-PROD account alone, then builds and deploys TEST's holding page", () => {
    const all = runs('deploy');
    expect(all.slice(all.indexOf('npm ci'))).toEqual([
      'npm ci',
      'node scripts/token-reach.ts',
      'npm run build:holding --workspace @yawelo-idle/site',
      'node scripts/holding-dev.ts',
      'npx --no vite build --mode holding-test',
      'path="$(node scripts/test-secrets.ts)"\necho "path=$path" >> "$GITHUB_OUTPUT"\n',
      'npx --no cf deploy --prebuilt --mode holding-test --no-provision --secrets-file "$SECRETS_FILE" --tag "$GITHUB_SHA" --message "release cut $GITHUB_SHA"',
      // It runs no cron its config does not declare (#1306).
      'node scripts/worker-schedules.ts yawelo-idle-holding-test',
    ]);
  });

  it('names the page’s own workers.dev address nowhere: only the door reaches it (#784 AC4)', () => {
    expect(readFileSync(WORKFLOW, 'utf8')).not.toContain(TEST_ORIGIN);
  });

  it("verifies TEST's door serves this commit, noindex, crawlers blocked", () => {
    const verify = job('verify');
    expect(verify.needs).toBe('deploy');
    const check = (verify.steps ?? []).find(
      (each) => each.run === 'node scripts/verify-prod.ts --dev-copy',
    );
    expect(check?.env).toEqual({
      DEV_HOLDING_URL: TEST_DOOR,
      EXPECTED_SHA: '${{ github.sha }}',
    });
    expect(secretsOf('verify')).toEqual([]);
  });
});
