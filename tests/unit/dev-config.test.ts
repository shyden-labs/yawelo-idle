import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';
import { DOORS } from '../../apps/door/worker/door';
import siteConfig from '../../apps/site/cloudflare.config';
import syncConfig from '../../apps/sync-worker/cloudflare.config';
import gameConfig from '../../apps/web/cloudflare.config';

/**
 * The dev deploy: the three dev Workers (#429, #784), in the order and with
 * the secrets they need, and what is checked after it. Each Worker's settings
 * are held by its own config test (site-, game- and sync-worker-config.test.ts,
 * #1238).
 */
const ROOT = new URL('../..', import.meta.url).pathname;

/**
 * The non-PROD account's workers.dev subdomain, assigned by Cloudflare from
 * the account's name and read from the account 2026-11-16 (#784): DEV's
 * Workers live there, beside TEST only, never in the production account.
 */
const DEV_WORKERS_SUBDOMAIN = 'yawelo-idle-non-prod';

/** Each dev Worker's name, read from its config. */
const DEV = { mode: 'dev', isPreview: false } as const;
const SITE_DEV = siteConfig(DEV).worker.name;
const GAME_DEV = gameConfig(DEV).worker.name;
const SYNC_DEV = syncConfig(DEV).worker.name;

/** The dev door that reaches `worker` (apps/door/worker/door.ts, #1013). */
function devHost(worker: string): string {
  const found = [...DOORS].find(([, door]) => door.worker === worker);
  if (found === undefined) throw new Error(`no dev door reaches ${worker}`);
  return found[0];
}

