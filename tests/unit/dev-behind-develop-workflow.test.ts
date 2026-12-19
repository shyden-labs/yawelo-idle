import { describe, expect, it } from 'vitest';
import { onlyJob, workflow } from './workflow-file';

/**
 * The daily dev-behind-develop check and deploy-dev's dispatch (#497 AC1,
 * AC3, AC4), pinned as parsed YAML. The check's logic is tested in
 * dev-behind-develop.test.ts.
 */

const FILE = 'dev-behind-develop.yml';
const DEVELOP_ONLY = "github.ref == 'refs/heads/develop'";

describe('deploy-dev runs on a push to develop or main, and by hand (#497 AC3, #1219)', () => {
  it('runs on a push to develop or main and on a dispatch', () => {
    expect(workflow('deploy-dev.yml').on).toEqual({
      push: { branches: ['develop', 'main'] },
      workflow_dispatch: null,
    });
  });

  // A push deploys develop or main (above); a run started by hand deploys the
  // branch it is started on, since anything can deploy to dev (#961).
  it('runs its first job on whichever branch it is started on (#961)', () => {
    expect(workflow('deploy-dev.yml').jobs?.['test']?.if).toBeUndefined();
  });
});

describe('the daily dev-behind-develop check (#497 AC1, AC4)', () => {
  it('runs daily and on a dispatch that may stand in the served commit', () => {
    expect(workflow(FILE).on).toEqual({
      schedule: [{ cron: '17 1 * * *' }],
      workflow_dispatch: {
        inputs: {
          stand_in_served: {
            description:
              'Planted failure (#497 AC2): report this commit as the one dev serves',
            required: false,
            default: '',
          },
        },
      },
    });
  });

  it('runs only on develop', () => {
    expect(onlyJob(FILE, 'check').if).toBe(DEVELOP_ONLY);
  });

  // The API's dev door checks a DEV pass (#1078), so /health answered 401
  // to a check sending none (#1211). The job mints a machine pass from the
  // shared sign-in with the dev environment's Access service token, as
  // deploy-dev's door check does (#1155), and the script sends it.
  it('uses the dev environment for the sign-in’s service token (#1211)', () => {
    expect(onlyJob(FILE, 'check').environment).toBe('dev');
  });

  it('mints a masked machine pass for the API’s dev door before the check (#1211)', () => {
    const steps = onlyJob(FILE, 'check').steps ?? [];
    const index = steps.findIndex(
      (s) => s.name === 'Get a DEV pass for the API’s dev door',
    );
    expect(index).toBe(steps.length - 2);
    const step = steps[index];
    expect(step?.env).toEqual({
      CF_ACCESS_CLIENT_ID: '${{ secrets.CF_ACCESS_CLIENT_ID }}',
      CF_ACCESS_CLIENT_SECRET: '${{ secrets.CF_ACCESS_CLIENT_SECRET }}',
    });
    const run = String(step?.run);
    expect(run).toContain(
      'https://dev-signin.shyden.co.uk/machine?for=dev-api.yaweloidle.com',
    );
    expect(run).toContain('echo "::add-mask::$pass"');
    expect(run).toContain('echo "DEV_PASS=$pass" >> "$GITHUB_ENV"');
  });

  it('reads the API through its door with the run’s own token and no other secret', () => {
    expect(onlyJob(FILE, 'check').steps?.at(-1)?.env).toEqual({
      DEV_SYNC_URL: 'https://dev-api.yaweloidle.com',
      GITHUB_TOKEN: '${{ github.token }}',
      STAND_IN_SERVED: '${{ inputs.stand_in_served }}',
    });
  });

  it('may read runs and write issues, nothing more', () => {
    expect(workflow(FILE).permissions).toEqual({
      actions: 'read',
      contents: 'read',
      issues: 'write',
    });
  });

  it('runs the tested script', () => {
    expect(onlyJob(FILE, 'check').steps?.at(-1)?.run).toBe(
      'node scripts/dev-behind-develop.ts',
    );
  });
});
