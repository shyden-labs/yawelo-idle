import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * The production release and rollback workflows (#621 AC4, AC6, AC7), read
 * as parsed YAML so no comment counts. Every secret living in an environment
 * is workflow-secrets.test.ts's; SHA pins are supply-chain's; job timeouts
 * are workflow-timeouts'. These pin what is particular to production.
 */
const WORKFLOWS = new URL('../../.github/workflows/', import.meta.url).pathname;

interface Step {
  id?: string;
  name?: string;
  run?: string;
  'working-directory'?: string;
  env?: Record<string, string>;
}
interface Job {
  needs?: string | string[];
  if?: string;
  uses?: string;
  environment?: { name?: string } | string;
  steps?: Step[];
}
interface Workflow {
  on: Record<string, unknown>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  jobs: Record<string, Job>;
}

const workflow = (file: string): Workflow =>
  parse(readFileSync(join(WORKFLOWS, file), 'utf8')) as Workflow;

function job(file: string, name: string): Job {
  const found = workflow(file).jobs[name];
  if (found === undefined) throw new Error(`${file}: no ${name} job`);
  return found;
}

function step(file: string, jobName: string, name: string): Step {
  const found = job(file, jobName).steps?.find((each) => each.name === name);
  if (found === undefined)
    throw new Error(`${file} ${jobName}: no step "${name}"`);
  return found;
}

const environmentOf = (each: Job): string | undefined =>
  typeof each.environment === 'string'
    ? each.environment
    : each.environment?.name;

describe('the production release (#621 AC4)', () => {
  // Shyden, 2026-12-08 (#1224): "updating main does NOT trigger a deploy to
  // production. Deploys to production are manual and are based on release
  // versions/tags".
  it('runs only by hand, never on a push or another workflow (#1224 AC1)', () => {
    expect(workflow('deploy-prod.yml').on).toEqual({
      workflow_dispatch: null,
    });
  });

  it('refuses, by name, any ref but a v* tag before the tests or the approval (#1224 AC1)', () => {
    const guard = step(
      'deploy-prod.yml',
      'tag-only',
      'Refuse any ref but a v* tag',
    );
    expect(environmentOf(job('deploy-prod.yml', 'tag-only'))).toBeUndefined();
    expect(guard.env).toEqual({ REF: '$' + '{{ github.ref }}' });
    expect(guard.run).toContain('refs/tags/v*)');
    expect(guard.run).toContain(
      'echo "::error::deploy-prod runs only from a v* release tag, not $REF"',
    );
    expect(job('deploy-prod.yml', 'test').needs).toBe('tag-only');
  });

  it('refuses, by name, a tag whose commit is not on main (#1224)', () => {
    // A release is a tag on main: a v* tag pushed on a commit no pull request
    // merged would otherwise reach the approval looking like a release.
    const onMain = step(
      'deploy-prod.yml',
      'tag-only',
      'Refuse a tag whose commit is not on main',
    );
    expect(onMain.env).toEqual({
      GH_TOKEN: '$' + '{{ github.token }}',
      REPO: '$' + '{{ github.repository }}',
      SHA: '$' + '{{ github.sha }}',
    });
    expect(onMain.run).toContain(
      'gh api "repos/$REPO/compare/main...$SHA" --jq .status',
    );
    expect(onMain.run).toContain(
      'echo "::error::$SHA is not on main (compare status: $status)"',
    );
  });

  it('runs the whole build-and-test suite on the released commit first', () => {
    expect(job('deploy-prod.yml', 'test').uses).toBe(
      './.github/workflows/ci.yml',
    );
    expect(job('deploy-prod.yml', 'deploy').needs).toBe('test');
  });

  it('deploys only from a v* tag, in the production environment Shyden approves (#1224 AC1)', () => {
    const deploy = job('deploy-prod.yml', 'deploy');
    expect(deploy.if).toBe("startsWith(github.ref, 'refs/tags/v')");
    expect(environmentOf(deploy)).toBe('production');
  });

  it('proves the token reaches the production account alone before building', () => {
    const names = (job('deploy-prod.yml', 'deploy').steps ?? []).map(
      (each) => each.name,
    );
    expect(
      names.indexOf(
        'Prove the production token reaches the production account alone',
      ),
    ).toBeLessThan(
      names.indexOf('Build the production site, stamped with this commit'),
    );
    expect(
      step(
        'deploy-prod.yml',
        'deploy',
        'Prove the production token reaches the production account alone',
      ).run,
    ).toBe('node scripts/token-reach.ts');
  });

  it('builds the production site stamped with the released commit (#426 AC1)', () => {
    const build = step(
      'deploy-prod.yml',
      'deploy',
      'Build the production site, stamped with this commit',
    );
    // #425's build: the coming-soon pages, the roadmap and the holding
    // page's public files, into dist-prod.
    expect(build.run).toBe('npm run build:prod --workspace @yawelo-idle/site');
    expect(build.env).toEqual({ YAWELO_IDLE_COMMIT: '${{ github.sha }}' });
  });

  it('writes the site secrets file from production environment secrets alone, after the build (#426 AC1)', () => {
    const write = step(
      'deploy-prod.yml',
      'deploy',
      "Write the site's secrets file",
    );
    expect(write.env).toEqual({
      ROADMAP_WEBHOOK_SECRET: '${{ secrets.ROADMAP_WEBHOOK_SECRET }}',
      ROADMAP_APP_KEY: '${{ secrets.ROADMAP_APP_KEY }}',
    });
    expect(write.id).toBe('site-secrets');
    expect(write.run).toBe(
      'path="$(node scripts/prod-secrets.ts)"\necho "path=$path" >> "$GITHUB_OUTPUT"\n',
    );
    const names = (job('deploy-prod.yml', 'deploy').steps ?? []).map(
      (each) => each.name,
    );
    expect(names.indexOf("Write the site's secrets file")).toBeGreaterThan(
      names.indexOf('Build the production site, stamped with this commit'),
    );
  });

  it('deploys the production site Worker it built, with its secrets, tagged with the commit so a rollback can find it (#426 AC1)', () => {
    const deploy = step(
      'deploy-prod.yml',
      'deploy',
      'Deploy the production site, tagged with this commit',
    );
    // cf reads the config of the folder it runs in (#1238): apps/site's
    // cloudflare.config.ts, mode prod (#425).
    expect(deploy['working-directory']).toBe('apps/site');
    expect(deploy.env).toEqual({
      CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
      CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
      SECRETS_FILE: '${{ steps.site-secrets.outputs.path }}',
    });
    expect(deploy.run).toBe(
      'npx --no cf deploy --prebuilt --mode prod --no-provision --secrets-file "$SECRETS_FILE" --tag "$GITHUB_SHA" --message "release $GITHUB_SHA"',
    );
  });

  it('no longer deploys the holding page alone (#426 AC1)', () => {
    const runs = (job('deploy-prod.yml', 'deploy').steps ?? []).map(
      (each) => each.run ?? '',
    );
    expect(runs.filter((run) => run.includes('--mode holding'))).toEqual([]);
    expect(runs.filter((run) => run.includes('build:holding'))).toEqual([]);
  });

  it('checks the site Worker runs no cron its config does not declare (#1306, #426)', () => {
    // The site now has code, so cf could leave an old cron on it.
    const check = step(
      'deploy-prod.yml',
      'deploy',
      'Check the site Worker runs no cron its config does not declare',
    );
    expect(check.env).toEqual({
      CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
      CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
    });
    expect(check.run).toBe('node scripts/worker-schedules.ts yawelo-idle-site');
  });

  it('verifies the live page from outside after the deploy', () => {
    const verify = step(
      'deploy-prod.yml',
      'deploy',
      'Verify production serves this commit, its headers, 404 pages and the video',
    );
    expect(verify.run).toBe('node scripts/verify-prod.ts');
    expect(verify.env).toEqual({
      PROD_URL: 'https://yaweloidle.com',
      EXPECTED_SHA: '${{ github.sha }}',
    });
  });

  // The API address, reserved until the production sync Worker exists
  // (#1013 AC1, #252): its files are static, so the commit stamp is written
  // into them at deploy time and never committed.
  it('stamps the API reserve with the released commit', () => {
    const stamp = step(
      'deploy-prod.yml',
      'deploy',
      'Stamp the API reserve with this commit',
    );
    expect(stamp.run).toBe(
      'printf \'%s\\n\' "$GITHUB_SHA" > apps/sync-worker/reserve/public/commit.txt',
    );
  });

  it('builds and deploys the API reserve, tagged with the commit', () => {
    const deploy = step(
      'deploy-prod.yml',
      'deploy',
      'Deploy the API reserve, tagged with this commit',
    );
    expect(deploy['working-directory']).toBe('apps/sync-worker');
    expect(deploy.run).toBe(
      'npx --no cf deploy --mode reserve --no-provision --tag "$GITHUB_SHA" --message "release $GITHUB_SHA"',
    );
  });

  it('verifies the reserved API address from outside after the deploy', () => {
    const verify = step(
      'deploy-prod.yml',
      'deploy',
      'Verify the API address is reserved, serving this commit',
    );
    expect(verify.run).toBe('node scripts/verify-api.ts');
    expect(verify.env).toEqual({
      API_URL: 'https://api.yaweloidle.com',
      EXPECTED_SHA: '${{ github.sha }}',
    });
  });
});

describe('the production rollback (#621 AC6)', () => {
  it('runs only by hand, with the commit to return to', () => {
    expect(Object.keys(workflow('rollback-prod.yml').on)).toEqual([
      'workflow_dispatch',
    ]);
  });

  it('rolls back only from main, in the production environment Shyden approves', () => {
    const rollback = job('rollback-prod.yml', 'rollback');
    expect(rollback.if).toBe("github.ref == 'refs/heads/main'");
    expect(environmentOf(rollback)).toBe('production');
  });

  it('finds the version by its commit tag, passing the commit through the environment', () => {
    const find = step(
      'rollback-prod.yml',
      'rollback',
      'Find the version tagged with that commit',
    );
    expect(find.env?.['COMMIT']).toBe('${{ inputs.commit }}');
    expect(find.run).toContain(
      'npx --no cf workers versions list --worker yawelo-idle-site --per-page 100 > "$RUNNER_TEMP/versions.json"',
    );
    expect(find.run).toContain(
      'node scripts/prod-version.ts "$RUNNER_TEMP/versions.json" "$COMMIT"',
    );
  });

  it('sends all of production’s traffic to that version, a changed secret not stopping it', () => {
    const roll = step(
      'rollback-prod.yml',
      'rollback',
      'Roll production back to it',
    );
    expect(roll.run).toBe(
      [
        'body="$(jq -nc --arg version "$VERSION" --arg message "rollback to $COMMIT" \'{strategy: "percentage", versions: [{version_id: $version, percentage: 100}], annotations: {"workers/message": $message}}\')"',
        'npx --no cf workers deployments create --worker yawelo-idle-site --bypass-deployment-checks --body "$body" > "$RUNNER_TEMP/deployment.json"',
        // The answer names the author's email, and the log is public.
        `jq '{id, strategy, versions}' "$RUNNER_TEMP/deployment.json"`,
        '',
      ].join('\n'),
    );
  });

  it('refuses a version from before the roadmap’s Durable Object, before moving any traffic (#426 AC2)', () => {
    const refuse = step(
      'rollback-prod.yml',
      'rollback',
      'Refuse a version from before the roadmap’s Durable Object',
    );
    expect(refuse.env?.['VERSION']).toBe('${{ steps.version.outputs.id }}');
    expect(refuse.run).toBe(
      [
        'npx --no cf workers versions get "$VERSION" --worker yawelo-idle-site > "$RUNNER_TEMP/version.json"',
        'node scripts/prod-version.ts --carries-roadmap "$RUNNER_TEMP/version.json"',
        '',
      ].join('\n'),
    );
    const names = (job('rollback-prod.yml', 'rollback').steps ?? []).map(
      ({ name }) => name,
    );
    expect(
      names.indexOf(
        'Refuse a version from before the roadmap’s Durable Object',
      ),
    ).toBe(names.indexOf('Find the version tagged with that commit') + 1);
    expect(names.indexOf('Roll production back to it')).toBe(
      names.indexOf(
        'Refuse a version from before the roadmap’s Durable Object',
      ) + 1,
    );
  });

  it('builds the production site of the commit it returned to, for the verify to compare with (#426)', () => {
    const build = step(
      'rollback-prod.yml',
      'verify',
      'Build the production site that commit released',
    );
    expect(build.env).toEqual({ YAWELO_IDLE_COMMIT: '${{ inputs.commit }}' });
    expect(build.run).toBe('npm run build:prod --workspace @yawelo-idle/site');
  });

  it('verifies production serves the commit it returned to', () => {
    const verify = step(
      'rollback-prod.yml',
      'verify',
      'Verify production serves the commit it was rolled back to',
    );
    expect(verify.env?.['EXPECTED_SHA']).toBe('${{ inputs.commit }}');
  });
});

describe('the front door deploys with the release, after the site is verified (#1152)', () => {
  // Shyden, 2026-11-28: "these 2 actions should be part of the same workflow
  // ... with only 1 manual approval step required. deploy the door after the
  // deploy-prod verification is successful". GitHub asks for an approval per
  // job naming an environment, so everything runs in the one approved job.
  const names = (): (string | undefined)[] =>
    (job('deploy-prod.yml', 'deploy').steps ?? []).map((each) => each.name);

  it('has no workflow of its own any more', () => {
    expect(readdirSync(WORKFLOWS)).not.toContain('deploy-door.yml');
  });

  it('asks for one approval: only the deploy job names the production environment', () => {
    const jobs = Object.entries(workflow('deploy-prod.yml').jobs)
      .filter(([, each]) => environmentOf(each) === 'production')
      .map(([name]) => name);
    expect(jobs).toEqual(['deploy']);
  });

  it('deploys the door only after every site and API check, then checks the door', () => {
    const order = [
      'Deploy the production site, tagged with this commit',
      'Check the site Worker runs no cron its config does not declare',
      'Deploy the API reserve, tagged with this commit',
      'Verify production serves this commit, its headers, 404 pages and the video',
      'Verify the API address is reserved, serving this commit',
      "Write the door's secrets file",
      'Deploy the front door',
      'Verify the front door refuses no pass and forwards TEST',
    ];
    const at = order.map((name) => names().indexOf(name));
    expect(at.every((index) => index > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('writes the secrets file from production environment secrets, holding no Cloudflare token', () => {
    const write = step(
      'deploy-prod.yml',
      'deploy',
      "Write the door's secrets file",
    );
    expect(write.env).toEqual({
      ORIGIN_DOMAIN: '${{ secrets.DOOR_ORIGIN_DOMAIN }}',
      DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
      TEST_DOOR_SECRET: '${{ secrets.TEST_DOOR_SECRET }}',
      // Public keys, so a variable (#1078); the door gets them in its file.
      DEV_PASS_KEYS: '${{ vars.DEV_PASS_KEYS }}',
    });
    // The script names the file's path itself (SonarCloud S8707 on #943):
    // a failed write stops the step, and the path goes to the deploy.
    expect(write.id).toBe('door-secrets');
    expect(write.run).toBe(
      'path="$(node scripts/door-secrets.ts)"\necho "path=$path" >> "$GITHUB_OUTPUT"\n',
    );
  });

  it('builds and deploys the door with its secrets, tagged with the commit', () => {
    const deploy = step('deploy-prod.yml', 'deploy', 'Deploy the front door');
    expect(deploy['working-directory']).toBe('apps/door');
    expect(deploy.env).toEqual({
      CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
      CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
      SECRETS_FILE: '${{ steps.door-secrets.outputs.path }}',
    });
    expect(deploy.run).toBe(
      'npx --no cf deploy --mode prod --no-provision --secrets-file "$SECRETS_FILE" --tag "$GITHUB_SHA" --message "door $GITHUB_SHA"',
    );
  });

  it('checks the door runs no cron its config does not declare (#1306)', () => {
    const check = step(
      'deploy-prod.yml',
      'deploy',
      'Check the front door runs no cron its config does not declare',
    );
    expect(check.env).toEqual({
      CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
      CLOUDFLARE_ACCOUNT_ID: '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
    });
    expect(check.run).toBe('node scripts/worker-schedules.ts yawelo-idle-door');
  });

  it('checks the live door from outside, holding no secret', () => {
    const verify = step(
      'deploy-prod.yml',
      'deploy',
      'Verify the front door refuses no pass and forwards TEST',
    );
    expect(verify.run).toBe('node scripts/verify-door.ts');
    expect(verify.env).toBeUndefined();
  });
});

describe('deploys and rollbacks never overlap (#621)', () => {
  it.each(['deploy-prod.yml', 'rollback-prod.yml'])(
    '%s queues in the deploy-prod group',
    (file) => {
      expect(workflow(file).concurrency).toEqual({
        group: 'deploy-prod',
        'cancel-in-progress': false,
      });
    },
  );
});

describe('dev can never deploy production (#621 AC7)', () => {
  it('names the production environment only in the two production workflows', () => {
    // runtime population: the workflows on disk, so a new one is judged too.
    const files = readdirSync(WORKFLOWS)
      .filter((file) => /\.ya?ml$/.test(file))
      .sort();
    const naming = files.filter((file) =>
      Object.values(workflow(file).jobs).some(
        (each) => environmentOf(each) === 'production',
      ),
    );
    expect(files).toContain('deploy-dev.yml');
    expect(naming).toEqual(['deploy-prod.yml', 'rollback-prod.yml']);
  });
});

describe('nothing but a person starts a production run (#1224 AC2)', () => {
  // runtime population: the workflows on disk, so a new one is judged too.
  const naming = readdirSync(WORKFLOWS)
    .filter((file) => /\.ya?ml$/.test(file))
    .filter((file) =>
      Object.values(workflow(file).jobs).some(
        (each) => environmentOf(each) === 'production',
      ),
    )
    .sort();

  it('finds the production workflows', () => {
    expect(naming.length).toBeGreaterThan(0);
  });

  it.each(naming)('%s has no push or workflow_run trigger', (file) => {
    const triggers = Object.keys(workflow(file).on);
    expect(triggers).not.toContain('push');
    expect(triggers).not.toContain('workflow_run');
  });
});