describe('the dev Workers’ addresses and their checks', () => {
  it('verifies dev at the origins’ own addresses in the dev account, standing in for the door with its secret (#429, #332, #1078)', () => {
    const verify = verifySteps().find(
      (step) => runOf(step) === 'node scripts/verify-dev.ts',
    );
    const own = (worker: string) =>
      `https://${worker}.${DEV_WORKERS_SUBDOMAIN}.workers.dev`;
    // CI never goes through a door (#784 AC1b): once the doors check the
    // DEV pass, no CI request could pass them.
    expect(verify?.env).toMatchObject({
      DEV_WEB_URL: `${own(SITE_DEV)}/`,
      DEV_SITE_URL: `${own(SITE_DEV)}/`,
      DEV_SYNC_URL: own(SYNC_DEV),
      DEV_GAME_URL: `${own(GAME_DEV)}/`,
      DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
    });
    expect(
      Object.values(verify?.env ?? {}).filter((value) =>
        [...DOORS.keys()].some((host) => String(value).includes(host)),
      ),
      'no door address',
    ).toEqual([]);
  });

  it('checks the dev hostnames against the real Workers after verify-dev and its two DEV passes, with the login and the webhook secret (#816, #1155)', () => {
    const steps = verifySteps();
    const at = steps.findIndex(
      (step) => runOf(step) === 'node scripts/verify-dev.ts',
    );
    expect(at).toBeGreaterThanOrEqual(0);
    expect(steps.slice(at + 1, at + 3).map((step) => step.name)).toEqual([
      'Get a DEV pass for the site’s dev door',
      'Get a DEV pass for the API’s dev door',
    ]);
    const next = steps[at + 3] ?? {};
    expect(runOf(next)).toBe('node scripts/verify-dev-hosts.ts');
    expect(next.env).toEqual({
      ROADMAP_WEBHOOK_SECRET: '${{ secrets.ROADMAP_WEBHOOK_SECRET }}',
    });
  });

  it('smokes the cloud save right after the dev hostnames, at the sync Worker’s own address with its door secret alone (#166)', () => {
    const steps = verifySteps();
    const hosts = steps.findIndex(
      (step) => runOf(step) === 'node scripts/verify-dev-hosts.ts',
    );
    const smoke = steps[hosts + 1] ?? {};
    expect([hosts >= 0, runOf(smoke), smoke.env]).toEqual([
      true,
      'node scripts/smoke-saves.ts',
      {
        DEV_SYNC_URL: `https://${SYNC_DEV}.${DEV_WORKERS_SUBDOMAIN}.workers.dev`,
        DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
      },
    ]);
  });

  it('smokes pairing by code right after the cloud save, at the same address with the same door secret alone (#1529)', () => {
    const steps = verifySteps();
    const saves = steps.findIndex(
      (step) => runOf(step) === 'node scripts/smoke-saves.ts',
    );
    const smoke = steps[saves + 1] ?? {};
    expect([saves >= 0, runOf(smoke), smoke.env]).toEqual([
      true,
      'node scripts/smoke-pairing.ts',
      {
        DEV_SYNC_URL: `https://${SYNC_DEV}.${DEV_WORKERS_SUBDOMAIN}.workers.dev`,
        DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
      },
    ]);
  });

  it('hands no step the retired dev password: the door is the only gate (#1078 AC3)', () => {
    const text = readFileSync(
      join(ROOT, '.github/workflows/deploy-dev.yml'),
      'utf8',
    );
    expect(text.match(/DEV_BASIC_AUTH_PASSWORD/g) ?? []).toEqual([]);
  });

  it('names the site’s dev hostname as the dev environment’s address, in both jobs (#429)', () => {
    const workflow = parse(
      readFileSync(join(ROOT, '.github/workflows/deploy-dev.yml'), 'utf8'),
    ) as { jobs: Record<string, { environment?: unknown }> };
    const dev = {
      name: 'dev',
      url: `https://${devHost(SITE_DEV)}`,
    };
    expect(workflow.jobs['deploy']?.environment).toEqual(dev);
    expect(workflow.jobs['verify']?.environment).toEqual(dev);
  });

  it('has no job verifying a holding page dev copy, which is gone (#1178)', () => {
    const workflow = parse(
      readFileSync(join(ROOT, '.github/workflows/deploy-dev.yml'), 'utf8'),
    ) as { jobs: Record<string, unknown> };
    expect(Object.keys(workflow.jobs)).not.toContain('verify-holding');
  });

  it('reaches a dev Worker this repo deploys from every dev door (#429, #784, #1013)', () => {
    expect(
      [...DOORS.values()]
        .filter((door) => door.environment === 'dev')
        .map((door) => door.worker),
    ).toEqual([SITE_DEV, SYNC_DEV]);
  });
});

/** The sync Worker's deploy: dev's settings, every resource found, never made. */
const SYNC_DEPLOY =
  'npx --no cf deploy --mode dev --no-provision --secrets-file "$SECRETS_FILE"';

/** The game's and the site's, each uploaded as built just before it. */
const GAME_DEPLOY = 'npx --no cf deploy --prebuilt --mode dev --no-provision';
const SITE_DEPLOY = `${GAME_DEPLOY} --secrets-file "$SECRETS_FILE"`;
/** The site's build, which writes the config a prebuilt deploy sends. */
const SITE_BUILD = 'npm run build --workspace @yawelo-idle/site';

/** The deploy job's steps, read as parsed YAML so no comment counts. */
interface Step {
  id?: string;
  name?: string;
  uses?: string;
  run?: unknown;
  'working-directory'?: string;
  env?: Record<string, unknown>;
}
/** A deploy-dev.yml job's steps. */
const jobSteps = (job: 'deploy' | 'verify' | 'verify-holding'): Step[] => {
  const workflow = parse(
    readFileSync(join(ROOT, '.github/workflows/deploy-dev.yml'), 'utf8'),
  ) as { jobs: Record<string, { steps?: Step[] }> };
  const steps = workflow.jobs[job]?.steps;
  if (steps === undefined) throw new Error(`deploy-dev.yml: no ${job} steps`);
  return steps;
};
const deploySteps = (): Step[] => jobSteps('deploy');
const verifySteps = (): Step[] => jobSteps('verify');

