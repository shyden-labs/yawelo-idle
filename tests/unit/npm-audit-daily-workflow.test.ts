import { describe, expect, it } from 'vitest';
import { onlyJob, workflow } from './workflow-file';

/**
 * The daily audit of develop (#720 AC3), pinned as parsed YAML. Its logic is
 * tested in npm-audit-daily.test.ts.
 */

const FILE = 'npm-audit-daily.yml';

describe('the daily audit of develop (#720 AC3)', () => {
  it('runs daily and on a dispatch that takes no input', () => {
    expect(workflow(FILE).on).toEqual({
      schedule: [{ cron: '41 1 * * *' }],
      workflow_dispatch: null,
    });
  });

  it('runs only on develop', () => {
    expect(onlyJob(FILE, 'audit').if).toBe(
      "github.ref == 'refs/heads/develop'",
    );
  });

  it('may write issues, nothing more', () => {
    expect(workflow(FILE).permissions).toEqual({
      contents: 'read',
      issues: 'write',
    });
  });

  it('installs nothing: every package it judges is in the lockfile (#1219)', () => {
    const runs = onlyJob(FILE, 'audit').steps?.map(({ run }) => run);
    expect(
      runs?.filter((run) => typeof run === 'string' && /\bnpm\b/.test(run)),
    ).toEqual(['node scripts/npm-audit.ts --daily']);
  });

  it('runs the tested script with the run’s own token', () => {
    const last = onlyJob(FILE, 'audit').steps?.at(-1);
    expect(last?.run).toBe('node scripts/npm-audit.ts --daily');
    expect(last?.env).toEqual({
      GH_TOKEN: '${{ github.token }}',
      GITHUB_REPOSITORY: '${{ github.repository }}',
    });
  });
});
