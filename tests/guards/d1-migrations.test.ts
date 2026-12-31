import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

/**
 * Every server table comes from a migration, and the dev deploy applies every
 * migration, in order, before the Worker that reads them (#162 AC5; the site's
 * reports database, #855 AC2). `cf` applies the files of the folder the deploy
 * names in name order, so the order is the file names' four-digit numbers.
 */
interface Database {
  /** The Worker folder holding `migrations/`. */
  readonly worker: string;
  /** The deploy step's variable naming the database id. */
  readonly idVariable: string;
  /** Who reads the database, for the test names. */
  readonly label: string;
}

const DATABASES: readonly Database[] = [
  {
    worker: 'apps/sync-worker',
    idVariable: 'DEV_D1_ID',
    label: 'the sync Worker (#162 AC5)',
  },
  {
    worker: 'apps/site',
    idVariable: 'REPORTS_D1_ID',
    label: 'the site reports database (#855 AC2)',
  },
];

const NAME = /^(\d{4})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;
const CREATE_TABLE = /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi;

const sqlFiles = (migrations: string): string[] =>
  readdirSync(migrations)
    .filter((f) => f.endsWith('.sql'))
    .sort();

const tablesIn = (text: string): string[] =>
  [...text.matchAll(CREATE_TABLE)].map((m) => m[1] ?? '');

/** Every source file under a Worker but its migrations and its build output. */
const workerSources = (worker: string): string[] =>
  readdirSync(worker, { recursive: true, encoding: 'utf8' })
    .filter((p) => /\.(ts|js|mjs|sql)$/.test(p))
    .filter((p) => !p.startsWith('migrations/'))
    .filter((p) => !/^dist/.test(p))
    .filter((p) => !/node_modules|\.cloudflare/.test(p));

interface Step {
  readonly name?: string;
  readonly run?: string;
  readonly 'working-directory'?: string;
}

const deploySteps = (): Step[] => {
  const workflow = parseYaml(
    readFileSync('.github/workflows/deploy-dev.yml', 'utf8'),
  ) as { jobs: Record<string, { steps?: Step[] }> };
  const jobs = Object.values(workflow.jobs).filter((job) =>
    (job.steps ?? []).some((s) => s.run?.includes('d1 migrations apply')),
  );
  expect(jobs, 'one deploy job applies the migrations').toHaveLength(1);
  return jobs[0]?.steps ?? [];
};

describe.each(DATABASES)(
  'the migrations of $label',
  ({ worker, idVariable }) => {
    const migrations = `${worker}/migrations`;

    it('are numbered from 0001 with no gap or repeat, each named NNNN_what_it_does.sql', () => {
      const files = sqlFiles(migrations);
      expect(files.length, 'at least one migration').toBeGreaterThan(0);
      expect(
        files.filter((f) => !NAME.test(f)),
        'badly named',
      ).toEqual([]);
      expect(files.map((f) => Number(NAME.exec(f)?.[1]))).toEqual(
        files.map((_, i) => i + 1),
      );
    });

    it('create each table once', () => {
      const tables = sqlFiles(migrations).flatMap((f) =>
        tablesIn(readFileSync(`${migrations}/${f}`, 'utf8')),
      );
      expect(tables.length, 'tables created').toBeGreaterThan(0);
      expect(tables.filter((t, i) => tables.indexOf(t) !== i)).toEqual([]);
    });

    it('are the only place under the Worker a table is created', () => {
      expect(
        workerSources(worker).filter(
          (p) => tablesIn(readFileSync(`${worker}/${p}`, 'utf8')).length > 0,
        ),
      ).toEqual([]);
    });

    it('are applied by the dev deploy from their folder, remotely, before the Worker is deployed', () => {
      const steps = deploySteps();
      // `cf` applies to the remote database unless told `--local`.
      const applyRun = new RegExp(
        `\\bcf d1 migrations apply "\\$${idVariable}" --mode dev --dir migrations$`,
      );
      const apply = steps.findIndex((s) => applyRun.test(s.run ?? ''));
      const deploy = steps.findIndex(
        (s) =>
          s['working-directory'] === worker &&
          /\bcf deploy\b/.test(s.run ?? ''),
      );
      expect
        .soft(steps[apply]?.['working-directory'], 'apply runs in')
        .toBe(worker);
      expect.soft(apply, 'apply step').toBeGreaterThanOrEqual(0);
      expect.soft(deploy, 'deploy step').toBeGreaterThan(apply);
    });
  },
);