describe('the dev D1 database and the sync Worker, deployed by cf (#357 AC1, #391, #1238)', () => {
  it('finds or creates the database, migrates it by id, then deploys the Worker bound to that id', () => {
    const steps = deploySteps();
    const find = steps.findIndex((step) => step.id === 'd1');
    expect(steps.slice(find, find + 2).map(runOf)).toEqual([
      'id="$(node scripts/ensure-d1.ts yawelo-idle-dev apac)"\necho "id=$id" >> "$GITHUB_OUTPUT"',
      'npx --no cf d1 migrations apply "$DEV_D1_ID" --mode dev --dir migrations',
    ]);
    const deploy = steps.findIndex((step) => runOf(step) === SYNC_DEPLOY);
    expect(deploy).toBeGreaterThan(find + 1);
    for (const step of [steps[find + 1], steps[deploy]]) {
      expect.soft(step?.['working-directory']).toBe('apps/sync-worker');
      expect
        .soft(step?.env)
        .toMatchObject({ DEV_D1_ID: '${{ steps.d1.outputs.id }}' });
    }
    expect(steps[deploy]?.env).toMatchObject({
      YAWELO_IDLE_COMMIT: '${{ github.sha }}',
    });
  });
});

describe('the site’s reports database, deployed by cf (#855)', () => {
  it('finds or creates it, migrates it by id, then builds the site bound to that id before deploying it', () => {
    const steps = deploySteps();
    const find = steps.findIndex((step) => step.id === 'reports-d1');
    expect(steps.slice(find, find + 2).map(runOf)).toEqual([
      'id="$(node scripts/ensure-d1.ts yawelo-idle-reports-dev apac)"\necho "id=$id" >> "$GITHUB_OUTPUT"',
      'npx --no cf d1 migrations apply "$REPORTS_D1_ID" --mode dev --dir migrations',
    ]);
    expect.soft(steps[find + 1]?.['working-directory']).toBe('apps/site');
    // A prebuilt deploy sends the config the build wrote
    // (.cloudflare/output/v1/workers/default/worker.config.json, measured
    // 2026-12-29), so the build is what must hold the id.
    const build = steps.findIndex((step) => runOf(step) === SITE_BUILD);
    const deploy = steps.findIndex((step) => runOf(step) === SITE_DEPLOY);
    expect(build).toBeGreaterThan(find + 1);
    expect(deploy).toBeGreaterThan(build);
    for (const step of [steps[find + 1], steps[build]]) {
      expect
        .soft(step?.env)
        .toMatchObject({ REPORTS_D1_ID: '${{ steps.reports-d1.outputs.id }}' });
    }
  });
});

describe('the dev Cloudflare tokens, proven and held only where they are used (#395, #784)', () => {
  /**
   * The non-PROD account's token: DEV's Workers and D1 (#784 AC2). cf
   * reads the CLOUDFLARE_ names, so each step maps them to the NONPROD_
   * environment secrets.
   */
  const NONPROD = {
    CLOUDFLARE_API_TOKEN: '${{ secrets.NONPROD_CLOUDFLARE_API_TOKEN }}',
    CLOUDFLARE_ACCOUNT_ID: '${{ secrets.NONPROD_CLOUDFLARE_ACCOUNT_ID }}',
  };

  it('is not in the deploy job’s own env, so npm ci and the build never hold it', () => {
    const workflow = parse(
      readFileSync(join(ROOT, '.github/workflows/deploy-dev.yml'), 'utf8'),
    ) as { jobs: Record<string, { env?: Record<string, unknown> }> };
    expect(Object.keys(workflow.jobs['deploy']?.env ?? {})).toEqual([
      'CF_SEND_TELEMETRY',
    ]);
  });

  it('are held by exactly the steps that call Cloudflare, each account’s reach check first', () => {
    const holds = (run: string, token = NONPROD) => ({
      run,
      env: expect.objectContaining(token) as unknown,
    });
    expect(
      deploySteps()
        .filter((step) =>
          Object.keys(step.env ?? {}).some((name) =>
            name.startsWith('CLOUDFLARE_'),
          ),
        )
        .map((step) => ({ run: runOf(step), env: step.env })),
    ).toEqual([
      holds('node scripts/token-reach.ts'),
      holds(
        'id="$(node scripts/ensure-d1.ts yawelo-idle-dev apac)"\necho "id=$id" >> "$GITHUB_OUTPUT"',
      ),
      holds(
        'npx --no cf d1 migrations apply "$DEV_D1_ID" --mode dev --dir migrations',
      ),
      holds(SYNC_DEPLOY),
      holds(GAME_DEPLOY),
      holds(
        'id="$(node scripts/ensure-d1.ts yawelo-idle-reports-dev apac)"\necho "id=$id" >> "$GITHUB_OUTPUT"',
      ),
      holds(
        'npx --no cf d1 migrations apply "$REPORTS_D1_ID" --mode dev --dir migrations',
      ),
      holds(SITE_DEPLOY),
      // No DEV Worker runs a cron its config does not declare (#1306).
      holds(
        'node scripts/worker-schedules.ts yawelo-idle-sync-dev yawelo-idle-web-dev yawelo-idle-site-dev',
      ),
    ]);
  });

  it('is proven to reach its account alone before any step that uses it', () => {
    const first = deploySteps().find(
      (step) =>
        step.env?.['CLOUDFLARE_API_TOKEN'] === NONPROD.CLOUDFLARE_API_TOKEN,
    );
    expect(first === undefined ? undefined : runOf(first)).toBe(
      'node scripts/token-reach.ts',
    );
  });
});

describe('the sync Worker’s secrets, uploaded by the deploy (#164 AC2)', () => {
  it('are written from the dev environment secrets, then deployed with the sync Worker', () => {
    const steps = deploySteps();
    const write = steps.findIndex(
      (step) =>
        runOf(step) ===
        'path="$(node scripts/sync-secrets.ts)"\necho "path=$path" >> "$GITHUB_OUTPUT"',
    );
    const deploy = steps.findIndex((step) => runOf(step) === SYNC_DEPLOY);
    expect({
      written: write >= 0,
      id: steps[write]?.id,
      env: steps[write]?.env,
      deployedAfter: deploy > write,
      file: steps[deploy]?.env?.['SECRETS_FILE'],
    }).toEqual({
      written: true,
      id: 'sync-secrets',
      env: {
        DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
        DEV_RATE_KEY: '${{ secrets.DEV_RATE_KEY }}',
      },
      deployedAfter: true,
      file: '${{ steps.sync-secrets.outputs.path }}',
    });
  });
});

describe('the holding page’s dev copy, removed (#1178)', () => {
  it('is neither built, given secrets nor deployed by the dev deploy', () => {
    const runs = deploySteps().map((step) => runOf(step));
    expect(
      runs.filter((run) =>
        /build:holding|holding-dev|holding-secrets/.test(run),
      ),
    ).toEqual([]);
  });
});

describe('the dev secrets, uploaded by the deploy (#357, #341)', () => {
  it('is written from the dev environment secret, then deployed with the site Worker (#332)', () => {
    const steps = deploySteps();
    // The script names the file's path itself (SonarCloud S8707 on #943):
    // a failed write stops the step, and the path goes to the deploy.
    const write = steps.findIndex(
      (step) =>
        runOf(step) ===
        'path="$(node scripts/dev-secrets.ts)"\necho "path=$path" >> "$GITHUB_OUTPUT"',
    );
    const deploy = steps.findIndex((step) => runOf(step) === SITE_DEPLOY);
    expect(steps[write]?.id).toBe('site-secrets');
    expect(steps[deploy]?.env?.['SECRETS_FILE']).toBe(
      '${{ steps.site-secrets.outputs.path }}',
    );
    expect(write).toBeGreaterThanOrEqual(0);
    expect(steps[write]?.env).toEqual({
      ROADMAP_WEBHOOK_SECRET: '${{ secrets.ROADMAP_WEBHOOK_SECRET }}',
      ROADMAP_APP_KEY: '${{ secrets.ROADMAP_APP_KEY }}',
      DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
    });
    expect(deploy).toBeGreaterThan(write);
    expect(steps[deploy]?.['working-directory']).toBe('apps/site');
  });
});

describe('the game and the site, deployed in binding order (#332 AC7)', () => {
  const deployIn = (dir: string) =>
    deploySteps().findIndex(
      (step) =>
        step['working-directory'] === dir &&
        runOf(step).startsWith('npx --no cf deploy'),
    );
  it('deploys the game before the site, whose GAME binding names it', () => {
    const game = deployIn('apps/web');
    expect(game).toBeGreaterThanOrEqual(0);
    expect(deployIn('apps/site')).toBeGreaterThan(game);
  });

  it('builds each app, stamped with this commit, before deploying it', () => {
    const builds = deploySteps().flatMap((step, index) =>
      step.env?.['YAWELO_IDLE_COMMIT'] === '${{ github.sha }}'
        ? [{ index, run: runOf(step) }]
        : [],
    );
    // cf builds the sync Worker in its deploy (#1238).
    expect(builds.map(({ run }) => run)).toEqual([
      SYNC_DEPLOY,
      'npm run build --workspace @yawelo-idle/web',
      'npm run build --workspace @yawelo-idle/site',
    ]);
    expect(builds[1]?.index).toBeLessThan(deployIn('apps/web'));
    expect(builds[2]?.index).toBeLessThan(deployIn('apps/site'));
  });
});

describe('the roadmap, judged once the deployed code has checked the board (#708)', () => {
  interface Job {
    needs?: string | string[];
    'timeout-minutes'?: number;
    environment?: unknown;
    outputs?: Record<string, string>;
    steps?: (Step & { id?: string; 'timeout-minutes'?: number })[];
  }
  const jobs = (): Record<string, Job> =>
    (
      parse(
        readFileSync(join(ROOT, '.github/workflows/deploy-dev.yml'), 'utf8'),
      ) as { jobs: Record<string, Job> }
    ).jobs;
  const roadmapStep = () =>
    jobs()['verify-roadmap']?.steps?.find(
      (step) => runOf(step) === 'node scripts/verify-roadmap.ts',
    );

  it('stamps the deploy time, to the millisecond, as the deploy job’s last step', () => {
    const last = jobs()['deploy']?.steps?.at(-1);
    expect(last?.id).toBe('deployed');
    expect(runOf(last ?? {})).toBe(
      'echo "at=$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)" >> "$GITHUB_OUTPUT"',
    );
    expect(jobs()['deploy']?.outputs).toEqual({
      'deployed-at': '${{ steps.deployed.outputs.at }}',
    });
  });

  it('runs in its own job after the deploy, in the dev environment, at its own limit', () => {
    const job = jobs()['verify-roadmap'];
    expect(job?.needs).toBe('deploy');
    expect(job?.environment).toStrictEqual({
      name: 'dev',
      url: 'https://dev.yaweloidle.com',
    });
    // 12 minutes of looks, under the step's 13 and the job's 15.
    expect(roadmapStep()?.['timeout-minutes']).toBe(13);
    expect(job?.['timeout-minutes']).toBe(15);
  });

  it('hands the check the deploy time, the site Worker’s own address and the door secret, no password (#1078)', () => {
    expect(roadmapStep()?.env).toStrictEqual({
      DEV_WEB_URL: `https://${SITE_DEV}.${DEV_WORKERS_SUBDOMAIN}.workers.dev/`,
      DEV_DOOR_SECRET: '${{ secrets.DEV_DOOR_SECRET }}',
      DEPLOYED_AT: '${{ needs.deploy.outputs.deployed-at }}',
    });
  });
});
